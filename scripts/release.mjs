import { appendFileSync, readFileSync, readdirSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const calver = /^[1-9][0-9]{3}\.(?:[1-9]|1[0-2])\.(?:0|[1-9][0-9]*)$/;
const [command, directory] = process.argv.slice(2);
const webAsset = (version) => "transcribe-web-" + version + ".zip";

if (command === "next-tag") {
  const now = new Date();
  const month = `${now.getUTCFullYear()}.${now.getUTCMonth() + 1}`;
  const refs = execFileSync("git", ["for-each-ref", "--sort=-version:refname", "--format=%(refname:strip=2)", "refs/tags"], { encoding: "utf8" });
  const tags = refs.trim().split("\n").filter((tag) => tag.startsWith("v") && calver.test(tag.slice(1)));
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const existing = tags.find((tag) =>
    execFileSync("git", ["rev-parse", `refs/tags/${tag}^{commit}`], { encoding: "utf8" }).trim() === commit,
  );
  const latest = tags.find((tag) => tag.startsWith(`v${month}.`));
  const patch = latest ? BigInt(latest.split(".")[2]) + 1n : 0n;
  console.log(existing ?? `v${month}.${patch}`);
} else if (command === "resolve") {
  const tag = process.env.RELEASE_TAG ?? "";
  const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const version = tag ? tag.slice(1) : packageJson.version;

  if (typeof version !== "string" || version !== version.trim() || !calver.test(version) || (tag && !tag.startsWith("v"))) {
    throw new Error(tag ? `Invalid release tag ${JSON.stringify(tag)}. Expected vYYYY.M.PATCH.` : `Invalid package.json version ${JSON.stringify(version)}. Expected YYYY.M.PATCH.`);
  }

  const output = `tag=${tag}\nversion=${version}\nasset=${webAsset(version)}\n`;
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, output);
  else process.stdout.write(output);
} else if (command === "verify" && directory) {
  const version = process.env.RELEASE_VERSION;
  if (!version || version !== version.trim() || !calver.test(version)) {
    throw new Error("Expected a CalVer RELEASE_VERSION");
  }

  const expected = webAsset(version);
  const files = readdirSync(directory, { withFileTypes: true });
  if (files.length !== 1 || files[0].name !== expected || !files[0].isFile() || !statSync(join(directory, expected)).size) {
    throw new Error(`Expected exactly one nonempty attachment named ${expected}, found: ${files.map((file) => file.name).join(", ") || "(none)"}`);
  }
} else {
  throw new Error("Usage: node scripts/release.mjs next-tag | resolve | verify DIRECTORY");
}
