import React, { useState, useMemo, useRef, useEffect } from "react";
import { Input, Output, BlobSource, BufferTarget, MP4, QTFF, Mp4OutputFormat, CanvasSink, CanvasSource, AudioBufferSink, EncodedPacketSink, EncodedAudioPacketSource, canEncodeVideo, QUALITY_HIGH } from "mediabunny";
import { sound } from "./sound.jsx";
import { getAIKeys } from "./companion.jsx";
import { loadStored } from "./tools.jsx";


// ============================================================
// AI CAPTIONS (v40)
// ============================================================
// Upload a clip under a minute, get word-timed captions burned in.
//
// Three things had to be true for this to be worth building, and all three
// were checked before a line was written:
//
//  1. Word-level timing, free. Groq's whisper-large-v3-turbo returns it with
//     `timestamp_granularities=word`, and the free tier is 28,800 audio
//     seconds a day -- 8 hours, or ~480 clips of this length.
//  2. The phone can be talked to directly. api.groq.com answers CORS
//     preflight with `access-control-allow-origin: *`, so the audio goes
//     straight from the device. Nothing is uploaded to our worker, and the
//     VIDEO never leaves the phone at all -- only ~2MB of stripped audio.
//  3. Burn-in without ffmpeg. WebCodecs is the phone's own hardware encoder;
//     mediabunny (~30kB) supplies the MP4 container it deliberately omits.
//     ffmpeg.wasm would have been ~30MB, 65x this entire app.
//
// The 60s cap isn't arbitrary: it keeps one clip inside the free audio quota,
// inside Groq's 25MB upload cap once stripped to 16kHz mono, and inside a
// memory budget a mid-range phone can actually hold.

const STORAGE_KEY_CAPTIONS = "tasksh.captions.v1";
const CAPTION_MAX_SECONDS = 60;
const GROQ_ASR_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
// turbo first (216x realtime, 12% WER), large-v3 as the rescue (189x,
// 10.3%). Both are free on Groq, so escalating costs a second, not money.
const GROQ_ASR_MODEL = "whisper-large-v3-turbo";
const GROQ_ASR_MODEL_ACCURATE = "whisper-large-v3";

// Whisper narrates non-speech instead of staying quiet: a sung stretch comes
// back as "[Music]", "(OUTRO MUSIC)", "♪♪♪". Burning that into a video is
// worse than burning nothing -- which is exactly what a music-only short got.
const NON_SPEECH_TERMS = "music|outro music|intro music|applause|laughter|silence|inaudible|background music|singing|instrumental|no speech|sound effects|clapping|cheering|blank_audio";

// Bracketed only, e.g. "[Music]" / "(OUTRO MUSIC)" / "[BLANK_AUDIO]".
const NON_SPEECH_RE = new RegExp("^[\\s\\u266a~\\-]*[\\[\\(\\{]\\s*(" + NON_SPEECH_TERMS + ")\\s*[\\]\\)\\}][\\s\\u266a~\\-.!]*$", "i");

// Unbracketed, but only when it is a whole multi-word stage direction. A
// bare "music" is dropped nowhere: at word-level granularity that is far
// more likely to be a lyric ("the music never stops") than a Whisper tag,
// and a test caught exactly that.
const NON_SPEECH_PHRASE_RE = new RegExp("^[\\s\\u266a~\\-]*(outro music|intro music|background music|no speech|blank_audio|sound effects)[\\s\\u266a~\\-.!]*$", "i");

function isNonSpeech(text) {
  const t = String(text || "").trim();
  if (!t) return true;
  if (NON_SPEECH_RE.test(t)) return true;
  if (NON_SPEECH_PHRASE_RE.test(t)) return true;
  if (/^[\[\(\{].*[\]\)\}]$/.test(t)) return true;      // any bracketed aside
  return /^[\u266a~\-\s.]+$/.test(t);                      // just music notes
}

function stripNonSpeech(words) {
  return (words || []).filter((w) => !isNonSpeech(w.text));
}

/** Did Whisper actually hear anything, or did it shrug?
 *  Two cheap signals: almost nothing survives the filter, or what survives
 *  covers a sliver of the clip. A 45s song yielding four words is a failure
 *  even though the API returned 200. */
function transcriptLooksEmpty(words, durationSec) {
  const real = stripNonSpeech(words);
  if (real.length < 3) return true;
  if (!durationSec || durationSec <= 0) return false;
  const covered = real.reduce((sum, w) => sum + Math.max(0, w.end - w.start), 0);
  return covered / durationSec < 0.12;
}

// 224-token budget on Groq. A style hint, not an instruction: it biases the
// decoder toward transcribing sung words rather than labelling them.
const LYRICS_PROMPT =
  "Song lyrics, sung vocals. Transcribe the words that are sung, verse by verse. "
  + "Do not describe the music. Do not write [Music] or (outro music).";

