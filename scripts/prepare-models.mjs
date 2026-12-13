import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, mkdtemp, open, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import manifest from "../src/lib/additional-models.json" with { type: "json" };

const exec = promisify(execFile);
const chunkSize = 24 * 1024 * 1024;
const root = fileURLToPath(new URL("../public/models/", import.meta.url));
const source = process.env.TRANSCRIBE_MODELS_HOST ?? "https://huggingface.co";

async function matchesSize(path, size) {
  return (await stat(path).catch(() => undefined))?.size === size;
}

async function prepareFile(model, file) {
  const destination = join(root, model.directory, file.name);
  const split = file.size > chunkSize;
  const parts = split ? Math.ceil(file.size / chunkSize) : 1;
  const outputs = Array.from({ length: parts }, (_, i) => split ? `${destination}.part-${i}` : destination);
  const sizes = outputs.map((_, i) => Math.min(chunkSize, file.size - i * chunkSize));
  const ready = await Promise.all(outputs.map((path, i) => matchesSize(path, sizes[i])));
  if (ready.every(Boolean)) return;

  await mkdir(dirname(destination), { recursive: true });
  const scratch = await mkdtemp(join(dirname(destination), ".download-"));
  try {
    const download = join(scratch, "source");
    const url = new URL(`/${model.repo}/resolve/${model.revision}/${file.name}`, source);
    await exec("curl", ["--fail", "--silent", "--show-error", "--location", "--retry", "3",
      "--retry-all-errors", "--connect-timeout", "15", "--output", download, url.href]);
    if (!(await matchesSize(download, file.size))) throw new Error(`Unexpected model size: ${url}`);
    if (file.sha256) {
      const hash = createHash("sha256");
      for await (const chunk of createReadStream(download)) hash.update(chunk);
      if (hash.digest("hex") !== file.sha256) throw new Error(`Unexpected model checksum: ${url}`);
    }
    if (split) {
      const input = await open(download);
      try {
        for (const [i, path] of outputs.entries()) {
          const buffer = Buffer.alloc(sizes[i]);
          const { bytesRead } = await input.read(buffer, 0, buffer.length, i * chunkSize);
          if (bytesRead !== buffer.length) throw new Error(`Incomplete model chunk: ${path}`);
          const part = join(scratch, String(i));
          await writeFile(part, buffer);
          await rename(part, path);
        }
      } finally {
        await input.close();
      }
    } else {
      await rename(download, destination);
    }
    console.log(`Prepared ${model.directory}/${file.name}`);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

const tasks = Object.values(manifest).flatMap((model) => model.files.map((file) => ({ model, file })));
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let task; (task = tasks.shift());) await prepareFile(task.model, task.file);
}));
