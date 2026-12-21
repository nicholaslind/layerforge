import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { probeMedia } from "../server/lib/ffmpeg.js";
import { renderItem } from "../server/lib/renderer.js";
import { runGeneration } from "../server/lib/pipeline.js";
import { createJobState } from "../server/lib/pipeline.js";
import {
  makeProject,
  tempDir,
  writeOverlayPng,
  writeSolidPng,
  writeTinyGif,
  writeTinyWav,
} from "./helpers.js";

async function setupAssets() {
  const dir = tempDir();
  const assets = {
    dir,
    outputDir: path.join(dir, "out"),
    bgA: path.join(dir, "bg-a.png"),
    bgB: path.join(dir, "bg-b.png"),
    overlay: path.join(dir, "orb.png"),
    gif: path.join(dir, "spark.gif"),
    wav: path.join(dir, "tone.wav"),
  };
  await writeSolidPng(assets.bgA, { r: 16, g: 32, b: 64, alpha: 1 });
  await writeSolidPng(assets.bgB, { r: 80, g: 40, b: 20, alpha: 1 });
  await writeOverlayPng(assets.overlay);
  await writeTinyGif(assets.gif);
  writeTinyWav(assets.wav);
  return assets;
}

function selection() {
  return { bg: "bg-a", fg: "fg-a" };
}

test("renders a PNG still", async () => {
  const assets = await setupAssets();
  const project = makeProject(assets, { format: "png", exportThumbnails: false });
  const result = await renderItem(project, selection(), assets.outputDir, 1);
  assert.equal(fs.existsSync(result.mediaPath), true);
  const probe = await probeMedia(result.mediaPath);
  assert.equal(probe.width, 64);
  assert.equal(probe.height, 64);
});

test("renders a JPG still", async () => {
  const assets = await setupAssets();
  const project = makeProject(assets, { format: "jpg", exportThumbnails: false });
  const result = await renderItem(project, selection(), assets.outputDir, 1);
  assert.equal(result.mediaName, "1.jpg");
  assert.equal(fs.existsSync(result.mediaPath), true);
});

test("renders an animated GIF with palette encoding", async () => {
  const assets = await setupAssets();
  const project = makeProject(assets, { format: "gif", exportThumbnails: true });
  project.layers.push({
    id: "fx",
    name: "FX",
    kind: "visual",
    visible: true,
    traits: [{ id: "gif-a", name: "Spark", path: assets.gif, weight: 1 }],
  });
  const result = await renderItem(project, { ...selection(), fx: "gif-a" }, assets.outputDir, 1);
  assert.equal(fs.existsSync(result.mediaPath), true);
  assert.equal(fs.existsSync(path.join(assets.outputDir, "thumbnails", "1.png")), true);
  const probe = await probeMedia(result.mediaPath);
  assert.ok(probe.hasVideo);
});

test("renders MP4 with muxed WAV audio", async () => {
  const assets = await setupAssets();
  const project = makeProject(assets, { format: "mp4", exportThumbnails: true });
  project.layers.push({
    id: "sfx",
    name: "Soundtrack",
    kind: "audio",
    visible: true,
    traits: [{ id: "wav-a", name: "Tone", path: assets.wav, weight: 1, volume: 1 }],
  });
  const result = await renderItem(project, { ...selection(), sfx: "wav-a" }, assets.outputDir, 1);
  assert.equal(fs.existsSync(result.mediaPath), true);
  const probe = await probeMedia(result.mediaPath);
  assert.equal(probe.hasVideo, true);
  assert.equal(probe.hasAudio, true);
});

test("renders a MOV file", async () => {
  const assets = await setupAssets();
  const project = makeProject(assets, { format: "mov", movCodec: "h264", exportThumbnails: false });
  const result = await renderItem(project, selection(), assets.outputDir, 1);
  assert.equal(fs.existsSync(result.mediaPath), true);
  const probe = await probeMedia(result.mediaPath);
  assert.equal(probe.hasVideo, true);
});

test("end-to-end generation writes media, metadata, and rarity reports", async () => {
  const assets = await setupAssets();
  const project = makeProject(assets, { format: "png", supply: 4, exportThumbnails: false });
  const job = createJobState();
  await runGeneration(project, job, []);
  assert.equal(job.status, "done");
  assert.equal(fs.existsSync(path.join(assets.outputDir, "media", "1.png")), true);
  assert.equal(fs.existsSync(path.join(assets.outputDir, "metadata", "1.json")), true);
  assert.equal(fs.existsSync(path.join(assets.outputDir, "metadata", "_collection.json")), true);
  assert.equal(fs.existsSync(path.join(assets.outputDir, "metadata", "_rarity_report.json")), true);
  assert.equal(fs.existsSync(path.join(assets.outputDir, "metadata", "_rarity_report.csv")), true);
  const meta = JSON.parse(fs.readFileSync(path.join(assets.outputDir, "metadata", "1.json"), "utf8"));
  assert.equal(meta.nftType, "art.v0");
});