/** Words -> caption lines.
 *
 *  This function is the difference between captions that look professional
 *  and captions that look automatic, so every rule in it is deliberate:
 *
 *   - at most 3 words and 22 characters a line. Longer lines force the eye
 *     to track sideways instead of reading in place;
 *   - a pause longer than 350ms starts a new line, because that pause is a
 *     phrase boundary the speaker already marked;
 *   - a line always breaks AFTER sentence punctuation, never before;
 *   - nothing is on screen for under 250ms, or fast speech strobes. The
 *     extension is clipped against the next line's start so they can never
 *     overlap and double-draw.
 */
function chunkWords(words, opts) {
  const o = opts || {};
  const maxWords = o.maxWords || 3;
  const maxChars = o.maxChars || 22;
  const gapBreak = o.gapBreak == null ? 0.35 : o.gapBreak;
  const minDur = o.minDur == null ? 0.25 : o.minDur;

  const out = [];
  let cur = null;

  for (const raw of words || []) {
    const text = String((raw && (raw.word != null ? raw.word : raw.text)) || "").trim();
    const start = Number(raw && raw.start);
    const end = Number(raw && raw.end);
    if (!text || !isFinite(start) || !isFinite(end) || end < start) continue;

    const last = cur && cur.words[cur.words.length - 1];
    const startsNew =
      !cur ||
      cur.words.length >= maxWords ||
      (cur.text + " " + text).length > maxChars ||
      start - cur.end > gapBreak ||
      /[.!?]$/.test(last.text);

    if (startsNew) {
      cur = { start, end, text, words: [{ text, start, end }] };
      out.push(cur);
    } else {
      cur.words.push({ text, start, end });
      cur.end = end;
      cur.text += " " + text;
    }
  }

  for (let i = 0; i < out.length; i++) {
    const c = out[i];
    const next = out[i + 1];
    if (c.end - c.start < minDur) c.end = c.start + minDur;
    if (next && c.end > next.start) c.end = next.start;
  }
  return out;
}

/** Linear scan is correct here: 60s of speech is ~40 chunks, and a binary
 *  search would be harder to read for a lookup that costs nothing. */
function activeChunkAt(chunks, t) {
  for (const c of chunks || []) {
    if (t >= c.start && t < c.end) return c;
  }
  return null;
}

function activeWordIndex(chunk, t) {
  if (!chunk) return -1;
  for (let i = chunk.words.length - 1; i >= 0; i--) {
    if (t >= chunk.words[i].start) return i;
  }
  return -1;
}

/** Every caption property the editor can change, with the bounds it must
 *  stay inside. Bounds are not decoration: a 0.2 font size is a word per
 *  screen, a 0 stroke disappears on white backgrounds, and a baseline below
 *  0.92 sits under Instagram's UI. */
const CAPTION_LIMITS = {
  size:     [0.028, 0.12],
  weight:   [400, 900],
  tracking: [-0.02, 0.12],
  maxWords: [1, 5],
  posY:     [0.25, 0.92],
  strokeW:  [0, 0.28],
};

const CAPTION_FONTS = [
  { id: "inter",  name: "inter",  stack: "Inter, system-ui, sans-serif" },
  { id: "mono",   name: "mono",   stack: "var(--font-mono)" },
  { id: "system", name: "system", stack: "system-ui, -apple-system, Roboto, 'Helvetica Neue', sans-serif" },
  { id: "serif",  name: "serif",  stack: "Georgia, 'Times New Roman', serif" },
];
const captionFontStack = (id) =>
  (CAPTION_FONTS.find((f) => f.id === id) || CAPTION_FONTS[0]).stack;

/** How the word being spoken is marked. Four behaviours rather than a
 *  colour picker alone, because "karaoke" is a motion decision as much as a
 *  colour one. */
const CAPTION_HIGHLIGHTS = [
  { id: "none",   name: "none",    hint: "every word the same" },
  { id: "colour", name: "colour",  hint: "spoken word changes colour" },
  { id: "pop",    name: "pop",     hint: "one word at a time, scaling in" },
  { id: "box",    name: "box",     hint: "spoken word on a filled chip" },
];

const CAPTION_SWATCHES = [
  "#FFFFFF", "#000000", "#5EEAD4", "#F5A623", "#F0576B", "#8B9CF7", "#7EED5A", "#FFE066",
];

const DEFAULT_CAPTION_STYLE = {
  font: "inter",
  size: 0.055,
  weight: 800,
  tracking: 0.01,
  upper: false,
  maxWords: 3,
  posY: 0.82,
  align: "center",
  fill: "#FFFFFF",
  active: "#5EEAD4",
  stroke: "#000000",
  strokeW: 0.16,
  highlight: "colour",
  boxColor: "#5EEAD4",
};

