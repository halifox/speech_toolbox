import { appendFileSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const calver = /^[1-9][0-9]{3}\.(?:[1-9]|1[0-2])\.(?:0|[1-9][0-9]*)$/;
const [command, directory] = process.argv.slice(2);
const webAsset = (version) => "transcribe-web-" + version + ".zip";

if (command === "resolve") {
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
  throw new Error("Usage: node scripts/release.mjs resolve | verify DIRECTORY");
}
