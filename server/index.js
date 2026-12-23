#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import express from "express";
import multer from "multer";
import open from "open";
import { createRequire } from "node:module";
import { ensureDataDirs, PUBLIC_DIR, ASSETS_DIR, THUMBS_DIR, PREVIEWS_DIR, ROOT, cleanTraitName, extOf, VISUAL_EXTS, AUDIO_EXTS, sanitizeFilename } from "./lib/paths.js";
import { writeThumbnail, inspectAsset } from "./lib/media.js";
import { defaultProject, saveProjectFile, loadProjectFile } from "./lib/project.js";
import { ensureDemoPack } from "./lib/demo.js";
import { listDirectory, ensureDirectory, openFolder, machineInfo, defaultOutputDir } from "./lib/folders.js";
import { previewRoll } from "./lib/generator.js";
import { renderPreview } from "./lib/renderer.js";
import { liveRarityScore, layerPercentValidationMessage } from "./lib/rarity.js";
import { attributesFromSelection, buildMetadata, formatItemName, joinUri, visualExtension, isAnimatedFormat, isSilentFormat } from "./lib/metadata.js";
import { combinationStats, shortDna, dnaString, hashDna } from "./lib/dna.js";
import { updateMetadataBaseUri } from "./lib/ipfs.js";
import { createJobState, runGeneration } from "./lib/pipeline.js";
import { FFMPEG_PATH, FFPROBE_PATH } from "./lib/ffmpeg.js";

ensureDataDirs();
ensureLucideVendor();