const CAPTION_PRESETS = [
  { id: "clean",   name: "clean",    patch: { highlight: "none",   size: 0.055, weight: 800, upper: false, fill: "#FFFFFF", strokeW: 0.16, maxWords: 3 } },
  { id: "karaoke", name: "karaoke",  patch: { highlight: "colour", size: 0.055, weight: 800, upper: false, active: "#5EEAD4", strokeW: 0.16, maxWords: 3 } },
  { id: "pop",     name: "word pop", patch: { highlight: "pop",    size: 0.078, weight: 900, upper: true,  active: "#F5A623", strokeW: 0.18, maxWords: 3 } },
  { id: "chip",    name: "chip",     patch: { highlight: "box",    size: 0.05,  weight: 800, upper: true,  boxColor: "#F5A623", fill: "#FFFFFF", strokeW: 0.08, maxWords: 2 } },
];

function sanitiseCaptionStyle(patch) {
  const out = { ...DEFAULT_CAPTION_STYLE, ...(patch || {}) };
  for (const key of Object.keys(CAPTION_LIMITS)) {
    const [lo, hi] = CAPTION_LIMITS[key];
    const n = Number(out[key]);
    out[key] = !isFinite(n) ? DEFAULT_CAPTION_STYLE[key] : Math.min(hi, Math.max(lo, n));
  }
  out.maxWords = Math.round(out.maxWords);
  out.weight = Math.round(out.weight / 100) * 100;
  if (!CAPTION_FONTS.some((f) => f.id === out.font)) out.font = DEFAULT_CAPTION_STYLE.font;
  if (!CAPTION_HIGHLIGHTS.some((h) => h.id === out.highlight)) out.highlight = DEFAULT_CAPTION_STYLE.highlight;
  if (["left", "center", "right"].indexOf(out.align) === -1) out.align = "center";
  out.upper = !!out.upper;
  return out;
}

/** Draws one frame of captions onto a 2D context sized W x H.
 *
 *  The live preview and the exporter both call this, so what you tune is
 *  exactly what gets burned in. A preview that renders through different
 *  code than the export is worse than no preview at all.
 */
function drawCaptions(ctx, chunk, t, rawStyle, W, H) {
  if (!chunk) return;
  const s = sanitiseCaptionStyle(rawStyle);
  const fontPx = Math.round(H * s.size);
  const strokePx = Math.round(fontPx * s.strokeW);

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.font = `${s.weight} ${fontPx}px ${captionFontStack(s.font)}`;

  const idx = activeWordIndex(chunk, t);
  const shown = s.highlight === "pop"
    ? [chunk.words[Math.max(0, idx)]].filter(Boolean)
    : chunk.words;
  if (!shown.length) { ctx.restore(); return; }

  const label = (w) => (s.upper ? w.text.toUpperCase() : w.text);
  const gap = fontPx * (0.28 + s.tracking);
  const widths = shown.map((w) => ctx.measureText(label(w)).width);
  const total = widths.reduce((a, b) => a + b, 0) + gap * (shown.length - 1);

  const pad = Math.round(W * 0.06);
  const baseline = Math.round(H * s.posY);
  let x =
    s.align === "left" ? pad :
    s.align === "right" ? W - pad - total :
    (W - total) / 2;

  for (let i = 0; i < shown.length; i++) {
    const w = shown[i];
    const isActive = s.highlight === "pop" ? true : chunk.words.indexOf(w) === idx;
    const cx = x + widths[i] / 2;

    let scale = 1;
    if (s.highlight === "pop" || (s.highlight === "box" && isActive)) {
      // 120ms ease-out. Longer than that and the motion lags the voice.
      const age = Math.max(0, t - w.start);
      const k = Math.min(1, age / 0.12);
      scale = 0.88 + 0.12 * (1 - Math.pow(1 - k, 3));
    }

    ctx.save();
    ctx.translate(cx, baseline);
    ctx.scale(scale, scale);

    if (s.highlight === "box" && isActive) {
      const bw = widths[i] + fontPx * 0.36;
      const bh = fontPx * 1.24;
      const r = Math.min(bh / 2, fontPx * 0.22);
      const bx = -bw / 2;
      const by = -fontPx * 0.92;
      ctx.beginPath();
      // hand-rolled rounded rect: roundRect() is still missing on enough
      // Android webviews to be worth four lines
      ctx.moveTo(bx + r, by);
      ctx.arcTo(bx + bw, by, bx + bw, by + bh, r);
      ctx.arcTo(bx + bw, by + bh, bx, by + bh, r);
      ctx.arcTo(bx, by + bh, bx, by, r);
      ctx.arcTo(bx, by, bx + bw, by, r);
      ctx.closePath();
      ctx.fillStyle = s.boxColor;
      ctx.fill();
    }

    if (strokePx > 0) {
      ctx.lineWidth = strokePx;
      ctx.strokeStyle = s.stroke;
      ctx.strokeText(label(w), 0, 0);
    }
    ctx.fillStyle =
      s.highlight === "box" && isActive ? s.fill :
      isActive && s.highlight !== "none" ? s.active :
      s.fill;
    ctx.fillText(label(w), 0, 0);
    ctx.restore();

    x += widths[i] + gap;
  }
  ctx.restore();
}

