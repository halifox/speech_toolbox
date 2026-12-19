import { execFile } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { setTimeout } from "node:timers/promises";
import { promisify } from "node:util";
import splitModels from "../src/lib/whisper-split-models.json" with { type: "json" };

const exec = promisify(execFile);
const chunkSize = 24 * 1024 * 1024;
const directory = "models/ff417702/onnx-community/whisper-tiny/onnx";
const bucket = "transcribe-models";
const location = process.argv.includes("--local") ? "--local" : "--remote";
const temporary = await mkdtemp(join(tmpdir(), "transcribe-models-"));

const contentTypes = {
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
};

async function filesUnder(directory) {
  const entries = await readdir(join("public", directory), { withFileTypes: true });
  const files = await Promise.all(entries.map((entry) => {
    const key = `${directory}/${entry.name}`;
    if (entry.isDirectory() && !entry.name.startsWith(".")) return filesUnder(key);
    return entry.isFile() && !entry.name.startsWith(".") ? [key] : [];
  }));
  return files.flat();
}

async function upload(key, file) {
  const contentType = contentTypes[extname(key)] ?? (
    key.endsWith("/LICENSE") ? "text/plain; charset=utf-8" : "application/octet-stream"
  );
  const args = [
    "exec", "wrangler", "r2", "object", "put", `${bucket}/${key}`, location,
    "--file", file, "--content-type", contentType,
  ];
  for (let attempt = 1; ; attempt++) {
    try {
      const { stdout } = await exec("pnpm", args);
      process.stdout.write(stdout);
      return;
    } catch (error) {
      const transient = /fetch failed|connectivity issue|timed? ?out|429|503/i.test(error.stderr ?? "");
      if (!transient || attempt === 3) throw error;
      await setTimeout(1000 * attempt);
    }
  }
}

async function* modelParts(file, size) {
  for (let offset = 0; offset < size; offset += chunkSize) {
    const part = `public/${directory}/${file}.part-${offset / chunkSize}`;
    if ((await stat(part)).size !== Math.min(chunkSize, size - offset)) {
      throw new Error(`Unexpected model part size: ${part}`);
    }
    yield* createReadStream(part);
  }
}

try {
  const files = (await Promise.all(["models", "licenses"].map(filesUnder))).flat();
  const completeModels = new Set(Object.keys(splitModels).map((file) => `${directory}/${file}`));
  const queue = files.filter((key) => !completeModels.has(key.replace(/\.part-\d+$/, "")))
    .map((key) => ({ key, file: join("public", key) }));

  if (!process.argv.includes("--skip-tiny-merged")) {
    for (const [file, size] of Object.entries(splitModels)) {
      const destination = join(temporary, file);
      await pipeline(Readable.from(modelParts(file, size)), createWriteStream(destination));
      queue.push({ key: `${directory}/${file}`, file: destination });
    }
  }

  const failures = [];
  await Promise.all(Array.from({ length: location === "--local" ? 1 : 6 }, async () => {
    while (queue.length) {
      const { key, file } = queue.shift();
      try {
        await upload(key, file);
      } catch (error) {
        process.stderr.write(error.stderr || error.message);
        failures.push(key);
      }
    }
  }));
  if (failures.length) throw new Error(`Failed to upload: ${failures.join(", ")}`);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
