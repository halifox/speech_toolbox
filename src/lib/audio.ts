import { MAX_BYTES, MAX_SECONDS, SAMPLE_RATE, type Status } from "./protocol";

export function validateFile(file: File) {
  if (!/\.(mp3|mp4)$/i.test(file.name)) return "请选择 MP3 或 MP4 文件。";
  if (!file.size) return "文件为空，请选择包含音频的文件。";
  if (file.size > MAX_BYTES) return "文件超过 100 MB，请裁剪或压缩后重试。";
}

// Read ISO BMFF box headers only. Unknown or malformed layouts defer to the decoder.
function mp4HasAudio(bytes: ArrayBuffer): boolean | undefined {
  const view = new DataView(bytes);

  function* boxes(start: number, end: number) {
    while (start + 8 <= end) {
      let size = view.getUint32(start);
      const type = view.getUint32(start + 4);
      const header = size === 1 ? 16 : 8;
      if (start + header > end) throw new Error();
      if (size === 1) size = Number(view.getBigUint64(start + 8));
      if (size === 0) size = end - start;
      if (size < header || size > end - start) throw new Error();
      yield { type, start: start + header, end: start + size };
      start += size;
    }
    if (start !== end) throw new Error();
  }

  try {
    for (const movie of boxes(0, view.byteLength)) {
      if (movie.type !== 0x6d6f6f76) continue; // moov
      let foundHandler = false;
      for (const track of boxes(movie.start, movie.end)) {
        if (track.type !== 0x7472616b) continue; // trak
        for (const media of boxes(track.start, track.end)) {
          if (media.type !== 0x6d646961) continue; // mdia
          for (const handler of boxes(media.start, media.end)) {
            if (handler.type !== 0x68646c72 || handler.end - handler.start < 12) continue; // hdlr
            foundHandler = true;
            if (view.getUint32(handler.start + 8) === 0x736f756e) return true; // soun
          }
        }
      }
      return foundHandler ? false : undefined;
    }
  } catch {
    return undefined;
  }
}

export async function decodeAudio(file: File, signal: AbortSignal, update: (status: Status) => void) {
  update({ stage: "reading" });
  const bytes = await file.arrayBuffer();
  signal.throwIfAborted();
  const isVideo = /\.mp4$/i.test(file.name);
  if (isVideo && mp4HasAudio(bytes) === false) {
    throw new Error("这个 MP4 没有音轨，请选择带声音的视频。");
  }
  update({ stage: "decoding" });
  const context = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  let decoded: AudioBuffer;
  try {
    decoded = await context.decodeAudioData(bytes);
  } catch {
    throw new Error(isVideo
      ? "无法解码 MP4 音轨。文件可能已损坏，或浏览器不支持该编码。可尝试 AAC 音轨的 MP4。"
      : "无法解码 MP3。文件可能已损坏或编码不受浏览器支持，请尝试其他文件。");
  }
  signal.throwIfAborted();
  if (decoded.duration > MAX_SECONDS) throw new Error("音频超过 20 分钟，请分段后重试。");
  if (!decoded.length || !decoded.numberOfChannels) throw new Error("文件没有可用的音频。");

  const mono = new Float32Array(decoded.length);
  for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
    const input = decoded.getChannelData(channel);
    for (let i = 0; i < input.length; i++) mono[i] += input[i] / decoded.numberOfChannels;
    // Yield between channels so a queued cancel can stop preparation.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    signal.throwIfAborted();
  }
  return mono;
}