/** Five seconds of fake speech for the editor, with realistic word lengths
 *  and a pause in the middle so line breaking is visible while tuning. */
const CAPTION_SAMPLE_WORDS = [
  { word: "this", start: 0.10, end: 0.42 },
  { word: "is", start: 0.42, end: 0.62 },
  { word: "exactly", start: 0.62, end: 1.16 },
  { word: "how", start: 1.16, end: 1.40 },
  { word: "it", start: 1.40, end: 1.58 },
  { word: "burns", start: 1.58, end: 2.05 },
  { word: "in.", start: 2.05, end: 2.35 },
  { word: "tune", start: 2.95, end: 3.30 },
  { word: "it", start: 3.30, end: 3.48 },
  { word: "here", start: 3.48, end: 3.85 },
  { word: "first", start: 3.85, end: 4.35 },
];
const CAPTION_SAMPLE_LOOP = 5;

function CaptionPreview({ chunks, style, video, aspect }) {
  const ref = useRef(null);
  const raf = useRef(null);

  useEffect(() => {
    const draw = () => {
      const c = ref.current;
      if (c) {
        const ctx = c.getContext("2d");
        const W = c.width, H = c.height;
        const v = video && video.current;
        const live = v && v.readyState >= 2 && !v.paused;

        if (v && v.readyState >= 2) {
          try { ctx.drawImage(v, 0, 0, W, H); } catch { /* tainted or not ready */ }
        } else {
          // Stand-in backdrop. Mid-grey rather than black: white captions
          // over black always look good, which is exactly why it is the
          // wrong thing to design against.
          const g = ctx.createLinearGradient(0, 0, 0, H);
          g.addColorStop(0, "#2A3138");
          g.addColorStop(1, "#14171C");
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = "rgba(255,255,255,0.05)";
          for (let i = 0; i < 7; i++) ctx.fillRect(0, (H / 7) * i, W, 1);
        }

        const t = live ? v.currentTime : (performance.now() / 1000) % CAPTION_SAMPLE_LOOP;
        drawCaptions(ctx, activeChunkAt(chunks, t), t, style, W, H);
      }
      raf.current = requestAnimationFrame(draw);
    };
    raf.current = requestAnimationFrame(draw);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
  }, [chunks, style, video]);

  const h = Math.round(300 * (aspect || 16 / 9));
  return <canvas ref={ref} className="cap-preview" width={300} height={h} />;
}

function Stepper({ label, value, onLess, onMore, wide }) {
  return (
    <div className={`cap-row ${wide ? "wide" : ""}`}>
      <span className="cap-row-label">{label}</span>
      <div className="cap-step">
        <button onClick={onLess} aria-label={`decrease ${label}`}>−</button>
        <span className="cap-step-val">{value}</span>
        <button onClick={onMore} aria-label={`increase ${label}`}>+</button>
      </div>
    </div>
  );
}

function ColourRow({ label, value, onChange }) {
  return (
    <div className="cap-row wide">
      <span className="cap-row-label">{label}</span>
      <div className="cap-swatches">
        {CAPTION_SWATCHES.map((c) => (
          <button
            key={c}
            className={`cap-swatch ${value.toLowerCase() === c.toLowerCase() ? "on" : ""}`}
            style={{ background: c }}
            onClick={() => onChange(c)}
            aria-label={`${label} ${c}`}
          />
        ))}
        <label className="cap-swatch custom" aria-label={`${label} custom colour`}>
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
          <span>+</span>
        </label>
      </div>
    </div>
  );
}

