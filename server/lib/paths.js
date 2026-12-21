import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const ROOT = path.resolve(__dirname, "../..");
export const PUBLIC_DIR = path.join(ROOT, "public");
export const DATA_DIR = path.join(ROOT, "data");
export const ASSETS_DIR = path.join(DATA_DIR, "assets");
export const THUMBS_DIR = path.join(DATA_DIR, "thumbs");
export const PREVIEWS_DIR = path.join(DATA_DIR, "previews");
export const PROJECTS_DIR = path.join(DATA_DIR, "projects");
export const DEMO_DIR = path.join(DATA_DIR, "demo");
export const TMP_DIR = path.join(DATA_DIR, "tmp");

export function ensureDataDirs() {
  for (const dir of [DATA_DIR, ASSETS_DIR, THUMBS_DIR, PREVIEWS_DIR, PROJECTS_DIR, DEMO_DIR, TMP_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function homePresets() {
  const home = os.homedir();
  const desktopCandidates = [
    path.join(home, "Desktop"),
    path.join(home, "OneDrive", "Desktop"),
    path.join(home, "OneDrive", "Escritorio"),
  ];
  const documentsCandidates = [
    path.join(home, "Documents"),
    path.join(home, "OneDrive", "Documents"),
    path.join(home, "OneDrive", "Documentos"),
  ];
  const desktop = desktopCandidates.find((p) => fs.existsSync(p)) || desktopCandidates[0];
  const documents = documentsCandidates.find((p) => fs.existsSync(p)) || documentsCandidates[0];
  return {
    home,
    desktop,
    documents,
    downloads: path.join(home, "Downloads"),
    cwd: process.cwd(),
  };
}

export function isSafeResolved(target) {
  const resolved = path.resolve(target);
  return resolved.length > 0;
}

export function sanitizeFilename(name) {
  return String(name || "file")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180) || "file";
}

export function cleanTraitName(filename) {
  const base = path.parse(filename).name;
  return base
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase()) || "Untitled";
}

export function extOf(filename) {
  return path.extname(filename || "").toLowerCase().replace(".", "");
}

export const VISUAL_EXTS = new Set(["png", "jpg", "jpeg", "webp", "gif", "mov", "mp4", "webm"]);
export const AUDIO_EXTS = new Set(["mp3", "wav"]);
export const ANIMATED_EXTS = new Set(["gif", "mov", "mp4", "webm"]);
export const STATIC_IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp"]);
