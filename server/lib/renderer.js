import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import { ffmpeg, probeMedia } from "./ffmpeg.js";
import { extractFrames, inspectAsset, listFrames, loadFrameBuffer, compositeFrame } from "./media.js";
import { ANIMATED_EXTS, TMP_DIR, extOf } from "./paths.js";
import { isAnimatedFormat, visualExtension } from "./metadata.js";

const frameCache = new Map();

function cacheKey(parts) {
  return crypto.createHash("sha1").update(parts.join("|")).digest("hex");
}

export function clearFrameCache() {
  frameCache.clear();
}

async function traitDuration(trait) {
  if (!trait?.path) return 0;
  if (trait.duration) return trait.duration;
  try {
    const info = await inspectAsset(trait.path);
    trait.duration = info.duration || 0;
    trait.animated = info.kind === "animated" || ANIMATED_EXTS.has(extOf(trait.path));
    return trait.duration;
  } catch {
    return 0;
  }
}

export async function resolveDuration(project, selection) {
  const settings = project.settings || {};
  if (settings.durationMode === "seconds" && Number(settings.duration) > 0) {
    return Number(settings.duration);
  }
  let longest = 0;
  for (const layer of project.layers || []) {
    if (layer.visible === false) continue;
    const traitId = selection[layer.id];
    if (!traitId || traitId === "none") continue;
    const trait = (layer.traits || []).find((t) => t.id === traitId);
    if (!trait) continue;
    const duration = await traitDuration(trait);
    if (duration > longest) longest = duration;
  }
  if (project.globalAudio?.path) {
    try {
      const probe = await probeMedia(project.globalAudio.path);
      if (probe.duration > longest) longest = probe.duration;
    } catch {
      // ignore missing global audio probe
    }
  }
  return longest > 0 ? longest : 1;
}

async function getTraitFrames(trait, { width, height, fps, duration, workDir }) {
  const key = cacheKey([trait.path, width, height, fps, duration.toFixed(3)]);
  if (frameCache.has(key)) return frameCache.get(key);

  const ext = extOf(trait.path);
  const animated = ANIMATED_EXTS.has(ext);
  let frames;
  if (!animated) {
    const buf = await loadFrameBuffer(trait.path, width, height);
    frames = [buf];
  } else {
    const dir = path.join(workDir, `trait_${key}`);
    const files = await extractFrames(trait.path, dir, { width, height, fps, duration });
    frames = [];
    for (const file of files) {
      frames.push(await fs.promises.readFile(file));
    }
    if (!frames.length) {
      frames = [await loadFrameBuffer(trait.path, width, height)];
    }
  }
  const entry = { frames, animated };
  if (frameCache.size > 80) {
    const first = frameCache.keys().next().value;
    frameCache.delete(first);
  }
  frameCache.set(key, entry);
  return entry;
}

function collectVisualTraits(project, selection) {
  const chosen = [];
  for (const layer of project.layers || []) {
    if (layer.visible === false) continue;
    if (layer.kind === "audio") continue;
    const traitId = selection[layer.id];
    if (!traitId || traitId === "none") continue;
    const trait = (layer.traits || []).find((t) => t.id === traitId);
    if (trait?.path && fs.existsSync(trait.path)) chosen.push({ layer, trait });
  }
  return chosen;
}

function collectAudioTraits(project, selection) {
  const chosen = [];
  if (project.globalAudio?.path && fs.existsSync(project.globalAudio.path)) {
    chosen.push({
      path: project.globalAudio.path,
      volume: project.globalAudio.volume ?? 1,
      fadeIn: project.globalAudio.fadeIn ?? 0,
      fadeOut: project.globalAudio.fadeOut ?? 0,
    });
  }
  for (const layer of project.layers || []) {
    if (layer.visible === false) continue;
    if (layer.kind !== "audio") continue;
    const traitId = selection[layer.id];
    if (!traitId || traitId === "none") continue;
    const trait = (layer.traits || []).find((t) => t.id === traitId);
    if (trait?.path && fs.existsSync(trait.path)) {
      chosen.push({
        path: trait.path,
        volume: trait.volume ?? layer.volume ?? 1,
        fadeIn: trait.fadeIn ?? layer.fadeIn ?? 0,
        fadeOut: trait.fadeOut ?? layer.fadeOut ?? 0,
      });
    }
  }
  return chosen;
}