function CaptionEditor({ style, setStyle }) {
  const set = (patch) => setStyle(sanitiseCaptionStyle({ ...style, ...patch }));
  const pct = (v) => `${Math.round(v * 100)}%`;

  return (
    <div className="cap-editor">
      <div className="section-header"><span>PRESETS</span></div>
      <div className="cap-chips">
        {CAPTION_PRESETS.map((p) => (
          <button key={p.id} className="cap-chip" onClick={() => { set(p.patch); sound.click(); }}>
            {p.name}
          </button>
        ))}
        <button className="cap-chip" onClick={() => { setStyle({ ...DEFAULT_CAPTION_STYLE }); sound.click(); }}>
          reset
        </button>
      </div>

      <div className="section-header"><span>TYPE</span></div>
      <div className="cap-chips">
        {CAPTION_FONTS.map((f) => (
          <button
            key={f.id}
            className={`cap-chip ${style.font === f.id ? "on" : ""}`}
            style={{ fontFamily: f.stack }}
            onClick={() => { set({ font: f.id }); sound.click(); }}
          >
            {f.name}
          </button>
        ))}
      </div>
      <Stepper label="size" value={pct(style.size)}
               onLess={() => set({ size: style.size - 0.005 })}
               onMore={() => set({ size: style.size + 0.005 })} />
      <Stepper label="weight" value={style.weight}
               onLess={() => set({ weight: style.weight - 100 })}
               onMore={() => set({ weight: style.weight + 100 })} />
      <Stepper label="spacing" value={pct(style.tracking)}
               onLess={() => set({ tracking: style.tracking - 0.01 })}
               onMore={() => set({ tracking: style.tracking + 0.01 })} />
      <Stepper label="words / line" value={style.maxWords}
               onLess={() => set({ maxWords: style.maxWords - 1 })}
               onMore={() => set({ maxWords: style.maxWords + 1 })} />
      <div className="cap-row">
        <span className="cap-row-label">caps</span>
        <button className={`cap-chip ${style.upper ? "on" : ""}`} onClick={() => { set({ upper: !style.upper }); sound.click(); }}>
          {style.upper ? "UPPERCASE" : "as spoken"}
        </button>
      </div>

      <div className="section-header"><span>POSITION</span></div>
      <Stepper label="height" value={pct(style.posY)}
               onLess={() => set({ posY: style.posY - 0.02 })}
               onMore={() => set({ posY: style.posY + 0.02 })} />
      <div className="cap-row">
        <span className="cap-row-label">align</span>
        <div className="cap-chips tight">
          {["left", "center", "right"].map((a) => (
            <button key={a} className={`cap-chip ${style.align === a ? "on" : ""}`}
                    onClick={() => { set({ align: a }); sound.click(); }}>
              {a}
            </button>
          ))}
        </div>
      </div>

      <div className="section-header"><span>HIGHLIGHT</span></div>
      <div className="cap-chips">
        {CAPTION_HIGHLIGHTS.map((h) => (
          <button key={h.id} className={`cap-chip ${style.highlight === h.id ? "on" : ""}`}
                  onClick={() => { set({ highlight: h.id }); sound.click(); }}>
            {h.name}
          </button>
        ))}
      </div>
      <div className="cap-hint">
        {(CAPTION_HIGHLIGHTS.find((h) => h.id === style.highlight) || {}).hint}
      </div>

      <div className="section-header"><span>COLOUR</span></div>
      <ColourRow label="text" value={style.fill} onChange={(c) => set({ fill: c })} />
      {style.highlight !== "none" && style.highlight !== "box" && (
        <ColourRow label="spoken" value={style.active} onChange={(c) => set({ active: c })} />
      )}
      {style.highlight === "box" && (
        <ColourRow label="chip" value={style.boxColor} onChange={(c) => set({ boxColor: c })} />
      )}
      <ColourRow label="outline" value={style.stroke} onChange={(c) => set({ stroke: c })} />
      <Stepper label="outline width" value={pct(style.strokeW)}
               onLess={() => set({ strokeW: style.strokeW - 0.02 })}
               onMore={() => set({ strokeW: style.strokeW + 0.02 })} />
    </div>
  );
}

/** Groq's verbose_json, flattened. Words come back under `words` when
 *  word granularity is requested; some responses only carry `segments`, so
 *  that is the documented fallback rather than an empty caption track. */
function wordsFromGroqResponse(json) {
  if (!json || typeof json !== "object") return [];
  if (Array.isArray(json.words) && json.words.length) {
    return json.words.map((w) => ({ text: String(w.word || w.text || ""), start: +w.start, end: +w.end }));
  }
  if (Array.isArray(json.segments)) {
    return json.segments.map((sg) => ({ text: String(sg.text || "").trim(), start: +sg.start, end: +sg.end }));
  }
  return [];
}

function groqKeys() {
  return getAIKeys().filter((k) => String(k).startsWith("gsk_"));
}

async function transcribeAudio(wavBlob, apiKey, opts) {
  const o = opts || {};
  const form = new FormData();
  form.append("file", wavBlob, "audio.wav");
  form.append("model", o.model || GROQ_ASR_MODEL);
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  form.append("temperature", "0");
  // Language detection is documented as less reliable on sung vocals, so
  // state it rather than let Whisper guess.
  if (o.language) form.append("language", o.language);
  if (o.prompt) form.append("prompt", o.prompt);

  const res = await fetch(GROQ_ASR_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });

  if (res.status === 401) throw new Error("that Groq key was rejected");
  if (res.status === 429) throw new Error("Groq rate limit — wait a minute");
  if (!res.ok) {
    let detail = "";
    try { detail = (await res.json()).error?.message || ""; } catch {}
    throw new Error(detail || `transcription failed (${res.status})`);
  }
  return wordsFromGroqResponse(await res.json());
}

/** Strips the video down to what Whisper actually wants: 16kHz mono.
 *  A 60s phone clip is 60-150MB and Groq's free tier caps uploads at 25MB,
 *  so sending the file as-is is not an option. 16kHz mono WAV is ~1.9MB a
 *  minute, and Whisper resamples to 16kHz internally anyway -- nothing is
 *  lost by doing it here. */
