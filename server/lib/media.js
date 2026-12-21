import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { ffmpeg, probeMedia } from "./ffmpeg.js";
import { ANIMATED_EXTS, STATIC_IMAGE_EXTS, extOf } from "./paths.js";

sharp.cache(false);
sharp.concurrency(1);

export async function inspectAsset(filePath) {
  const ext = extOf(filePath);
  if (STATIC_IMAGE_EXTS.has(ext) || ext === "gif") {
    const meta = await sharp(filePath, { animated: ext === "gif", pages: ext === "gif" ? -1 : 1 }).metadata();
    const pages = meta.pages || 1;
    const delay = Array.isArray(meta.delay) ? meta.delay : [];
    const durationMs = delay.reduce((s, n) => s + n, 0) || (pages > 1 ? pages * 100 : 0);
    return {
      kind: pages > 1 || ext === "gif" ? "animated" : "static",
      width: meta.width || 0,
      height: meta.pageHeight || meta.height || 0,
      pages,
      duration: durationMs / 1000,
      hasAlpha: Boolean(meta.hasAlpha),
      ext,
    };
  }
  if (ANIMATED_EXTS.has(ext) || ext === "mp3" || ext === "wav") {
    const probe = await probeMedia(filePath);
    return {
      kind: probe.hasVideo ? "animated" : "audio",
      width: probe.width,
      height: probe.height,
      pages: probe.nbFrames || 0,
      duration: probe.duration,
      hasAlpha: probe.hasAlpha,
      fps: probe.fps,
      hasAudio: probe.hasAudio,
      ext,
    };
  }
  throw new Error(`Unsupported asset type: .${ext}`);
}

export async function writeThumbnail(srcPath, destPath, size = 128) {
  const ext = extOf(srcPath);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  if (STATIC_IMAGE_EXTS.has(ext) || ext === "gif") {
    await sharp(srcPath, { page: 0 })
      .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toFile(destPath);
    return destPath;
  }
  if (ext === "mp3" || ext === "wav") {
    await sharp({
      create: {
        width: size,
        height: size,
        channels: 4,
        background: { r: 18, g: 22, b: 32, alpha: 1 },
      },
    })
      .png()
      .toFile(destPath);
    return destPath;
  }
  const tmp = `${destPath}.src.png`;
  await ffmpeg(["-i", srcPath, "-frames:v", "1", "-vf", `scale=${size}:${size}:force_original_aspect_ratio=decrease`, tmp]);
  await sharp(tmp)
    .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(destPath);
  fs.rmSync(tmp, { force: true });
  return destPath;
}

export async function extractFrames(srcPath, outDir, { width, height, fps, duration }) {
  fs.mkdirSync(outDir, { recursive: true });
  const ext = extOf(srcPath);
  const framePattern = path.join(outDir, "frame_%05d.png");
  const vf = [
    `fps=${fps}`,
    `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
    `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`,
    "format=rgba",
  ].join(",");

  if (STATIC_IMAGE_EXTS.has(ext)) {
    const dest = path.join(outDir, "frame_00001.png");
    await sharp(srcPath)
      .resize(width, height, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toFile(dest);
    return [dest];
  }

  const args = ["-i", srcPath];
  if (duration && duration > 0) args.push("-t", String(duration));
  args.push("-vf", vf, framePattern);
  await ffmpeg(args, { timeoutMs: 180000 });
  return listFrames(outDir);
}

export function listFrames(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".png"))
    .sort()
    .map((name) => path.join(dir, name));
}

export async function loadFrameBuffer(filePath, width, height) {
  return sharp(filePath)
    .resize(width, height, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .png()
    .toBuffer();
}

export async function compositeFrame(layers, width, height) {
  const base = sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  });
  const composites = [];
  for (const layer of layers) {
    if (!layer) continue;
    composites.push({ input: layer, blend: "over" });
  }
  if (!composites.length) {
    return base.png().toBuffer();
  }
  return base.composite(composites).png().toBuffer();
}
