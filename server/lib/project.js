import fs from "node:fs";
import path from "node:path";
import { PROJECTS_DIR } from "./paths.js";

export function defaultProject() {
  return {
    version: 1,
    name: "Untitled Collection",
    layers: [],
    rules: [],
    oneOfOnes: [],
    globalAudio: null,
    settings: {
      collectionName: "Untitled Collection",
      itemNamePattern: "#{id}",
      description: "",
      collectionFamily: "",
      symbol: "",
      supply: 10,
      startIndex: 1,
      seed: "layerforge",
      guaranteeUnique: true,
      format: "gif",
      width: 1000,
      height: 1000,
      fps: 12,
      durationMode: "auto",
      duration: 2,
      jpgQuality: 90,
      gifDither: "bayer",
      movCodec: "h264",
      metadataStandard: "xls24d",
      creator: "",
      policyId: "00000000000000000000000000000000000000000000000000000000",
      baseUri: "ipfs://REPLACE_WITH_MEDIA_CID",
      exportThumbnails: false,
      exportPairedAudio: true,
      concurrency: 2,
      outputDir: "",
    },
  };
}

export function saveProjectFile(project, destPath) {
  const payload = {
    ...project,
    savedAt: new Date().toISOString(),
    app: "LayerForge",
  };
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, `${JSON.stringify(payload, null, 2)}\n`);
  const studioCopy = path.join(PROJECTS_DIR, "project.layerforge.json");
  fs.writeFileSync(studioCopy, `${JSON.stringify(payload, null, 2)}\n`);
  return destPath;
}

export function loadProjectFile(srcPath) {
  const raw = fs.readFileSync(srcPath, "utf8");
  const json = JSON.parse(raw);
  if (!json || typeof json !== "object") throw new Error("Invalid LayerForge project file");
  return { ...defaultProject(), ...json, settings: { ...defaultProject().settings, ...(json.settings || {}) } };
}