export async function renderStill(project, selection, destPath, { format } = {}) {
  const settings = project.settings || {};
  const width = Number(settings.width) || 512;
  const height = Number(settings.height) || 512;
  const visuals = collectVisualTraits(project, selection);
  const buffers = [];
  for (const { trait } of visuals) {
    const ext = extOf(trait.path);
    if (ANIMATED_EXTS.has(ext)) {
      const tmp = path.join(TMP_DIR, `still_${crypto.randomBytes(6).toString("hex")}`);
      fs.mkdirSync(tmp, { recursive: true });
      try {
        const frames = await extractFrames(trait.path, tmp, { width, height, fps: 8, duration: 0.2 });
        const first = frames[0];
        buffers.push(first ? await fs.promises.readFile(first) : await loadFrameBuffer(trait.path, width, height));
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    } else {
      buffers.push(await loadFrameBuffer(trait.path, width, height));
    }
  }
  const png = await compositeFrame(buffers, width, height);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const outFormat = format || settings.format || "png";
  if (outFormat === "jpg" || outFormat === "jpeg") {
    const quality = Math.max(1, Math.min(100, Number(settings.jpgQuality) || 90));
    await sharp(png).flatten({ background: settings.jpgBackground || "#000000" }).jpeg({ quality, mozjpeg: true }).toFile(destPath);
  } else {
    await sharp(png).png({ compressionLevel: 9 }).toFile(destPath);
  }
  return destPath;
}

async function renderFrameSequence(project, selection, workDir) {
  const settings = project.settings || {};
  const width = Number(settings.width) || 512;
  const height = Number(settings.height) || 512;
  const fps = Math.max(1, Number(settings.fps) || 12);
  const duration = await resolveDuration(project, selection);
  const frameCount = Math.max(1, Math.round(duration * fps));
  const visuals = collectVisualTraits(project, selection);
  const prepared = [];
  for (const { trait } of visuals) {
    prepared.push(await getTraitFrames(trait, { width, height, fps, duration, workDir }));
  }

  const framesDir = path.join(workDir, "comp");
  fs.mkdirSync(framesDir, { recursive: true });
  const framePaths = [];
  for (let i = 0; i < frameCount; i += 1) {
    const buffers = prepared.map((entry) => entry.frames[i % entry.frames.length]);
    const png = await compositeFrame(buffers, width, height);
    const framePath = path.join(framesDir, `frame_${String(i + 1).padStart(5, "0")}.png`);
    await fs.promises.writeFile(framePath, png);
    framePaths.push(framePath);
  }
  return { framePaths, framesDir, fps, duration, frameCount, width, height };
}

async function mixAudio(audioTraits, destPath, duration) {
  if (!audioTraits.length) return null;
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  if (audioTraits.length === 1) {
    const a = audioTraits[0];
    const filters = [`volume=${Number(a.volume) || 1}`];
    if (a.fadeIn > 0) filters.push(`afade=t=in:st=0:d=${Number(a.fadeIn)}`);
    if (a.fadeOut > 0) filters.push(`afade=t=out:st=${Math.max(0, duration - Number(a.fadeOut))}:d=${Number(a.fadeOut)}`);
    await ffmpeg([
      "-i",
      a.path,
      "-t",
      String(duration),
      "-af",
      filters.join(","),
      "-ac",
      "2",
      "-ar",
      "44100",
      destPath,
    ]);
    return destPath;
  }

  const args = [];
  const filters = [];
  audioTraits.forEach((a, i) => {
    args.push("-i", a.path);
    const parts = [`volume=${Number(a.volume) || 1}`];
    if (a.fadeIn > 0) parts.push(`afade=t=in:st=0:d=${Number(a.fadeIn)}`);
    if (a.fadeOut > 0) parts.push(`afade=t=out:st=${Math.max(0, duration - Number(a.fadeOut))}:d=${Number(a.fadeOut)}`);
    filters.push(`[${i}:a]${parts.join(",")}[a${i}]`);
  });
  const mixInputs = audioTraits.map((_, i) => `[a${i}]`).join("");
  filters.push(`${mixInputs}amix=inputs=${audioTraits.length}:duration=longest:dropout_transition=0[aout]`);
  args.push("-filter_complex", filters.join(";"), "-map", "[aout]", "-t", String(duration), "-ac", "2", "-ar", "44100", destPath);
  await ffmpeg(args);
  return destPath;
}

async function encodeGif(framesDir, destPath, fps, settings) {
  const palette = path.join(path.dirname(destPath), `${path.basename(destPath)}.palette.png`);
  const dither = settings.gifDither || "bayer";
  const statsMode = settings.gifStatsMode || "diff";
  await ffmpeg([
    "-framerate",
    String(fps),
    "-i",
    path.join(framesDir, "frame_%05d.png"),
    "-vf",
    `palettegen=stats_mode=${statsMode}:reserve_transparent=1`,
    palette,
  ]);
  const ditherFilter =
    dither === "none"
      ? "paletteuse=dither=none:alpha_threshold=128"
      : dither === "floyd"
        ? "paletteuse=dither=floyd_steinberg:alpha_threshold=128"
        : "paletteuse=dither=bayer:bayer_scale=5:alpha_threshold=128";
  await ffmpeg([
    "-framerate",
    String(fps),
    "-i",
    path.join(framesDir, "frame_%05d.png"),
    "-i",
    palette,
    "-lavfi",
    ditherFilter,
    "-loop",
    "0",
    destPath,
  ]);
  fs.rmSync(palette, { force: true });
}

async function encodeVideo(framesDir, destPath, fps, settings, audioPath) {
  const format = settings.format;
  const codec = settings.movCodec || "h264";
  const args = ["-framerate", String(fps), "-i", path.join(framesDir, "frame_%05d.png")];
  if (audioPath) args.push("-i", audioPath);

  if (format === "mov" && codec === "prores") {
    args.push("-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le");
  } else {
    args.push("-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", String(settings.videoCrf || 18), "-preset", settings.videoPreset || "veryfast");
    if (format === "mp4") args.push("-movflags", "+faststart");
  }

  if (audioPath) {
    args.push("-c:a", format === "mov" && codec === "prores" ? "pcm_s16le" : "aac", "-b:a", "192k", "-shortest");
  } else {
    args.push("-an");
  }
  args.push(destPath);
  await ffmpeg(args, { timeoutMs: 180000 });
}

export async function renderItem(project, selection, output, itemId) {
  const settings = project.settings || {};
  const format = settings.format || "png";
  const ext = visualExtension(format);
  const mediaDir = path.join(output, "media");
  const thumbsDir = path.join(output, "thumbnails");
  const audioDir = path.join(output, "audio");
  fs.mkdirSync(mediaDir, { recursive: true });

  const mediaName = `${itemId}.${ext}`;
  const mediaPath = path.join(mediaDir, mediaName);
  const workDir = path.join(TMP_DIR, `item_${itemId}_${crypto.randomBytes(4).toString("hex")}`);
  fs.mkdirSync(workDir, { recursive: true });

  const audioTraits = collectAudioTraits(project, selection);
  const wantsPairedAudio = Boolean(settings.exportPairedAudio) && audioTraits.length > 0;
  let animationUriName = null;
  let audioUriName = null;
  let imageName = mediaName;

  try {
    if (!isAnimatedFormat(format)) {
      await renderStill(project, selection, mediaPath, { format });
      if (wantsPairedAudio) {
        fs.mkdirSync(audioDir, { recursive: true });
        const duration = await resolveDuration(project, selection);
        const audioPath = path.join(audioDir, `${itemId}.wav`);
        await mixAudio(audioTraits, audioPath, Math.max(duration, 0.4));
        audioUriName = `${itemId}.wav`;
      }
    } else {
      const seq = await renderFrameSequence(project, selection, workDir);
      let mixedAudio = null;
      const muxAudio = (format === "mp4" || format === "mov") && audioTraits.length > 0;
      if (muxAudio || (format === "gif" && wantsPairedAudio)) {
        mixedAudio = path.join(workDir, "mix.wav");
        await mixAudio(audioTraits, mixedAudio, seq.duration);
      }
      if (format === "gif") {
        await encodeGif(seq.framesDir, mediaPath, seq.fps, settings);
        if (wantsPairedAudio && mixedAudio) {
          fs.mkdirSync(audioDir, { recursive: true });
          const audioPath = path.join(audioDir, `${itemId}.wav`);
          fs.copyFileSync(mixedAudio, audioPath);
          audioUriName = `${itemId}.wav`;
        }
      } else {
        await encodeVideo(seq.framesDir, mediaPath, seq.fps, settings, muxAudio ? mixedAudio : null);
        animationUriName = mediaName;
        if (muxAudio) audioUriName = mediaName;
      }

      if (settings.exportThumbnails) {
        fs.mkdirSync(thumbsDir, { recursive: true });
        const thumbPath = path.join(thumbsDir, `${itemId}.png`);
        await sharp(seq.framePaths[0]).png().toFile(thumbPath);
        imageName = `${itemId}.png`;
      } else if (isAnimatedFormat(format)) {
        imageName = mediaName;
      }
    }

    if (!isAnimatedFormat(format) && settings.exportThumbnails) {
      fs.mkdirSync(thumbsDir, { recursive: true });
      await sharp(mediaPath).png().toFile(path.join(thumbsDir, `${itemId}.png`));
    }

    return {
      mediaPath,
      mediaName,
      imageName: settings.exportThumbnails && isAnimatedFormat(format) ? `${itemId}.png` : mediaName,
      animationName: isAnimatedFormat(format) ? mediaName : null,
      audioName: audioUriName,
      usedThumb: Boolean(settings.exportThumbnails && isAnimatedFormat(format)),
    };
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

export async function renderPreview(project, selection, destBase) {
  const settings = project.settings || {};
  const format = settings.format || "png";
  const previewProject = {
    ...project,
    settings: {
      ...settings,
      width: Math.min(Number(settings.width) || 512, 512),
      height: Math.min(Number(settings.height) || 512, 512),
      exportThumbnails: false,
      exportPairedAudio: true,
    },
  };
  const audioTraits = collectAudioTraits(project, selection);
  const animatedVisual = collectVisualTraits(project, selection).some(({ trait }) => ANIMATED_EXTS.has(extOf(trait.path)));
  const workDir = path.join(TMP_DIR, `preview_${crypto.randomBytes(4).toString("hex")}`);
  fs.mkdirSync(workDir, { recursive: true });
  try {
    if (!animatedVisual && !isAnimatedFormat(format)) {
      const pngPath = `${destBase}.png`;
      await renderStill(previewProject, selection, pngPath, { format: "png" });
      let audioPath = null;
      if (audioTraits.length) {
        audioPath = `${destBase}.wav`;
        await mixAudio(audioTraits, audioPath, Math.max(await resolveDuration(project, selection), 0.4));
      }
      return { imagePath: pngPath, audioPath, animated: false };
    }

    const seq = await renderFrameSequence(previewProject, selection, workDir);
    const gifPath = `${destBase}.gif`;
    await encodeGif(seq.framesDir, gifPath, seq.fps, previewProject.settings);
    let audioPath = null;
    if (audioTraits.length) {
      audioPath = `${destBase}.wav`;
      await mixAudio(audioTraits, audioPath, seq.duration);
    }
    return { imagePath: gifPath, audioPath, animated: true, framePath: seq.framePaths[0] };
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

export function defaultConcurrency() {
  const cores = os.cpus()?.length || 2;
  return Math.max(1, Math.min(4, cores - 1 || 1));
}
