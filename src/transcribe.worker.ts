import { env, pipeline, Tensor, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";
import ortModule from "../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs?url";
import ortWasm from "../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm?url";
import { SAMPLE_RATE, type Backend, type Job, type WhisperModel, type WorkerReply } from "./lib/protocol";
import { installAdditionalModelLoader, smallModelPath, smallModelRevision } from "./lib/additional-model-assets";

import { detectSpeech } from "./lib/silero-vad";
import { planSegments } from "./lib/speech-segments";
import { WHISPER_MODEL, WHISPER_MODEL_ROOT, WHISPER_REVISION } from "./lib/whisper-assets";

installAdditionalModelLoader();
env.localModelPath = WHISPER_MODEL_ROOT;
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.useBrowserCache = true;
// Avoid nested Wasm workers and the need for cross-origin isolation.
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.wasmPaths = {
    mjs: new URL(ortModule, self.location.href).href,
    wasm: new URL(ortWasm, self.location.href).href,
  };
}

let active: { backend: Backend; model: WhisperModel; recognizer: AutomaticSpeechRecognitionPipeline } | undefined;

function normalizedCharacters(text: string) {
  return Array.from(text.matchAll(/[\p{L}\p{N}]/gu), (match) => ({
    value: match[0].toLowerCase(),
    end: match.index + match[0].length,
  }));
}

function editDistance(left: string[], right: string[]) {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (const [index, character] of left.entries()) {
    const row = [index + 1];
    for (const [column, candidate] of right.entries()) {
      row.push(Math.min(row[column] + 1, previous[column + 1] + 1, previous[column] + Number(character !== candidate)));
    }
    previous = row;
  }
  return previous[right.length];
}

function appendSegment(previous: string, next: string) {
  if (!previous || !next) return previous || next;
  const left = normalizedCharacters(previous.slice(-100)).slice(-40).map(({ value }) => value);
  const right = normalizedCharacters(next.slice(0, 100)).slice(0, 40);
  const prefix = right.map(({ value }) => value);
  let trimEnd = 0;
  let bestScore = 0;
  for (let count = right.length; count >= 4; count--) {
    const end = right[count - 1].end;
    // Keep partial English words intact.
    if (/[a-z]/i.test(next[end - 1]) && /^[a-z]/i.test(next.slice(end))) continue;
    const head = prefix.slice(0, count);
    for (let size = Math.max(4, count - 2); size <= Math.min(left.length, count + 2); size++) {
      const distance = editDistance(left.slice(-size), head);
      const length = Math.max(size, count);
      // Brief matches must be exact. Longer ones can differ by a few characters.
      if (distance > Math.min(3, Math.floor(length / 4))) continue;
      if (distance && length < 8) continue;
      const score = length - 3 * distance;
      if (score <= bestScore) continue;
      bestScore = score;
      trimEnd = end;
    }
  }
  if (trimEnd) next = next.slice(trimEnd).replace(/^[\s\p{P}]+/u, "");
  if (!next) return previous;
  return joinSegment(previous, next);
}

function joinSegment(previous: string, next: string) {
  if (!previous) return next;
  const joinsChinese = /\p{Script=Han}[，。！？、；：]?$/u.test(previous) && /^\p{Script=Han}/u.test(next);
  return previous + (joinsChinese ? "" : " ") + next;
}

function hasAudio(audio: Float32Array) {
  // Check short windows so quiet stretches do not obscure brief speech.
  let energy = 0;
  for (let i = 0; i < audio.length; i++) {
    energy += audio[i] * audio[i];
    if ((i + 1) % 1600 === 0 || i === audio.length - 1) {
      const length = i % 1600 + 1;
      if (energy / length > 0.000001) return true;
      energy = 0;
    }
  }
  return false;
}

async function detectLanguage(recognizer: AutomaticSpeechRecognitionPipeline, audio: Float32Array) {
  // Transformers.js 3 defaults to English when language is omitted. Whisper
  // predicts the source language immediately after its start-of-transcript token.
  const baseConfig = recognizer.model.generation_config;
  const config = baseConfig as (NonNullable<typeof baseConfig> & { lang_to_id?: Record<string, number> }) | null;
  const languages = Object.entries(config?.lang_to_id ?? {});
  if (config?.decoder_start_token_id == null || !languages.length) {
    throw new Error("The Whisper model is missing its language tokens.");
  }
  const { input_features } = await recognizer.processor(audio) as { input_features: Tensor };
  const decoder_input_ids = new Tensor("int64", [BigInt(config.decoder_start_token_id)], [1, 1]);
  let output: Record<string, Tensor> | undefined;
  try {
    const tensors: Record<string, Tensor> = await recognizer.model.forward({ input_features, decoder_input_ids });
    output = tensors;
    const logits = tensors.logits.data as Float32Array;
    const [bestToken] = languages.reduce((best, candidate) => logits[candidate[1]] > logits[best[1]] ? candidate : best);
    return bestToken;
  } finally {
    for (const tensor of Object.values(output ?? {})) tensor.dispose();
    decoder_input_ids.dispose();
    input_features.dispose();
  }
}

