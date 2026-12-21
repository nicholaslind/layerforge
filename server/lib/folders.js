import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { homePresets } from "./paths.js";

export function listRoots() {
  if (process.platform === "win32") {
    const roots = [];
    for (let i = 65; i <= 90; i += 1) {
      const drive = `${String.fromCharCode(i)}:\\`;
      try {
        fs.accessSync(drive);
        roots.push({ name: drive, path: drive, type: "drive" });
      } catch {
        // drive not present
      }
    }
    return roots;
  }
  return [{ name: "/", path: "/", type: "drive" }];
}

export function nearestExistingDir(targetPath) {
  let current = path.resolve(targetPath || homePresets().home);
  while (current && !fs.existsSync(current)) {
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  if (!fs.existsSync(current) || !fs.statSync(current).isDirectory()) {
    return homePresets().home;
  }
  return current;
}

export function listDirectory(targetPath) {
  const resolved = nearestExistingDir(targetPath);
  const stat = fs.statSync(resolved);
  if (!stat.isDirectory()) throw new Error("Path is not a folder");
  const entries = fs.readdirSync(resolved, { withFileTypes: true });
  const folders = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith(".")) continue;
    folders.push({
      name: entry.name,
      path: path.join(resolved, entry.name),
      type: "folder",
    });
  }
  folders.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  const parent = path.dirname(resolved);
  return {
    path: resolved,
    parent: parent !== resolved ? parent : null,
    folders,
    presets: homePresets(),
    roots: listRoots(),
    platform: process.platform,
    sep: path.sep,
  };
}

export function ensureDirectory(targetPath) {
  const resolved = path.resolve(targetPath);
  fs.mkdirSync(resolved, { recursive: true });
  return resolved;
}

export function openFolder(targetPath) {
  const resolved = path.resolve(targetPath);
  if (!fs.existsSync(resolved)) throw new Error("Folder does not exist");
  const platform = process.platform;
  if (platform === "win32") {
    spawn("explorer", [resolved], { detached: true, stdio: "ignore" }).unref();
  } else if (platform === "darwin") {
    spawn("open", [resolved], { detached: true, stdio: "ignore" }).unref();
  } else {
    spawn("xdg-open", [resolved], { detached: true, stdio: "ignore" }).unref();
  }
  return resolved;
}

export function defaultOutputDir() {
  const presets = homePresets();
  const base = fs.existsSync(presets.documents) ? presets.documents : presets.home;
  return path.join(base, "LayerForge Output");
}

export function machineInfo() {
  return {
    platform: process.platform,
    homedir: os.homedir(),
    cpus: os.cpus()?.length || 1,
    totalMemGb: Math.round((os.totalmem() / 1024 / 1024 / 1024) * 10) / 10,
    presets: homePresets(),
    defaultOutput: defaultOutputDir(),
  };
}
