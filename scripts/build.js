import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { FFMPEG_PATH, FFPROBE_PATH } from "../server/lib/ffmpeg.js";
import sharp from "sharp";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const vendorDir = path.join(root, "public", "vendor");
fs.mkdirSync(vendorDir, { recursive: true });

const lucidePkg = path.dirname(require.resolve("lucide/package.json"));
const lucideCandidates = [
  path.join(lucidePkg, "dist", "umd", "lucide.min.js"),
  path.join(lucidePkg, "dist", "umd", "lucide.js"),
];
const lucideSrc = lucideCandidates.find((p) => fs.existsSync(p));
if (!lucideSrc) {
  throw new Error("Could not find Lucide UMD build in node_modules/lucide");
}
fs.copyFileSync(lucideSrc, path.join(vendorDir, "lucide.min.js"));

if (!fs.existsSync(FFMPEG_PATH)) throw new Error(`FFmpeg missing at ${FFMPEG_PATH}`);
if (!fs.existsSync(FFPROBE_PATH)) throw new Error(`FFprobe missing at ${FFPROBE_PATH}`);

const probe = await sharp({
  create: { width: 8, height: 8, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } },
})
  .png()
  .toBuffer();
if (!probe.length) throw new Error("Sharp failed to encode a probe image");

const required = [
  "server/index.js",
  "public/index.html",
  "public/css/studio.css",
  "public/js/app.js",
  "start.bat",
  "start.sh",
  "demo/sample-character.gif",
  "demo/sample-character.png",
];
for (const rel of required) {
  if (!fs.existsSync(path.join(root, rel))) throw new Error(`Missing ${rel}`);
}

console.log("LayerForge build OK");
console.log(`  ffmpeg:  ${FFMPEG_PATH}`);
console.log(`  ffprobe: ${FFPROBE_PATH}`);
console.log(`  lucide:  ${path.join(vendorDir, "lucide.min.js")}`);
