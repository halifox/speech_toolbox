import { createDiarizer, initSpeakerDiarizationModule, type Diarizer } from "@sherpaw/speaker-diarization/core";
import { modelAsset } from "./additional-model-assets";
import manifest from "./additional-models.json";
import { SAMPLE_RATE } from "./protocol";

type SpeakerRange = { start: number; end: number; speaker: number };
const windowSize = 25 * SAMPLE_RATE;
const overlap = 3 * SAMPLE_RATE;

let diarizer: Diarizer | undefined;

async function readModel(directory: string, name: string, size: number) {
  const response = await fetch(modelAsset(directory, name));
  if (!response.ok) throw new Error(`Speaker model request failed (${response.status}): ${name}`);
  const data = new Uint8Array(await response.arrayBuffer());
  if (data.length !== size) throw new Error(`Speaker model is incomplete: ${name}`);
  return data;
}

async function loadDiarizer() {
  const [module, segmentation, embedding] = await Promise.all([
    initSpeakerDiarizationModule(),
    readModel(manifest.segmentation.directory, manifest.segmentation.files[0].name, manifest.segmentation.files[0].size),
    readModel(manifest.embedding.directory, manifest.embedding.files[0].name, manifest.embedding.files[0].size),
  ]);
  module.FS_createDataFile("/", "speaker-segmentation.onnx", segmentation, true, false, true);
  module.FS_createDataFile("/", "speaker-embedding.onnx", embedding, true, false, true);
  return createDiarizer(module, {
    model: { segmentation: "/speaker-segmentation.onnx", embedding: "/speaker-embedding.onnx" },
    clustering: { distanceThreshold: 0.5 },
  });
}

export async function detectSpeakerSegments(audio: Float32Array) {
  diarizer ??= await loadDiarizer();
  const ranges: SpeakerRange[] = [];

  for (const turn of diarizer.diarize(audio, SAMPLE_RATE).sort((a, b) => a.start - b.start || b.end - a.end)) {
    let start = Math.max(0, Math.round(turn.start * SAMPLE_RATE));
    const end = Math.min(audio.length, Math.round(turn.end * SAMPLE_RATE));
    const previous = ranges.at(-1);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    if (previous && previous.speaker === turn.speaker && start - previous.end <= SAMPLE_RATE / 2) {
      previous.end = Math.max(previous.end, end);
      continue;
    }
    if (previous && start < previous.end) {
      // Whisper receives a single mono mix. Avoid transcribing the overlap twice.
      if (end <= previous.end) continue;
      start = previous.end;
    }
    ranges.push({ start, end, speaker: turn.speaker });
  }

  return ranges.flatMap(({ start, end, speaker }) => {
    const segments: SpeakerRange[] = [];
    while (end - start > windowSize) {
      segments.push({ start, end: start + windowSize, speaker });
      start += windowSize - overlap;
    }
    segments.push({ start, end, speaker });
    return segments;
  });
}