self.onmessage = async ({ data: { id, audio, language, backend, model, diarize, live } }: MessageEvent<Job>) => {
  const send = (message: WorkerReply) => self.postMessage(message);
  if (backend === "webgpu") {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
    const adapter = await gpu?.requestAdapter().catch(() => null);
    if (!adapter) {
      send({ id, error: "当前设备或浏览器无法使用 WebGPU。请返回表单手动选择 WASM，或使用支持 WebGPU 的浏览器。" });
      return;
    }
  }

  let segments: { start: number; end: number; speaker?: number }[] = [];
  let vadFailed = false;
  if (diarize) {
    send({ id, status: { stage: "diarizing" } });
    try {
      const { detectSpeakerSegments } = await import("./lib/speaker-diarization");
      segments = await detectSpeakerSegments(audio);
    } catch (error) {
      console.error("Speaker diarization failed", error);
      send({ id, error: "说话人区分失败。请检查模型资源和设备内存，再重试。" });
      return;
    }
  } else {
    send({ id, status: { stage: "detecting-speech" } });
    let speech;
    try {
      speech = await detectSpeech(audio);
    } catch (error) {
      console.warn("Silero VAD failed; using overlapping windows", error);
      vadFailed = true;
      speech = hasAudio(audio) ? [{ start: 0, end: audio.length }] : [];
    }
    segments = planSegments(speech, audio.length);
  }
  if (!segments.length) {
    if (live) send({ id, text: "", backend });
    else send({ id, error: "未识别到语音。请确认文件有清晰可听的人声。" });
    return;
  }

  async function run(device: Backend) {
    if (active?.backend !== device || active.model !== model) {
      if (active) await active.recognizer.dispose().catch(() => {});
      active = undefined;
      send({ id, status: { stage: "loading", backend: device } });
      try {
        const recognizer = await pipeline("automatic-speech-recognition", model === "small" ? smallModelPath : WHISPER_MODEL, {
          device,
          revision: model === "small" ? smallModelRevision : WHISPER_REVISION,
          dtype: device === "webgpu" ? "fp32" : "q8",
          progress_callback: (event) => {
            if (event.status === "progress") {
              send({ id, status: {
                stage: "loading", backend: device, file: event.file,
                percent: Number.isFinite(event.progress) ? event.progress : undefined,
              } });
            }
          },
        });
        active = { backend: device, model, recognizer };
      } catch (error) {
        console.error("Whisper model initialization failed", error);
        throw new Error(device === "webgpu"
          ? "WebGPU 模型加载失败。请重试，或返回表单手动选择 WASM。"
          : "WASM 模型加载失败。请检查浏览器存储空间和设备内存，再重试。");
      }
    }

    const total = segments.length;
    let lastTextEnd = 0;
    let lastSpeaker: number | undefined;
    let text = "";
    let sourceLanguage: string | undefined = language === "auto" ? undefined : language;
    send({ id, status: { stage: "transcribing", backend: device, done: 0, total } });
    for (const [index, { start, end, speaker }] of segments.entries()) {
      const segment = audio.subarray(start, end);
      if (!vadFailed || hasAudio(segment)) {
        try {
          sourceLanguage ??= await detectLanguage(active.recognizer, segment);
          const output = await active.recognizer(segment, {
            language: sourceLanguage,
            task: "transcribe",
          });
          const result = Array.isArray(output) ? output[0] : output;
          const segmentText = result.text.trim();
          if (segmentText) {
            if (speaker !== undefined && speaker !== lastSpeaker) {
              text += `${text ? "\n\n" : ""}说话人 ${speaker + 1}：${segmentText}`;
            } else {
              text = start < lastTextEnd ? appendSegment(text, segmentText) : joinSegment(text, segmentText);
            }
            lastSpeaker = speaker;
            lastTextEnd = end;
          }
        } catch (error) {
          console.error("Whisper inference failed", error);
          throw new Error(device === "webgpu"
            ? "WebGPU 转写失败。请重试，或返回表单手动选择 WASM。"
            : "WASM 转写失败。请重试，或尝试更短的音频。");
        }
      }
      send({ id, status: { stage: "transcribing", backend: device, done: index + 1, total } });
    }
    return text;
  }

  try {
    const text = await run(backend);
    if (text || live) send({ id, text, backend });
    else send({ id, error: "未识别到语音。请确认文件有清晰可听的人声。" });
  } catch (error) {
    send({ id, error: error instanceof Error ? error.message : "转写失败，请重试。" });
  }
};
