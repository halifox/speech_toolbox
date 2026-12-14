import { AutoProcessor, ChatterboxModel, Tensor, env } from "transformers-voice";
import type { VoiceReply, VoiceRequest } from "./lib/voice-clone";

const modelId = "onnx-community/chatterbox-ONNX";
const revision = "3cab09af388d3f02bba43443fce88c1f4525ac43";
env.allowLocalModels = false;
env.useBrowserCache = true;
if (env.backends.onnx.wasm) env.backends.onnx.wasm.numThreads = 1;

let loaded: { model: ChatterboxModel; processor: Awaited<ReturnType<typeof AutoProcessor.from_pretrained>> } | undefined;

self.onmessage = async ({ data }: MessageEvent<VoiceRequest>) => {
  const send = (reply: VoiceReply) => self.postMessage(reply);
  try {
    if (!loaded) {
      send({ stage: "loading" });
      const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<{ features: ReadonlySet<string> } | null> } }).gpu;
      const adapter = await gpu?.requestAdapter().catch(() => null);
      if (!adapter?.features.has("shader-f16")) {
        send({ error: "声音克隆需要支持 WebGPU 和 FP16 的浏览器及显卡。" });
        return;
      }
      const processor = await AutoProcessor.from_pretrained(modelId, { revision });
      const model = await ChatterboxModel.from_pretrained(modelId, {
        revision,
        device: "webgpu",
        dtype: { embed_tokens: "fp32", speech_encoder: "fp32", language_model: "q4f16", conditional_decoder: "fp32" },
        progress_callback(event) {
          if (event.status === "progress" && Number.isFinite(event.progress)) {
            send({ stage: "loading", percent: Math.max(0, Math.min(100, event.progress)) });
          }
        },
      });
      if (!(model instanceof ChatterboxModel)) throw new Error("Unexpected voice model");
      loaded = { model, processor };
    }

    send({ stage: "encoding" });
    const reference = new Tensor("float32", data.audio, [1, data.audio.length]);
    try {
      const voice = await loaded.model.encode_speech(reference);
      try {
        send({ stage: "generating" });
        const inputs = await loaded.processor(data.text);
        try {
          const waveform = await loaded.model.generate({ ...inputs, ...voice, exaggeration: 0.5, max_new_tokens: 256 });
          if (!(waveform instanceof Tensor)) throw new Error("Unexpected voice output");
          try {
            const audio = Float32Array.from(waveform.data as Float32Array);
            if (!audio.length || !audio.some((sample) => Number.isFinite(sample) && Math.abs(sample) > 0.001)) {
              throw new Error("Empty waveform");
            }
            self.postMessage({ audio } satisfies VoiceReply, [audio.buffer]);
          } finally {
            waveform.dispose();
          }
        } finally {
          for (const tensor of Object.values(inputs)) if (tensor instanceof Tensor) tensor.dispose();
        }
      } finally {
        for (const tensor of Object.values(voice)) if (tensor instanceof Tensor) tensor.dispose();
      }
    } finally {
      reference.dispose();
    }
  } catch (error) {
    console.error("Voice cloning failed", error);
    send({ error: "声音克隆失败。请检查模型下载、设备内存或参考音频，再重试。" });
  }
};
