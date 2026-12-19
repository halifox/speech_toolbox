type ModelObject = {
  body?: ReadableStream<Uint8Array>;
  size: number;
  httpEtag: string;
  writeHttpMetadata(headers: Headers): void;
};

type Env = {
  ASSETS: { fetch(request: Request): Promise<Response> };
  MODELS: {
    get(key: string): Promise<ModelObject | null>;
    head(key: string): Promise<ModelObject | null>;
  };
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const key = new URL(request.url).pathname.slice(1);
    if (!key.startsWith("models/") && !key.startsWith("licenses/")) return env.ASSETS.fetch(request);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    const object = request.method === "HEAD" ? await env.MODELS.head(key) : await env.MODELS.get(key);
    if (!object) return new Response(null, { status: 404 });

    const headers = new Headers({
      "Content-Length": String(object.size),
      "Cache-Control": key.startsWith("models/ff417702/")
        ? "public, max-age=31536000, immutable"
        : "public, max-age=3600",
      ETag: object.httpEtag,
    });
    object.writeHttpMetadata(headers);
    return new Response(object.body ?? null, { headers });
  },
};
