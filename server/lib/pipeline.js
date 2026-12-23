import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { generateDnaPlan } from "./generator.js";
import { renderItem, renderStill, defaultConcurrency } from "./renderer.js";
import { PREVIEWS_DIR } from "./paths.js";
import {
  buildMetadata,
  buildCollectionMetadata,
  formatItemName,
  joinUri,
  visualExtension,
  isAnimatedFormat,
  metadataFileName,
} from "./metadata.js";
import { buildRarityReport, rarityReportCsv, layerPercentValidationMessage } from "./rarity.js";
import { combinationStats } from "./dna.js";

export function createJobState() {
  return {
    status: "idle",
    paused: false,
    cancelled: false,
    total: 0,
    completed: 0,
    currentId: null,
    currentPreview: null,
    startedAt: null,
    finishedAt: null,
    itemsPerSec: 0,
    etaSec: null,
    error: null,
    warnings: [],
    outputDir: null,
    logs: [],
  };
}

function emit(job, listeners) {
  for (const send of listeners) {
    try {
      send(job);
    } catch {
      // ignore broken SSE clients
    }
  }
}

async function waitIfPaused(job) {
  while (job.paused && !job.cancelled) {
    await new Promise((r) => setTimeout(r, 120));
  }
}

async function renderOneOfOne(project, special, outputDir, itemId) {
  const settings = project.settings || {};
  const format = settings.format || "png";
  const ext = visualExtension(format);
  const mediaPath = path.join(outputDir, "media", `${itemId}.${ext}`);
  fs.mkdirSync(path.dirname(mediaPath), { recursive: true });
  const fakeProject = {
    ...project,
    layers: [
      {
        id: "one",
        name: "1 of 1",
        kind: "visual",
        visible: true,
        traits: [{ id: "art", name: special.name, path: special.path }],
      },
    ],
  };
  if (!isAnimatedFormat(format)) {
    await renderStill(fakeProject, { one: "art" }, mediaPath, { format });
    return {
      mediaName: `${itemId}.${ext}`,
      imageName: `${itemId}.${ext}`,
      animationName: null,
      audioName: null,
    };
  }
  return renderItem(fakeProject, { one: "art" }, outputDir, itemId);
}

