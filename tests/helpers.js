import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { ffmpeg } from "../server/lib/ffmpeg.js";
import { writeToneWav } from "../server/lib/wav.js";

export function tempDir(prefix = "layerforge-test-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

export async function writeSolidPng(filePath, color, size = 64) {
  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: color,
    },
  })
    .png()
    .toFile(filePath);
  return filePath;
}

export async function writeOverlayPng(filePath, size = 64) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${size / 4}" fill="#ffffff" fill-opacity="0.85"/>
  </svg>`;
  await sharp(Buffer.from(svg)).png().toFile(filePath);
  return filePath;
}

export async function writeTinyGif(filePath, size = 64) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gif-frames-"));
  for (let i = 0; i < 4; i += 1) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <rect width="${size}" height="${size}" fill="none"/>
      <circle cx="${16 + i * 8}" cy="32" r="8" fill="#7cf0c8"/>
    </svg>`;
    await sharp(Buffer.from(svg)).png().toFile(path.join(dir, `f${i + 1}.png`));
  }
  await ffmpeg([
    "-framerate",
    "8",
    "-i",
    path.join(dir, "f%d.png"),
    "-vf",
    "split[s0][s1];[s0]palettegen=reserve_transparent=1[p];[s1][p]paletteuse",
    filePath,
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
  return filePath;
}

export function writeTinyWav(filePath) {
  return writeToneWav(filePath, { durationSec: 0.4, freq: 440 });
}

export function makeProject(assets, overrides = {}) {
  return {
    name: "Test Collection",
    layers: [
      {
        id: "bg",
        name: "Background",
        kind: "visual",
        visible: true,
        allowNone: false,
        traits: [
          { id: "bg-a", name: "Night", path: assets.bgA, weight: 50 },
          { id: "bg-b", name: "Dawn", path: assets.bgB, weight: 50 },
        ],
      },
      {
        id: "fg",
        name: "Mark",
        kind: "visual",
        visible: true,
        allowNone: true,
        noneWeight: 20,
        traits: [{ id: "fg-a", name: "Orb", path: assets.overlay, weight: 80 }],
      },
    ],
    rules: [],
    oneOfOnes: [],
    settings: {
      collectionName: "Test Collection",
      itemNamePattern: "Test #{id}",
      description: "Test item",
      supply: 6,
      startIndex: 1,
      seed: "unit-seed",
      guaranteeUnique: true,
      format: "png",
      width: 64,
      height: 64,
      fps: 8,
      durationMode: "seconds",
      duration: 0.5,
      jpgQuality: 85,
      gifDither: "bayer",
      movCodec: "h264",
      metadataStandard: "xls24d",
      baseUri: "ipfs://OLD_CID",
      exportThumbnails: true,
      exportPairedAudio: true,
      concurrency: 1,
      outputDir: assets.outputDir,
      ...overrides,
    },
  };
}