function openVideo(file) {
  return new Input({ source: new BlobSource(file), formats: [MP4, QTFF] });
}

/** Mono 16-bit PCM in a 44-byte WAV header. Hand-written because pulling in
 *  the library's generic conversion pipeline for this cost 560kB of bundle,
 *  and a WAV header is the most stable file format in computing. */
function encodeWav(samples, sampleRate) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buf);
  const str = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  str(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  str(8, "WAVEfmt ");
  view.setUint32(16, 16, true);          // PCM header size
  view.setUint16(20, 1, true);           // format = PCM
  view.setUint16(22, 1, true);           // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);  // byte rate
  view.setUint16(32, 2, true);           // block align
  view.setUint16(34, 16, true);          // bits per sample
  str(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return buf;
}

/** Nearest-neighbour down to 16kHz mono. Whisper resamples to 16kHz itself,
 *  and speech has nothing above 8kHz worth keeping, so a fancier filter
 *  would cost code and change no transcript. */
function downmixTo16k(channels, srcRate, dstRate) {
  const src = channels[0];
  const n = channels.length;
  const ratio = srcRate / dstRate;
  const outLen = Math.floor(src.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const idx = Math.floor(i * ratio);
    let sum = 0;
    for (let c = 0; c < n; c++) sum += channels[c][idx] || 0;
    out[i] = sum / n;
  }
  return out;
}

async function extractAudioForASR(file) {
  const input = openVideo(file);
  const track = await input.getPrimaryAudioTrack();
  if (!track) throw new Error("that clip has no audio track");

  const sink = new AudioBufferSink(track);
  const parts = [];
  let rate = 16000;
  for await (const wrapped of sink.buffers()) {
    const ab = wrapped.buffer;
    rate = ab.sampleRate;
    const chans = [];
    for (let c = 0; c < ab.numberOfChannels; c++) chans.push(ab.getChannelData(c));
    parts.push(downmixTo16k(chans, rate, 16000));
  }

  let total = 0;
  for (const p of parts) total += p.length;
  const all = new Float32Array(total);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }

  return new Blob([encodeWav(all, 16000)], { type: "audio/wav" });
}

async function probeVideo(file) {
  const input = openVideo(file);
  const track = await input.getPrimaryVideoTrack();
  const duration = await input.computeDuration();
  const audio = await input.getPrimaryAudioTrack();
  return {
    duration,
    width: track ? track.displayWidth : 0,
    height: track ? track.displayHeight : 0,
    hasAudio: !!audio,
  };
}

/** Encodes a two-second 320x180 clip and reads it back.
 *
 *  Capability flags lie: isConfigSupported() can say yes on a device whose
 *  encoder then fails at finalize, which you'd otherwise discover 45 seconds
 *  into a real export. Actually producing a file and re-parsing it is the
 *  only answer worth trusting, and at this size it costs well under a second.
 */
async function encodeProbeClip(seconds = 2, fps = 12) {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 180;
  const ctx = canvas.getContext("2d", { alpha: false });

  const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
  const source = new CanvasSource(canvas, { codec: "avc", bitrate: 400000 });
  output.addVideoTrack(source);
  await output.start();

  const frames = Math.max(2, Math.round(seconds * fps));
  for (let i = 0; i < frames; i++) {
    ctx.fillStyle = i % 2 ? "#101418" : "#1b2026";
    ctx.fillRect(0, 0, 320, 180);
    await source.add(i / fps, 1 / fps);
  }
  source.close();
  await output.finalize();
  return new Blob([output.target.buffer], { type: "video/mp4" });
}

/** Does this phone actually have the hardware path? A few seconds of checking
 *  beats forty-five seconds of encoding that fails at the finalize step. */
async function codecSelfTest() {
  const result = {
    webcodecs: typeof VideoEncoder !== "undefined",
    encodeH264: false, decodeH264: false, roundTrip: false, ms: 0, note: "",
  };
  if (!result.webcodecs) { result.note = "this browser has no WebCodecs"; return result; }

  try { result.encodeH264 = await canEncodeVideo("avc", { width: 1080, height: 1920 }); }
  catch (err) { result.note = String(err.message || err); }

  try {
    const support = await VideoDecoder.isConfigSupported({ codec: "avc1.42001f", codedWidth: 1080, codedHeight: 1920 });
    result.decodeH264 = !!support.supported;
  } catch { /* leave false */ }

  if (result.encodeH264) {
    const t0 = Date.now();
    try {
      const blob = await encodeProbeClip(1, 12);
      const back = new Input({ source: new BlobSource(blob), formats: [MP4] });
      const track = await back.getPrimaryVideoTrack();
      result.roundTrip = !!track && blob.size > 1000;
      result.ms = Date.now() - t0;
    } catch (err) {
      result.note = `encode failed for real: ${String(err.message || err)}`;
    }
  }

  if (!result.note && !result.encodeH264) result.note = "no H.264 encoder — export unavailable, preview still works";
  if (!result.note && result.roundTrip) result.note = "export will work on this device";
  return result;
}

