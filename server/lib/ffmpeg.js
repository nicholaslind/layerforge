import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import fs from "node:fs";

const require = createRequire(import.meta.url);

function resolveFfmpeg() {
  const bundled = require("ffmpeg-static");
  if (bundled && fs.existsSync(bundled)) return bundled;
  throw new Error("Bundled FFmpeg was not found. Run npm install so ffmpeg-static can download its binary.");
}

function resolveFfprobe() {
  const bundled = require("ffprobe-static");
  const probePath = bundled?.path || bundled;
  if (probePath && fs.existsSync(probePath)) return probePath;
  throw new Error("Bundled FFprobe was not found. Run npm install so ffprobe-static can download its binary.");
}

export const FFMPEG_PATH = resolveFfmpeg();
export const FFPROBE_PATH = resolveFfprobe();

export function runProcess(bin, args, { timeoutMs = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`${bin} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    child.stdout.on("data", (d) => {
      stdout += d.toString();
    });
    child.stderr.on("data", (d) => {
      stderr += d.toString();
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr, code });
      else reject(new Error(`${bin} exited ${code}: ${stderr.slice(-2000)}`));
    });
  });
}

export function ffmpeg(args, opts) {
  return runProcess(FFMPEG_PATH, ["-hide_banner", "-y", ...args], opts);
}

export function ffprobe(args, opts) {
  return runProcess(FFPROBE_PATH, args, opts);
}

export async function probeMedia(filePath) {
  const { stdout } = await ffprobe([
    "-v",
    "error",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    filePath,
  ]);
  const info = JSON.parse(stdout || "{}");
  const video = (info.streams || []).find((s) => s.codec_type === "video");
  const audio = (info.streams || []).find((s) => s.codec_type === "audio");
  const duration = Number(info.format?.duration || video?.duration || audio?.duration || 0);
  let fps = 0;
  if (video?.avg_frame_rate && video.avg_frame_rate !== "0/0") {
    const [n, d] = video.avg_frame_rate.split("/").map(Number);
    if (d) fps = n / d;
  } else if (video?.r_frame_rate && video.r_frame_rate !== "0/0") {
    const [n, d] = video.r_frame_rate.split("/").map(Number);
    if (d) fps = n / d;
  }
  const pixFmt = video?.pix_fmt || "";
  const hasAlpha = /a|yuva|rgba|argb|bgra|gbrap|ya/.test(pixFmt) || video?.codec_name === "qtrle" || video?.codec_name === "prores";
  return {
    duration: Number.isFinite(duration) ? duration : 0,
    fps: Number.isFinite(fps) ? fps : 0,
    width: video?.width || 0,
    height: video?.height || 0,
    hasVideo: Boolean(video),
    hasAudio: Boolean(audio),
    codec: video?.codec_name || audio?.codec_name || "",
    pixFmt,
    hasAlpha,
    nbFrames: Number(video?.nb_frames || 0),
  };
}