function ensureLucideVendor() {
  const dest = path.join(PUBLIC_DIR, "vendor", "lucide.min.js");
  if (fs.existsSync(dest)) return;
  const require = createRequire(import.meta.url);
  const lucidePkg = path.dirname(require.resolve("lucide/package.json"));
  const candidates = [
    path.join(lucidePkg, "dist", "umd", "lucide.min.js"),
    path.join(lucidePkg, "dist", "umd", "lucide.js"),
  ];
  const src = candidates.find((p) => fs.existsSync(p));
  if (!src) throw new Error("Lucide icons are missing. Run npm install.");
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

const PORT = Number(process.env.LAYERFORGE_PORT || 3847);
const HOST = process.env.LAYERFORGE_HOST || "127.0.0.1";
const app = express();
app.use(express.json({ limit: "25mb" }));
app.use(express.static(PUBLIC_DIR));
app.use("/api/assets", express.static(ASSETS_DIR));
app.use("/api/thumbs", express.static(THUMBS_DIR));
app.use("/api/previews", express.static(PREVIEWS_DIR));

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, ASSETS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${crypto.randomBytes(8).toString("hex")}${ext}`);
    },
  }),
  limits: { fileSize: 250 * 1024 * 1024 },
});

let currentProject = defaultProject();
if (!currentProject.settings.outputDir) currentProject.settings.outputDir = defaultOutputDir();
try {
  fs.mkdirSync(currentProject.settings.outputDir, { recursive: true });
} catch {
  // The user can still pick another folder from the UI.
}

const job = createJobState();
const sseClients = new Set();

function sendJob(res) {
  res.write(`data: ${JSON.stringify(job)}\n\n`);
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    app: "LayerForge",
    ffmpeg: FFMPEG_PATH,
    ffprobe: FFPROBE_PATH,
    machine: machineInfo(),
  });
});

app.get("/api/project", (_req, res) => {
  res.json(currentProject);
});

app.put("/api/project", (req, res) => {
  currentProject = { ...defaultProject(), ...req.body, settings: { ...defaultProject().settings, ...(req.body.settings || {}) } };
  res.json(currentProject);
});

app.post("/api/demo", async (_req, res) => {
  try {
    const pack = await ensureDemoPack();
    currentProject = {
      ...defaultProject(),
      name: pack.name,
      layers: pack.layers,
      rules: pack.rules,
      oneOfOnes: pack.oneOfOnes,
      settings: { ...defaultProject().settings, ...pack.settings, outputDir: currentProject.settings.outputDir || defaultOutputDir() },
    };
    res.json(currentProject);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/upload", upload.array("files", 200), async (req, res) => {
  try {
    const kind = req.body.kind === "audio" ? "audio" : "visual";
    const allowed = kind === "audio" ? AUDIO_EXTS : VISUAL_EXTS;
    const assets = [];
    for (const file of req.files || []) {
      const ext = extOf(file.originalname);
      if (!allowed.has(ext)) {
        fs.rmSync(file.path, { force: true });
        continue;
      }
      const id = path.parse(file.filename).name;
      const thumbPath = path.join(THUMBS_DIR, `${id}.png`);
      await writeThumbnail(file.path, thumbPath, 128);
      let info = {};
      try {
        info = await inspectAsset(file.path);
      } catch {
        info = {};
      }
      assets.push({
        id,
        name: cleanTraitName(file.originalname),
        filename: sanitizeFilename(file.originalname),
        path: file.path,
        url: `/api/assets/${file.filename}`,
        thumb: `/api/thumbs/${id}.png`,
        weight: 0,
        enabled: true,
        volume: 1,
        fadeIn: 0,
        fadeOut: 0,
        duration: info.duration || 0,
        animated: info.kind === "animated",
        kind,
      });
    }
    res.json({ assets });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/preview", async (req, res) => {
  try {
    const project = req.body.project || currentProject;
    const selection = req.body.selection || previewRoll(project).selection;
    const dna = dnaString(selection, project.layers || []);
    const dnaHash = hashDna(dna);
    const id = crypto.randomBytes(6).toString("hex");
    const destBase = path.join(PREVIEWS_DIR, id);
    const rendered = await renderPreview(project, selection, destBase);
    const imageFile = path.basename(rendered.imagePath);
    const audioFile = rendered.audioPath ? path.basename(rendered.audioPath) : null;
    const rarity = liveRarityScore(selection, project.layers);
    const attributes = attributesFromSelection(selection, project.layers);
    const settings = project.settings || {};
    const previewId = settings.startIndex ?? 1;
    const format = settings.format || "png";
    const mediaName = `${previewId}.${visualExtension(format)}`;
    const imageUri = settings.exportThumbnails && isAnimatedFormat(format)
      ? joinUri(settings.baseUri, `thumbnails/${previewId}.png`)
      : joinUri(settings.baseUri, `media/${mediaName}`);
    const animationUri = isAnimatedFormat(format) ? joinUri(settings.baseUri, `media/${mediaName}`) : null;
    const hasAudio = Boolean(audioFile);
    let audioUri = null;
    if (hasAudio) {
      audioUri = isSilentFormat(format) && settings.exportPairedAudio
        ? joinUri(settings.baseUri, `audio/${previewId}.wav`)
        : joinUri(settings.baseUri, `media/${mediaName}`);
    }
    const metadata = buildMetadata({
      standard: settings.metadataStandard || "xls24d",
      id: previewId,
      name: formatItemName(settings.itemNamePattern, previewId, settings.collectionName),
      description: settings.description,
      collectionName: settings.collectionName,
      collectionFamily: settings.collectionFamily,
      symbol: settings.symbol,
      creator: settings.creator,
      policyId: settings.policyId,
      imageUri,
      animationUri,
      audioUri,
      attributes,
    });
    res.json({
      selection,
      imageUrl: `/api/previews/${imageFile}`,
      audioUrl: audioFile ? `/api/previews/${audioFile}` : null,
      animated: rendered.animated,
      rarity,
      attributes,
      metadata,
      dna,
      dnaHash,
      shortDna: shortDna(dnaHash),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/roll", (req, res) => {
  try {
    const project = req.body.project || currentProject;
    res.json(previewRoll(project, req.body.seed || `${Date.now()}`));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/stats", (req, res) => {
  res.json(combinationStats(currentProject.layers, currentProject.rules));
});

app.post("/api/stats", (req, res) => {
  const project = req.body.project || currentProject;
  res.json(combinationStats(project.layers, project.rules));
});

app.get("/api/fs/machine", (_req, res) => {
  res.json(machineInfo());
});

app.get("/api/fs/list", (req, res) => {
  try {
    res.json(listDirectory(req.query.path));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/fs/mkdir", (req, res) => {
  try {
    res.json({ path: ensureDirectory(req.body.path) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/fs/open", (req, res) => {
  try {
    res.json({ path: openFolder(req.body.path) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/project/save", (req, res) => {
  try {
    const dest = req.body.path || path.join(currentProject.settings.outputDir || defaultOutputDir(), "project.layerforge.json");
    currentProject = { ...currentProject, ...(req.body.project || {}) };
    saveProjectFile(currentProject, dest);
    res.json({ path: dest });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/project/load", (req, res) => {
  try {
    currentProject = loadProjectFile(req.body.path);
    res.json(currentProject);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/ipfs/update", (req, res) => {
  try {
    const metadataDir = req.body.metadataDir || path.join(req.body.outputDir || currentProject.settings.outputDir, "metadata");
    const result = updateMetadataBaseUri(metadataDir, req.body.oldBase, req.body.newBase);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/generate/events", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();
  const send = (state) => sendJobPayload(res, state);
  sseClients.add(send);
  sendJobPayload(res, job);
  req.on("close", () => sseClients.delete(send));
});

function sendJobPayload(res, state) {
  res.write(`data: ${JSON.stringify(state)}\n\n`);
}

app.get("/api/generate/status", (_req, res) => {
  res.json(job);
});

app.post("/api/generate/start", async (req, res) => {
  if (job.status === "running") {
    res.status(409).json({ error: "A generation job is already running." });
    return;
  }
  currentProject = { ...currentProject, ...(req.body.project || {}) };
  const rarityError = layerPercentValidationMessage(currentProject.layers);
  if (rarityError) {
    res.status(400).json({ error: rarityError });
    return;
  }
  res.json({ started: true });
  runGeneration(currentProject, job, sseClients).catch((err) => {
    job.status = "error";
    job.error = err.message;
    for (const send of sseClients) send(job);
  });
});

app.post("/api/generate/pause", (_req, res) => {
  if (job.status === "running") job.paused = true;
  res.json(job);
});

app.post("/api/generate/resume", (_req, res) => {
  job.paused = false;
  res.json(job);
});

app.post("/api/generate/cancel", (_req, res) => {
  job.cancelled = true;
  job.paused = false;
  res.json(job);
});

app.get("/api/output-preview", (req, res) => {
  const target = req.query.path;
  if (!target || !fs.existsSync(target)) {
    res.status(404).end();
    return;
  }
  res.sendFile(path.resolve(target));
});

app.use((err, _req, res, _next) => {
  res.status(500).json({ error: err.message || "Server error" });
});

const server = app.listen(PORT, HOST, async () => {
  const url = `http://${HOST}:${PORT}`;
  console.log(`LayerForge studio running at ${url}`);
  if (process.env.LAYERFORGE_NO_OPEN !== "1") {
    try {
      await open(url);
    } catch {
      console.log("Open this URL in your browser:", url);
    }
  }
});

server.on("error", (err) => {
  console.error(err);
  process.exit(1);
});
