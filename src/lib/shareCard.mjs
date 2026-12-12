// Draws the weekly share card onto any 2D context (1080x1350). No DOM access here,
// so it can be unit-tested with a recording context. Colours are passed in (theme tokens).
export const CARD_W = 1080, CARD_H = 1350;

export function drawShareCard(ctx, d, c) {
  const W = CARD_W, H = CARD_H, mono = "'JetBrains Mono', ui-monospace, monospace";
  ctx.fillStyle = c.bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = c.border; ctx.lineWidth = 4; ctx.strokeRect(40, 40, W - 80, H - 80);
  const text = (s, x, y, size, color, align = "left", weight = "400") => { ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${mono}`; ctx.textAlign = align; ctx.fillText(s, x, y); };

  text("tasks.sh", 90, 140, 44, c.accent, "left", "700");
  text(d.range, W - 90, 140, 32, c.muted, "right");
  text(String(d.total), 90, 400, 220, c.text, "left", "700");
  text("check-ins this week", 90, 460, 40, c.muted);
  text(d.delta === 0 ? "same as last week" : `${d.delta > 0 ? "▲" : "▼"} ${Math.abs(d.delta)} vs last week`, 90, 520, 36, d.delta < 0 ? c.danger : c.accent2);

  // seven bars
  const max = Math.max(1, ...d.bars.map((b) => b.value));
  const x0 = 90, base = 900, bw = 100, gap = (W - 180 - bw * 7) / 6, top = 620;
  d.bars.forEach((b, i) => {
    const h = Math.max(b.value > 0 ? 8 : 0, ((base - top) * b.value) / max);
    ctx.fillStyle = b.hot ? c.accent2 : c.accent; ctx.globalAlpha = b.hot ? 1 : 0.75;
    ctx.fillRect(x0 + i * (bw + gap), base - h, bw, h); ctx.globalAlpha = 1;
    text(b.label, x0 + i * (bw + gap) + bw / 2, base + 50, 30, c.muted, "center");
  });

  text(`${d.activeDays}/7 active days · ${d.perfectDays} perfect`, 90, 1040, 38, c.text);
  if (d.streak) text(`🔥 ${d.streak.label}: ${d.streak.days}-day streak`, 90, 1110, 36, c.accent);
  if (d.focusMin) text(`focus: ${Math.floor(d.focusMin / 60)}h ${d.focusMin % 60}m`, 90, 1180, 36, c.muted);
  text("made with tasks.sh", W / 2, H - 80, 28, c.muted, "center");
}
