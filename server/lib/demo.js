import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import { ffmpeg } from "./ffmpeg.js";
import { DEMO_DIR, ASSETS_DIR, THUMBS_DIR } from "./paths.js";
import { writeToneWav } from "./wav.js";
import { writeThumbnail } from "./media.js";

function uid() {
  return crypto.randomBytes(8).toString("hex");
}

async function writePng(filePath, svg) {
  await sharp(Buffer.from(svg)).png().toFile(filePath);
}

function bgSvg(colorA, colorB) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${colorA}"/>
        <stop offset="100%" stop-color="${colorB}"/>
      </linearGradient>
    </defs>
    <rect width="512" height="512" fill="url(#g)"/>
  </svg>`;
}

function bodySvg(fill, accent) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    <ellipse cx="256" cy="300" rx="118" ry="132" fill="${fill}"/>
    <ellipse cx="256" cy="188" rx="92" ry="86" fill="${fill}"/>
    <polygon points="168,150 196,78 228,150" fill="${accent}"/>
    <polygon points="284,150 316,78 344,150" fill="${accent}"/>
    <ellipse cx="256" cy="318" rx="54" ry="62" fill="${accent}" opacity="0.35"/>
  </svg>`;
}

function eyesSvg(style) {
  if (style === "happy") {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
      <path d="M196 188 Q214 168 232 188" stroke="#1b1f2a" stroke-width="10" fill="none" stroke-linecap="round"/>
      <path d="M280 188 Q298 168 316 188" stroke="#1b1f2a" stroke-width="10" fill="none" stroke-linecap="round"/>
    </svg>`;
  }
  if (style === "glow") {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
      <circle cx="214" cy="188" r="16" fill="#7cf0c8"/>
      <circle cx="298" cy="188" r="16" fill="#7cf0c8"/>
      <circle cx="218" cy="184" r="5" fill="#0b0d12"/>
      <circle cx="302" cy="184" r="5" fill="#0b0d12"/>
    </svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    <circle cx="214" cy="188" r="14" fill="#1b1f2a"/>
    <circle cx="298" cy="188" r="14" fill="#1b1f2a"/>
    <circle cx="219" cy="183" r="4" fill="#ffffff"/>
    <circle cx="303" cy="183" r="4" fill="#ffffff"/>
  </svg>`;
}

function accessorySvg(kind) {
  if (kind === "scarf") {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
      <path d="M168 250 Q256 292 344 250 L332 278 Q256 318 180 278 Z" fill="#f0b45a"/>
      <rect x="300" y="270" width="28" height="78" rx="8" fill="#e09a3e"/>
    </svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    <circle cx="256" cy="118" r="18" fill="#ff6b7a"/>
    <rect x="248" y="78" width="16" height="36" rx="6" fill="#ffd36b"/>
  </svg>`;
}

async function makeSparkleGif(dest) {
  const framesDir = path.join(DEMO_DIR, "sparkle_frames");
  fs.mkdirSync(framesDir, { recursive: true });
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    const x = 256 + Math.cos(angle) * 150;
    const y = 150 + Math.sin(angle) * 70;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
      <g fill="#ffffff" opacity="0.9">
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/>
        <circle cx="${(x + 40).toFixed(1)}" cy="${(y + 28).toFixed(1)}" r="4"/>
        <circle cx="${(400 - i * 8).toFixed(1)}" cy="${(90 + i * 10).toFixed(1)}" r="3"/>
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
  const marker = path.join(DEMO_DIR, "ready.json");
  const files = {
    bgNight: path.join(DEMO_DIR, "night.png"),
    bgDawn: path.join(DEMO_DIR, "dawn.png"),
    bgMint: path.join(DEMO_DIR, "mint.png"),
    bodyInk: path.join(DEMO_DIR, "ink_owl.png"),
    bodyGold: path.join(DEMO_DIR, "gold_owl.png"),
    eyesClassic: path.join(DEMO_DIR, "classic_eyes.png"),
    eyesHappy: path.join(DEMO_DIR, "happy_eyes.png"),
    eyesGlow: path.join(DEMO_DIR, "glow_eyes.png"),
    scarf: path.join(DEMO_DIR, "scarf.png"),
    spark: path.join(DEMO_DIR, "spark.png"),
    gif: path.join(DEMO_DIR, "orbit_sparkles.gif"),
    wav: path.join(DEMO_DIR, "soft_chime.wav"),
    one: path.join(DEMO_DIR, "founder_owl.png"),
  };

  if (!fs.existsSync(marker)) {
    await writePng(files.bgNight, bgSvg("#10182b", "#1d3b4f"));
    await writePng(files.bgDawn, bgSvg("#3b2148", "#e08a4f"));
    await writePng(files.bgMint, bgSvg("#0f2f2c", "#3ecfad"));
    await writePng(files.bodyInk, bodySvg("#2a3144", "#7cf0c8"));
    await writePng(files.bodyGold, bodySvg("#8a5a22", "#f0b45a"));
    await writePng(files.eyesClassic, eyesSvg("classic"));
    await writePng(files.eyesHappy, eyesSvg("happy"));
    await writePng(files.eyesGlow, eyesSvg("glow"));
    await writePng(files.scarf, accessorySvg("scarf"));
    await writePng(files.spark, accessorySvg("spark"));
    await writePng(
      files.one,
      `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
        <rect width="512" height="512" fill="#120c1c"/>
        <circle cx="256" cy="256" r="150" fill="#f0b45a"/>
        <text x="256" y="250" text-anchor="middle" font-size="42" font-family="Segoe UI, sans-serif" fill="#1b1f2a">1 of 1</text>
        <text x="256" y="292" text-anchor="middle" font-size="22" font-family="Segoe UI, sans-serif" fill="#1b1f2a">Founder Owl</text>
      </svg>`
    );
    await makeSparkleGif(files.gif);
    writeToneWav(files.wav, { durationSec: 0.8, freq: 659.25 });
    fs.writeFileSync(marker, JSON.stringify({ createdAt: new Date().toISOString() }, null, 2));
  }

  const bgNight = await storeAsset(files.bgNight, "night.png");
  const bgDawn = await storeAsset(files.bgDawn, "dawn.png");
  const bgMint = await storeAsset(files.bgMint, "mint.png");
  const bodyInk = await storeAsset(files.bodyInk, "ink_owl.png");
  const bodyGold = await storeAsset(files.bodyGold, "gold_owl.png");
  const eyesClassic = await storeAsset(files.eyesClassic, "classic_eyes.png");
  const eyesHappy = await storeAsset(files.eyesHappy, "happy_eyes.png");
  const eyesGlow = await storeAsset(files.eyesGlow, "glow_eyes.png");
  const scarf = await storeAsset(files.scarf, "scarf.png");
  const spark = await storeAsset(files.spark, "spark.png");
  const gif = await storeAsset(files.gif, "orbit_sparkles.gif");
  const wav = await storeAsset(files.wav, "soft_chime.wav");
  const one = await storeAsset(files.one, "founder_owl.png");

  bgNight.weight = 40;
  bgDawn.weight = 35;
  bgMint.weight = 25;
  bodyInk.weight = 70;
  bodyGold.weight = 30;
  eyesClassic.weight = 50;
  eyesHappy.weight = 30;
  eyesGlow.weight = 20;
  scarf.weight = 45;
  spark.weight = 25;
  gif.weight = 60;
  wav.weight = 80;

  const layers = [
    { id: "layer_bg", name: "Background", kind: "visual", visible: true, allowNone: false, noneWeight: 0, traits: [bgNight, bgDawn, bgMint] },
    { id: "layer_body", name: "Body", kind: "visual", visible: true, allowNone: false, noneWeight: 0, traits: [bodyInk, bodyGold] },
    { id: "layer_eyes", name: "Eyes", kind: "visual", visible: true, allowNone: false, noneWeight: 0, traits: [eyesClassic, eyesHappy, eyesGlow] },
    { id: "layer_acc", name: "Accessory", kind: "visual", visible: true, allowNone: true, noneWeight: 30, traits: [scarf, spark] },
    { id: "layer_fx", name: "Sparkles", kind: "visual", visible: true, allowNone: true, noneWeight: 40, traits: [gif] },
    { id: "layer_sfx", name: "Soundtrack", kind: "audio", visible: true, allowNone: true, noneWeight: 20, volume: 0.9, fadeIn: 0.05, fadeOut: 0.1, traits: [wav] },
  ];

  return {
    name: "LayerForge Demo Owls",
    layers,
    rules: [
      { id: "rule_glow_gold", type: "require", traitA: eyesGlow.id, traitB: bodyGold.id },
      { id: "rule_spark_scarf", type: "exclude", traitA: spark.id, traitB: scarf.id },
    ],
    oneOfOnes: [
      {
        id: "one_founder",
        name: "Founder Owl",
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
    collectionName: "LayerForge Demo Owls",
    itemNamePattern: "Demo Owl #{id}",
    description: "A tiny built-in LayerForge collection for testing multi-format generative exports.",
    collectionFamily: "LayerForge Demo",
    symbol: "LFOWL",
    supply: 8,
    startIndex: 1,
    seed: "demo-owls",
    guaranteeUnique: true,
    format: "gif",
    width: 512,
    height: 512,
    fps: 8,
    durationMode: "seconds",
    duration: 1,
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
