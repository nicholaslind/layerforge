import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createJobState, runGeneration } from "../server/lib/pipeline.js";
import { metadataFileName } from "../server/lib/metadata.js";
import {
  makeProject,
  tempDir,
  writeOverlayPng,
  writeSolidPng,
} from "./helpers.js";

async function setupAssets() {
  const dir = tempDir();
  const assets = {
    dir,
    outputDir: path.join(dir, "out"),
    bgA: path.join(dir, "bg-a.png"),
    bgB: path.join(dir, "bg-b.png"),
    overlay: path.join(dir, "orb.png"),
  };
  await writeSolidPng(assets.bgA, { r: 16, g: 32, b: 64, alpha: 1 });
  await writeSolidPng(assets.bgB, { r: 80, g: 40, b: 20, alpha: 1 });
  await writeOverlayPng(assets.overlay);
  return assets;
}

const STANDARDS = ["xls24d", "opensea", "metaplex", "hip412", "cip25", "tzip21", "arc3", "arc69", "erc1155", "sep39"];

for (const standard of STANDARDS) {
  test(`generation writes ${standard} metadata`, async () => {
    const assets = await setupAssets();
    const project = makeProject(assets, {
      format: "png",
      supply: 2,
      exportThumbnails: false,
      metadataStandard: standard,
      creator: "LayerForge Studio",
      policyId: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    });
    const job = createJobState();
    await runGeneration(project, job, []);
    assert.equal(job.status, "done");

    const fileName = metadataFileName(standard, 1);
    const metaPath = path.join(assets.outputDir, "metadata", fileName);
    assert.equal(fs.existsSync(metaPath), true, `missing ${fileName}`);
    const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));

    if (standard === "xls24d") assert.equal(meta.nftType, "art.v0");
    if (standard === "opensea" || standard === "erc1155") {
      assert.equal(typeof meta.name, "string");
      assert.equal(typeof meta.image, "string");
      assert.ok(Array.isArray(meta.attributes));
    }
    if (standard === "metaplex") assert.ok(Array.isArray(meta.properties.files));
    if (standard === "hip412") {
      assert.equal(meta.format, "HIP412@2.0.0");
      assert.equal(meta.type, "image/png");
      assert.equal(meta.creator, "LayerForge Studio");
    }
    if (standard === "cip25") {
      const policy = meta[721]["bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"];
      const asset = Object.values(policy)[0];
      assert.equal(typeof asset.name, "string");
      assert.ok(asset.image);
      assert.equal(asset.mediaType, "image/png");
    }
    if (standard === "tzip21") {
      assert.equal(meta.decimals, 0);
      assert.equal(meta.isBooleanAmount, true);
      assert.ok(meta.artifactUri);
      assert.ok(meta.displayUri);
      assert.ok(meta.thumbnailUri);
    }
    if (standard === "arc3") {
      assert.equal(meta.image_mimetype, "image/png");
      assert.equal(typeof meta.properties, "object");
    }
    if (standard === "arc69") {
      assert.equal(meta.standard, "arc69");
      assert.equal(meta.mime_type, "image/png");
    }
    if (standard === "sep39") {
      assert.equal(typeof meta.url, "string");
      assert.equal(typeof meta.image, "string");
    }
    if (standard === "erc1155") {
      assert.equal(fs.existsSync(path.join(assets.outputDir, "metadata", "1.json")), false);
    }
  });
}
