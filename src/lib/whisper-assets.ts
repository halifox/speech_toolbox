export const WHISPER_MODEL = "onnx-community/whisper-tiny";
export const WHISPER_REVISION = "ff4177021cc41f7db950912b73ea4fdf7d01d8e7";
export const WHISPER_MODEL_ROOT = new URL(
  `${import.meta.env.BASE_URL}models/${WHISPER_REVISION.slice(0, 8)}/`,
  self.location.origin,
).href;
