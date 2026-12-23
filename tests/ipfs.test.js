import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { updateMetadataBaseUri } from "../server/lib/ipfs.js";
import { tempDir } from "./helpers.js";

test("IPFS base-URI updater rewrites image, animation, and nested file URIs", () => {
  const dir = tempDir();
  const metadataDir = path.join(dir, "metadata");
  fs.mkdirSync(metadataDir);
  fs.writeFileSync(
    path.join(metadataDir, "1.json"),
    JSON.stringify(
      {
        schema: "ipfs://QmNpi8rcXEkohca8iXu7zysKKSJYqCvBJn3xJwga8jXqWU",
        image: "ipfs://OLD_CID/media/1.png",
        animation: "ipfs://OLD_CID/media/1.gif",
        audio: "ipfs://OLD_CID/audio/1.wav",
        animation_url: "ipfs://OLD_CID/media/1.mp4",
        artifactUri: "ipfs://OLD_CID/media/1.gif",
        displayUri: "ipfs://OLD_CID/media/1.png",
        thumbnailUri: "ipfs://OLD_CID/thumbnails/1.png",
        media_url: "ipfs://OLD_CID/media/1.gif",
        url: "ipfs://OLD_CID/media/1.png",
        src: ["ipfs://OLD_CID/media/", "1.png"],
        properties: { files: [{ uri: "ipfs://OLD_CID/media/1.png", type: "image/png" }] },
      },
      null,
      2
    )
  );
  fs.writeFileSync(
    path.join(metadataDir, "_collection.json"),
    JSON.stringify({ name: "Demo", image: "ipfs://OLD_CID/media/1.png" }, null, 2)
  );

  const result = updateMetadataBaseUri(metadataDir, "ipfs://OLD_CID", "ipfs://NEW_CID");
  assert.equal(result.updated, 2);

  const item = JSON.parse(fs.readFileSync(path.join(metadataDir, "1.json"), "utf8"));
  assert.equal(item.image, "ipfs://NEW_CID/media/1.png");
  assert.equal(item.animation, "ipfs://NEW_CID/media/1.gif");
  assert.equal(item.audio, "ipfs://NEW_CID/audio/1.wav");
  assert.equal(item.animation_url, "ipfs://NEW_CID/media/1.mp4");
  assert.equal(item.artifactUri, "ipfs://NEW_CID/media/1.gif");
  assert.equal(item.displayUri, "ipfs://NEW_CID/media/1.png");
  assert.equal(item.thumbnailUri, "ipfs://NEW_CID/thumbnails/1.png");
  assert.equal(item.media_url, "ipfs://NEW_CID/media/1.gif");
  assert.equal(item.url, "ipfs://NEW_CID/media/1.png");
  assert.equal(Array.isArray(item.src) ? item.src.join("") : item.src, "ipfs://NEW_CID/media/1.png");
  assert.equal(item.properties.files[0].uri, "ipfs://NEW_CID/media/1.png");
  assert.equal(item.schema, "ipfs://QmNpi8rcXEkohca8iXu7zysKKSJYqCvBJn3xJwga8jXqWU");

  const collection = JSON.parse(fs.readFileSync(path.join(metadataDir, "_collection.json"), "utf8"));
  assert.equal(collection.image, "ipfs://NEW_CID/media/1.png");
});
