import { InferenceSession, Tensor } from "onnxruntime-web";
import { SAMPLE_RATE } from "./protocol";
import type { AudioRange } from "./speech-segments";

const modelUrl = new URL(`${import.meta.env.BASE_URL}models/silero-vad-v6.2.onnx`, self.location.origin).href;
const FRAME = 512;
const CONTEXT = 64;
const MIN_SPEECH = 0.16 * SAMPLE_RATE;
const MIN_PAUSE = 0.25 * SAMPLE_RATE;

let session: InferenceSession | undefined;

export async function detectSpeech(audio: Float32Array): Promise<AudioRange[]> {
  session ??= await InferenceSession.create(modelUrl, { executionProviders: ["wasm"] });
  const input = new Tensor("float32", new Float32Array(CONTEXT + FRAME), [1, CONTEXT + FRAME]);
  const sr = new Tensor("int64", BigInt64Array.of(BigInt(SAMPLE_RATE)), []);
  let state: Tensor = new Tensor("float32", new Float32Array(256), [2, 1, 128]);
  const speech: AudioRange[] = [];
  let start: number | undefined;
  let pause: number | undefined;

  try {
    for (let offset = 0; offset < audio.length; offset += FRAME) {
      input.data.copyWithin(0, FRAME);
      input.data.fill(0, CONTEXT);
      input.data.set(audio.subarray(offset, offset + FRAME), CONTEXT);

      const { output, stateN } = await session.run({ input, state, sr });
      state.dispose();
      state = stateN;
      const probability = Number(output.data[0]);
      output.dispose();

      if (probability >= 0.5) {
        start ??= offset;
        pause = undefined;
      } else if (start !== undefined && probability < 0.35) {
        pause ??= offset;
        if (offset + FRAME - pause >= MIN_PAUSE) {
          if (pause - start >= MIN_SPEECH) speech.push({ start, end: pause });
          start = undefined;
          pause = undefined;
        }
      }
    }

    const end = pause ?? audio.length;
    if (start !== undefined && end - start >= MIN_SPEECH) speech.push({ start, end });
    return speech;
  } finally {
    input.dispose();
    sr.dispose();
    state.dispose();
  }
}
