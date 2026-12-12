// Stand-in used ONLY when the real `mediabunny` package is not installed
// (see scripts/build.mjs and the "Build environment" note in AGENTS.md).
// Everything except video captions keeps working; the captions tool reports
// that export is unavailable instead of crashing the bundle.
const missing = () => { throw new Error("video export unavailable: this bundle was built without the mediabunny package. Run `npm install && npm run build`."); };
class Unavailable { constructor() { missing(); } }
export const Input = Unavailable, Output = Unavailable, BlobSource = Unavailable, BufferTarget = Unavailable;
export const MP4 = {}, QTFF = {};
export const Mp4OutputFormat = Unavailable, CanvasSink = Unavailable, CanvasSource = Unavailable;
export const AudioBufferSink = Unavailable, EncodedPacketSink = Unavailable, EncodedAudioPacketSource = Unavailable;
export const canEncodeVideo = async () => false;
export const QUALITY_HIGH = 0;
