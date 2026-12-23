import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import { ffmpeg } from "./ffmpeg.js";
import { DEMO_DIR, ASSETS_DIR, THUMBS_DIR, ROOT } from "./paths.js";
import { writeToneWav } from "./wav.js";
import { writeThumbnail } from "./media.js";

const DEMO_VERSION = 2;
const BUNDLED_DEMO_DIR = path.join(ROOT, "demo");

function uid() {
  return crypto.randomBytes(8).toString("hex");
}

async function writePng(filePath, svg) {
  await sharp(Buffer.from(svg)).png().toFile(filePath);
}

function overlaySvg(kind) {
  if (kind === "halo") {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000">
      <circle cx="500" cy="430" r="318" fill="none" stroke="#7cf0c8" stroke-width="10" opacity="0.55"/>
    </svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000">
    <g fill="#ffd36b" opacity="0.95">
      <polygon points="168,168 178,196 208,196 184,214 194,242 168,224 142,242 152,214 128,196 158,196"/>
    </g>
  </svg>`;
}

async function makeSparkleGif(dest) {
  const framesDir = path.join(DEMO_DIR, "sparkle_frames");
  fs.mkdirSync(framesDir, { recursive: true });
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    const x = 500 + Math.cos(angle) * 280;
    const y = 280 + Math.sin(angle) * 120;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000">
      <g fill="#ffffff" opacity="0.9">
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10"/>
        <circle cx="${(x + 56).toFixed(1)}" cy="${(y + 40).toFixed(1)}" r="6"/>
        <circle cx="${(780 - i * 12).toFixed(1)}" cy="${(140 + i * 16).toFixed(1)}" r="5"/>
      </g>
    </svg>`;
    await writePng(path.join(framesDir, `frame_${String(i + 1).padStart(2, "0")}.png`), svg);
  }
  await ffmpeg([
    "-framerate",
    "8",
    "-i",
    path.join(framesDir, "frame_%02d.png"),
    "-vf",
    "split[s0][s1];[s0]palettegen=reserve_transparent=1[p];[s1][p]paletteuse=alpha_threshold=128",
    "-loop",
    "0",
    dest,
  ]);
}

function copyBundled(name, dest) {
  const src = path.join(BUNDLED_DEMO_DIR, name);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing bundled demo asset: ${name}`);
  }
  fs.copyFileSync(src, dest);
}

function readMarker() {
  const marker = path.join(DEMO_DIR, "ready.json");
  if (!fs.existsSync(marker)) return null;
  try {
    return JSON.parse(fs.readFileSync(marker, "utf8"));
  } catch {
    return null;
  }
}

async function storeAsset(srcPath, originalName) {
  const id = uid();
  const ext = path.extname(originalName).toLowerCase();
  const dest = path.join(ASSETS_DIR, `${id}${ext}`);
  fs.copyFileSync(srcPath, dest);
  const thumb = path.join(THUMBS_DIR, `${id}.png`);
  await writeThumbnail(dest, thumb, 128);
  return {
    id,
    name: originalName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    filename: originalName,
    path: dest,
    thumb: `/api/thumbs/${id}.png`,
    url: `/api/assets/${id}${ext}`,
    weight: 0,
    enabled: true,
    volume: 1,
    fadeIn: 0.05,
    fadeOut: 0.08,
  };
}

export async function ensureDemoPack() {
  fs.mkdirSync(DEMO_DIR, { recursive: true });
  const markerPath = path.join(DEMO_DIR, "ready.json");
  const files = {
    characterGif: path.join(DEMO_DIR, "sample_character.gif"),
    characterPng: path.join(DEMO_DIR, "sample_character.png"),
    halo: path.join(DEMO_DIR, "halo.png"),
    spark: path.join(DEMO_DIR, "spark.png"),
    gif: path.join(DEMO_DIR, "orbit_sparkles.gif"),
    wav: path.join(DEMO_DIR, "soft_chime.wav"),
    one: path.join(DEMO_DIR, "sample_special.png"),
  };

  const marker = readMarker();
  if (!marker || marker.version !== DEMO_VERSION) {
    copyBundled("sample-character.gif", files.characterGif);
    copyBundled("sample-character.png", files.characterPng);
    fs.copyFileSync(files.characterPng, files.one);
    await writePng(files.halo, overlaySvg("halo"));
    await writePng(files.spark, overlaySvg("spark"));
    await makeSparkleGif(files.gif);
    writeToneWav(files.wav, { durationSec: 0.8, freq: 659.25 });
    fs.writeFileSync(
      markerPath,
      JSON.stringify({ version: DEMO_VERSION, createdAt: new Date().toISOString() }, null, 2)
    );
  }

  const characterGif = await storeAsset(files.characterGif, "sample_character.gif");
  const halo = await storeAsset(files.halo, "halo.png");
  const spark = await storeAsset(files.spark, "spark.png");
  const gif = await storeAsset(files.gif, "orbit_sparkles.gif");
  const wav = await storeAsset(files.wav, "soft_chime.wav");
  const one = await storeAsset(files.one, "sample_special.png");

  characterGif.weight = 100;
  halo.weight = 45;
  spark.weight = 25;
  gif.weight = 60;
  wav.weight = 80;

  const layers = [
    {
      id: "layer_character",
      name: "Character",
      kind: "visual",
      visible: true,
      allowNone: false,
      noneWeight: 0,
      traits: [characterGif],
    },
    {
      id: "layer_overlay",
      name: "Overlay",
      kind: "visual",
      visible: true,
      allowNone: true,
      noneWeight: 30,
      traits: [halo, spark],
    },
    {
      id: "layer_fx",
      name: "Sparkles",
      kind: "visual",
      visible: true,
      allowNone: true,
      noneWeight: 40,
      traits: [gif],
    },
    {
      id: "layer_sfx",
      name: "Soundtrack",
      kind: "audio",
      visible: true,
      allowNone: true,
      noneWeight: 20,
      volume: 0.9,
      fadeIn: 0.05,
      fadeOut: 0.1,
      traits: [wav],
    },
  ];

  return {
    name: "LayerForge Demo",
    layers,
    rules: [
      { id: "rule_halo_sparkles", type: "require", traitA: halo.id, traitB: gif.id },
      { id: "rule_spark_halo", type: "exclude", traitA: spark.id, traitB: halo.id },
    ],
    oneOfOnes: [
      {
        id: "one_sample",
        name: "Sample Special",
        path: one.path,
        url: one.url,
        thumb: one.thumb,
        pinnedId: null,
      },
    ],
    settings: defaultDemoSettings(),
  };
}

export function defaultDemoSettings() {
  return {
    collectionName: "LayerForge Demo",
    itemNamePattern: "Demo #{id}",
    description: "A tiny built-in LayerForge collection for testing multi-format generative exports.",
    collectionFamily: "LayerForge Demo",
    symbol: "LFDEMO",
    supply: 8,
    startIndex: 1,
    seed: "demo-sample",
    guaranteeUnique: true,
    format: "gif",
    width: 1000,
    height: 1000,
    fps: 12,
    durationMode: "seconds",
    duration: 2,
    jpgQuality: 90,
    gifDither: "bayer",
    movCodec: "h264",
    metadataStandard: "xls24d",
    baseUri: "ipfs://REPLACE_WITH_MEDIA_CID",
    exportThumbnails: true,
    exportPairedAudio: true,
    concurrency: 2,
  };
}