export async function runGeneration(project, job, listeners) {
  const settings = project.settings || {};
  const outputDir = settings.outputDir;
  if (!outputDir) throw new Error("Choose an output folder before generating.");
  const rarityError = layerPercentValidationMessage(project.layers);
  if (rarityError) throw new Error(rarityError);
  fs.mkdirSync(outputDir, { recursive: true });
  fs.mkdirSync(path.join(outputDir, "media"), { recursive: true });
  fs.mkdirSync(path.join(outputDir, "metadata"), { recursive: true });

  const plan = generateDnaPlan(project);
  job.status = "running";
  job.paused = false;
  job.cancelled = false;
  job.total = plan.items.length;
  job.completed = 0;
  job.startedAt = Date.now();
  job.finishedAt = null;
  job.error = null;
  job.warnings = plan.warnings;
  job.outputDir = outputDir;
  job.logs = [];
  emit(job, listeners);

  const concurrency = Math.max(1, Math.min(8, Number(settings.concurrency) || defaultConcurrency()));
  const rendered = [];
  let index = 0;

  async function worker() {
    while (index < plan.items.length) {
      if (job.cancelled) return;
      await waitIfPaused(job);
      if (job.cancelled) return;
      const current = index;
      index += 1;
      const item = plan.items[current];
      job.currentId = item.id;
      emit(job, listeners);

      const name = formatItemName(settings.itemNamePattern, item.id, settings.collectionName);
      let media;
      if (item.kind === "oneOfOne") {
        media = await renderOneOfOne(project, item.oneOfOne, outputDir, item.id);
      } else {
        media = await renderItem(project, item.selection, outputDir, item.id);
      }

      const imageFolder = media.usedThumb ? "thumbnails" : "media";
      const imageUri = joinUri(settings.baseUri, `${imageFolder}/${media.imageName}`);
      const animationUri = media.animationName ? joinUri(settings.baseUri, `media/${media.animationName}`) : null;
      let audioUri = null;
      if (media.audioName) {
        const audioFolder = media.audioName.endsWith(".wav") || media.audioName.endsWith(".mp3") ? "audio" : "media";
        audioUri = joinUri(settings.baseUri, `${audioFolder}/${media.audioName}`);
      }

      const metadata = buildMetadata({
        standard: settings.metadataStandard || "xls24d",
        id: item.id,
        name,
        description: settings.description,
        collectionName: settings.collectionName,
        collectionFamily: settings.collectionFamily,
        symbol: settings.symbol,
        creator: settings.creator,
        policyId: settings.policyId,
        imageUri: settings.exportThumbnails && media.animationName
          ? joinUri(settings.baseUri, `thumbnails/${item.id}.png`)
          : joinUri(settings.baseUri, `media/${media.mediaName}`),
        animationUri,
        audioUri,
        attributes: item.attributes,
      });

      fs.writeFileSync(
        path.join(outputDir, "metadata", metadataFileName(settings.metadataStandard || "xls24d", item.id)),
        `${JSON.stringify(metadata, null, 2)}\n`
      );

      const previewSource = media.usedThumb
        ? path.join(outputDir, "thumbnails", `${item.id}.png`)
        : path.join(outputDir, "media", media.mediaName);
      const dockPreview = path.join(PREVIEWS_DIR, "job-current.png");
      try {
        await sharp(previewSource, { page: 0 }).resize(112, 112, { fit: "cover" }).png().toFile(dockPreview);
        job.currentPreview = `/api/previews/job-current.png?t=${Date.now()}`;
      } catch {
        job.currentPreview = `/api/output-preview?path=${encodeURIComponent(path.join(outputDir, "media", media.mediaName))}`;
      }

      rendered.push({
        id: item.id,
        name,
        dna: item.dna,
        dnaHash: item.dnaHash,
        attributes: item.attributes,
        metadata,
      });

      job.completed += 1;
      const elapsed = (Date.now() - job.startedAt) / 1000;
      job.itemsPerSec = elapsed > 0 ? job.completed / elapsed : 0;
      const remaining = job.total - job.completed;
      job.etaSec = job.itemsPerSec > 0 ? remaining / job.itemsPerSec : null;
      job.logs.push(`Rendered #${item.id}`);
      if (job.logs.length > 40) job.logs.shift();
      emit(job, listeners);
    }
  }

  try {
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    if (job.cancelled) {
      job.status = "cancelled";
      job.finishedAt = Date.now();
      emit(job, listeners);
      return { cancelled: true, outputDir };
    }

    const report = buildRarityReport(rendered, project.layers);
    fs.writeFileSync(path.join(outputDir, "metadata", "_rarity_report.json"), `${JSON.stringify(report, null, 2)}\n`);
    fs.writeFileSync(path.join(outputDir, "metadata", "_rarity_report.csv"), `${rarityReportCsv(report)}\n`);

    const collection = buildCollectionMetadata({
      standard: settings.metadataStandard || "xls24d",
      collectionName: settings.collectionName,
      description: settings.description,
      imageUri: joinUri(settings.baseUri, `media/${plan.items[0].id}.${visualExtension(settings.format)}`),
      supply: plan.items.length,
      symbol: settings.symbol,
      creator: settings.creator,
      policyId: settings.policyId,
    });
    fs.writeFileSync(path.join(outputDir, "metadata", "_collection.json"), `${JSON.stringify(collection, null, 2)}\n`);

    job.status = "done";
    job.finishedAt = Date.now();
    job.currentId = null;
    emit(job, listeners);
    return { outputDir, count: rendered.length, warnings: plan.warnings, stats: combinationStats(project.layers, project.rules) };
  } catch (err) {
    job.status = "error";
    job.error = err.message;
    job.finishedAt = Date.now();
    emit(job, listeners);
    throw err;
  }
}