/** Burns the captions in. Decode -> draw -> encode, all on the device's own
 *  media hardware, with the original audio track copied across WITHOUT
 *  re-encoding (so no quality loss and no dependence on an AAC encoder). */
async function burnCaptions(file, chunks, style, onProgress) {
  const input = openVideo(file);
  const videoTrack = await input.getPrimaryVideoTrack();
  if (!videoTrack) throw new Error("no video track in that file");

  const duration = await input.computeDuration();
  const W = videoTrack.displayWidth;
  const H = videoTrack.displayHeight;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { alpha: false });

  const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
  const videoSource = new CanvasSource(canvas, { codec: "avc", bitrate: QUALITY_HIGH });
  output.addVideoTrack(videoSource);

  // Audio: copy the encoded packets straight through. Re-encoding would cost
  // quality and would depend on an AAC *encoder*, which is the one codec
  // whose availability varies most across Android builds.
  const audioTrack = await input.getPrimaryAudioTrack();
  let audioSource = null;
  if (audioTrack) {
    try {
      const codec = await audioTrack.getCodec();
      if (codec) {
        audioSource = new EncodedAudioPacketSource(codec);
        output.addAudioTrack(audioSource);
      }
    } catch { audioSource = null; }   // no copyable audio: ship video-only
  }

  await output.start();

  if (audioSource) {
    const sink = new EncodedPacketSink(audioTrack);
    const meta = await audioTrack.getDecoderConfig();
    for await (const packet of sink.packets()) {
      await audioSource.add(packet, { decoderConfig: meta });
    }
    audioSource.close();
  }

  const sink = new CanvasSink(videoTrack, { poolSize: 2 });
  let last = 0;
  for await (const wrapped of sink.canvases()) {
    const t = wrapped.timestamp;
    ctx.drawImage(wrapped.canvas, 0, 0, W, H);
    drawCaptions(ctx, activeChunkAt(chunks, t), t, style, W, H);
    const dur = Math.max(1 / 60, (wrapped.duration || 1 / 30));
    await videoSource.add(t, dur);
    last = t;
    if (onProgress && duration) onProgress(Math.min(0.99, t / duration));
  }

  videoSource.close();
  await output.finalize();
  if (onProgress) onProgress(1);
  return new Blob([output.target.buffer], { type: "video/mp4" });
}

