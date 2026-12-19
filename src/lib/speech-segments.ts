import { SAMPLE_RATE } from "./protocol";

export type AudioRange = { start: number; end: number };

const WINDOW = 25 * SAMPLE_RATE;
const OVERLAP = 3 * SAMPLE_RATE;
const MAX_MERGE_GAP = SAMPLE_RATE;
const PADDING = 0.15 * SAMPLE_RATE;

export function planSegments(speech: AudioRange[], audioLength: number) {
  const segments: AudioRange[] = [];
  let pending: AudioRange | undefined;

  for (const [index, range] of speech.entries()) {
    const before = speech[index - 1];
    const after = speech[index + 1];
    // Share short pauses between the two ranges without duplicating audio.
    const start = Math.max(range.start - PADDING, before ? Math.floor((before.end + range.start) / 2) : 0);
    const end = Math.min(range.end + PADDING, after ? Math.floor((range.end + after.start) / 2) : audioLength);

    if (pending && (end - pending.start > WINDOW || start - pending.end > MAX_MERGE_GAP)) {
      segments.push(pending);
      pending = undefined;
    }

    let windowStart = pending?.start ?? start;
    while (end - windowStart > WINDOW) {
      segments.push({ start: windowStart, end: windowStart + WINDOW });
      windowStart += WINDOW - OVERLAP;
    }
    pending = { start: windowStart, end };
  }

  if (pending) segments.push(pending);
  return segments;
}
