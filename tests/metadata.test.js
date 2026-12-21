import test from "node:test";
import assert from "node:assert/strict";
import { buildMetadata, XLS24D_SCHEMA } from "../server/lib/metadata.js";

const base = {
  id: 1,
  name: "Owl #1",
  description: "A test owl",
  collectionName: "Demo Owls",
  collectionFamily: "LayerForge",
  symbol: "OWL",
  imageUri: "ipfs://CID/media/1.png",
  animationUri: "ipfs://CID/media/1.gif",
  audioUri: "ipfs://CID/audio/1.wav",
  attributes: [{ trait_type: "Background", value: "Night" }],
};

test("XLS-24d metadata includes required art.v0 fields", () => {
  const meta = buildMetadata({ ...base, standard: "xls24d" });
  assert.equal(meta.schema, XLS24D_SCHEMA);
  assert.equal(meta.nftType, "art.v0");
  assert.equal(meta.name, "Owl #1");
  assert.equal(meta.description, "A test owl");
  assert.equal(meta.image, "ipfs://CID/media/1.png");
  assert.equal(meta.animation, "ipfs://CID/media/1.gif");
  assert.equal(meta.audio, "ipfs://CID/audio/1.wav");
  assert.equal(meta.collection.name, "Demo Owls");
  assert.deepEqual(meta.attributes, [{ trait_type: "Background", value: "Night" }]);
});

test("OpenSea metadata uses animation_url and attributes", () => {
  const meta = buildMetadata({ ...base, standard: "opensea" });
  assert.equal(meta.name, "Owl #1");
  assert.equal(meta.image, "ipfs://CID/media/1.png");
  assert.equal(meta.animation_url, "ipfs://CID/media/1.gif");
  assert.equal(meta.attributes[0].trait_type, "Background");
  assert.equal(meta.schema, undefined);
});

test("Metaplex metadata includes properties.files", () => {
  const meta = buildMetadata({ ...base, standard: "metaplex" });
  assert.equal(meta.symbol, "OWL");
  assert.equal(meta.animation_url, "ipfs://CID/media/1.gif");
  assert.ok(Array.isArray(meta.properties.files));
  assert.equal(meta.properties.files[0].uri, "ipfs://CID/media/1.png");
  assert.equal(meta.properties.category, "video");
});
