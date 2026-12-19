export const SAMPLE_RATE = 16_000;
export const MAX_BYTES = 100 * 1024 * 1024;
export const MAX_SECONDS = 20 * 60;

export const languages = [
  { value: "auto", label: "自动识别" },
  { value: "chinese", label: "中文" },
  { value: "english", label: "英文" },
] as const;

export type Language = (typeof languages)[number]["value"];
export type Backend = "webgpu" | "wasm";
export const whisperModels = [
  { value: "tiny", label: "Whisper Tiny" },
  { value: "small", label: "Whisper Small" },
] as const;
export type WhisperModel = (typeof whisperModels)[number]["value"];

export type Job = { id: number; audio: Float32Array; language: Language; backend: Backend; model: WhisperModel; diarize: boolean; live?: boolean };
export type Status =
  | { stage: "reading" | "decoding" | "starting" | "detecting-speech" }
  | { stage: "diarizing" }
  | { stage: "loading"; backend: Backend; file?: string; percent?: number }
  | { stage: "transcribing"; backend: Backend; done: number; total: number };

export type WorkerReply = { id: number } & (
  | { status: Status }
  | { text: string; backend: Backend }
  | { error: string }
);
