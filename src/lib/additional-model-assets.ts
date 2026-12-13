import manifest from "./additional-models.json";

const chunkSize = 24 * 1024 * 1024;
const root = new URL(`${import.meta.env.BASE_URL}models/`, self.location.origin);

export function modelAsset(directory: string, name: string) {
  return new URL(`${directory}/${name}`, root);
}

export const smallModelPath = modelAsset(manifest.whisperSmall.directory, "").pathname;
export const smallModelRevision = manifest.whisperSmall.revision;

export function installAdditionalModelLoader() {
  const originalFetch = self.fetch.bind(self);
  const sizes = new Map(Object.values(manifest).flatMap((model) =>
    model.files.filter((file) => file.size > chunkSize).map((file) =>
      [modelAsset(model.directory, file.name).href, file.size] as const)));
  self.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, self.location.href);
    const size = sizes.get(url.href);
    if (!size) return originalFetch(input, init);

    let offset = 0;
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        const response = await originalFetch(`${url.href}.part-${offset / chunkSize}`, init);
        if (!response.ok) throw new Error(`Model chunk request failed (${response.status}): ${url}`);
        const data = new Uint8Array(await response.arrayBuffer());
        if (data.length !== Math.min(chunkSize, size - offset)) throw new Error(`Model chunk is incomplete: ${url}`);
        offset += data.length;
        controller.enqueue(data);
        if (offset === size) controller.close();
      },
    });
    return new Response(stream, {
      headers: { "Content-Type": "application/octet-stream", "Content-Length": String(size) },
    });
  };
}