function CaptionsTool() {
  const [file, setFile] = useState(null);
  const [info, setInfo] = useState(null);
  const [words, setWords] = useState([]);
  const [style, setStyle] = useState(() => {
    const v = loadStored(STORAGE_KEY_CAPTIONS, null);
    return sanitiseCaptionStyle(v && v.style);
  });
  const [stage, setStage] = useState("idle");
  const [msg, setMsg] = useState(null);
  const [progress, setProgress] = useState(0);
  const [caps, setCaps] = useState(null);
  const [playing, setPlaying] = useState(false);

  const videoRef = useRef(null);
  const urlRef = useRef(null);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_CAPTIONS, JSON.stringify({ style })); } catch {}
  }, [style]);

  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  // Re-chunking is cheap and has to follow words-per-line, so it is derived
  // rather than stored -- storing it meant the setting silently did nothing
  // until you re-transcribed.
  const realChunks = useMemo(
    () => chunkWords(words, { maxWords: style.maxWords }),
    [words, style.maxWords]
  );
  const sampleChunks = useMemo(
    () => chunkWords(CAPTION_SAMPLE_WORDS, { maxWords: style.maxWords }),
    [style.maxWords]
  );
  const previewChunks = realChunks.length ? realChunks : sampleChunks;
  const aspect = info && info.width ? info.height / info.width : 16 / 9;

  const pick = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    setMsg(null);
    setWords([]);
    setStage("probing");
    try {
      const meta = await probeVideo(f);
      if (meta.duration > CAPTION_MAX_SECONDS + 0.5) {
        setStage("idle");
        setMsg({ type: "err", text: `${Math.round(meta.duration)}s — trim it under ${CAPTION_MAX_SECONDS}s first` });
        return;
      }
      if (!meta.hasAudio) {
        setStage("idle");
        setMsg({ type: "err", text: "that clip has no audio track" });
        return;
      }
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = URL.createObjectURL(f);
      setFile(f);
      setInfo(meta);
      setStage("picked");
    } catch (err) {
      setStage("idle");
      setMsg({ type: "err", text: `couldn't read that file — ${String(err.message || err)}` });
    }
  };

  const transcribe = async () => {
    const keys = groqKeys();
    if (!keys.length) {
      setMsg({ type: "err", text: "needs a Groq key (gsk_…) — add one in the AI tab" });
      return;
    }
    setStage("transcribing");
    setMsg(null);
    try {
      const wav = await extractAudioForASR(file);
      const dur = (info && info.duration) || 0;

      let got = await transcribeAudio(wav, keys[0], { language: "en", prompt: LYRICS_PROMPT });
      let usedModel = "turbo";

      // If pass one came back as little more than "[Music]", escalate to the
      // accurate model before giving up. Sung vocals are the documented weak
      // spot and large-v3 is free too.
      if (transcriptLooksEmpty(got, dur)) {
        setMsg({ type: "ok", text: "mostly music — retrying with the accurate model…" });
        got = await transcribeAudio(wav, keys[0], {
          model: GROQ_ASR_MODEL_ACCURATE, language: "en", prompt: LYRICS_PROMPT,
        });
        usedModel = "large-v3";
      }

      const clean = stripNonSpeech(got);
      if (!clean.length) {
        throw new Error("no words could be made out — if it is sung, the vocals may sit too far under the mix");
      }

      setWords(clean);
      setStage("ready");
      const dropped = got.length - clean.length;
      setMsg({ type: "ok", text:
        `${clean.length} words · ${usedModel}`
        + (dropped ? ` · dropped ${dropped} music tag${dropped === 1 ? "" : "s"}` : "")
        + ` · ${Math.round(wav.size / 1024)} KB sent` });
      sound.success();
    } catch (err) {
      setStage("picked");
      setMsg({ type: "err", text: String(err.message || err) });
      sound.error();
    }
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) { v.play(); setPlaying(true); } else { v.pause(); setPlaying(false); }
    sound.click();
  };

  const exportVideo = async () => {
    setStage("exporting");
    setProgress(0);
    setMsg(null);
    try {
      const blob = await burnCaptions(file, realChunks, style, setProgress);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `captioned-${Date.now()}.mp4`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      setStage("ready");
      setMsg({ type: "ok", text: `exported ${(blob.size / 1048576).toFixed(1)} MB` });
      sound.success();
    } catch (err) {
      setStage("ready");
      setMsg({ type: "err", text: `export failed — ${String(err.message || err)}` });
      sound.error();
    }
  };

  return (
    <div className="cap">
      {/* The preview is always on, with or without a clip: the whole point
          is that you can design the look before you have footage, and the
          five-second sample loop is long enough to show a line break. */}
      <div className="cap-preview-wrap">
        <CaptionPreview chunks={previewChunks} style={style} video={videoRef} aspect={aspect} />
        {!file && <div className="cap-preview-tag">sample · 5s loop</div>}
      </div>

      {file && (
        <video
          ref={videoRef}
          src={urlRef.current}
          className="cap-source"
          playsInline
          loop
          muted={false}
          onEnded={() => setPlaying(false)}
        />
      )}

      <div className="cap-actions">
        <label className="pomo-btn primary cap-file">
          <input type="file" accept="video/*" onChange={pick} />
          {file ? "change clip" : "choose clip"}
        </label>
        {file && <button className="pomo-btn" onClick={togglePlay}>{playing ? "pause" : "play"}</button>}
        {file && !realChunks.length && stage !== "transcribing" && (
          <button className="pomo-btn primary" onClick={transcribe}>get captions</button>
        )}
        {stage === "transcribing" && <button className="pomo-btn" disabled>listening…</button>}
        {realChunks.length > 0 && stage !== "exporting" && (
          <button className="pomo-btn primary" onClick={exportVideo}>export mp4</button>
        )}
      </div>

      <div className="cap-meta">
        {info ? `${info.width}×${info.height} · ${info.duration.toFixed(1)}s` : `no clip yet · under ${CAPTION_MAX_SECONDS}s`}
        {realChunks.length ? ` · ${realChunks.length} lines` : ""}
      </div>

      {msg && <pre className={`cap-msg ${msg.type}`}>{msg.text}</pre>}

      {stage === "exporting" && (
        <div className="cap-progress">
          <div className="cap-progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
          <span>{Math.round(progress * 100)}%</span>
        </div>
      )}

      <CaptionEditor style={style} setStyle={setStyle} />

      <div className="section-header"><span>DEVICE</span></div>
      <div className="cap-actions">
        <button className="pomo-btn" onClick={async () => { setCaps(await codecSelfTest()); }}>check phone</button>
      </div>
      {caps && (
        <pre className="cap-note">
          {`webcodecs   ${caps.webcodecs ? "yes" : "no"}\n`}
          {`h.264 encode ${caps.encodeH264 ? "yes" : "no"}\n`}
          {`h.264 decode ${caps.decodeH264 ? "yes" : "no"}\n`}
          {`real encode  ${caps.roundTrip ? `yes · ${caps.ms}ms for 1s` : "no"}`}
          {caps.note ? `\n${caps.note}` : ""}
        </pre>
      )}
      <pre className="cap-note">
        only the audio leaves the phone (~2 MB), and only to Groq for the
        timings. the video is captioned here on the device.
      </pre>
    </div>
  );
}

export { CaptionsTool, burnCaptions, chunkWords, codecSelfTest, encodeProbeClip, probeVideo };
