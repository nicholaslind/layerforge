import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMetadata,
  DEFAULT_POLICY_ID,
  HIP412_FORMAT,
  metadataFileName,
  XLS24D_SCHEMA,
} from "../server/lib/metadata.js";

const base = {
  id: 1,
  name: "Owl #1",
  description: "A test owl",
  collectionName: "Demo Owls",
  collectionFamily: "LayerForge",
  symbol: "OWL",
  creator: "LayerForge Studio",
  policyId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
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

test("Hedera HIP-412 metadata uses HIP412@2.0.0 fields", () => {
  const meta = buildMetadata({ ...base, standard: "hip412" });
  assert.equal(meta.name, "Owl #1");
  assert.equal(meta.creator, "LayerForge Studio");
  assert.equal(meta.description, "A test owl");
  assert.equal(meta.image, "ipfs://CID/media/1.png");
  assert.equal(meta.type, "image/png");
  assert.equal(meta.format, HIP412_FORMAT);
  assert.equal(meta.properties.collection, "Demo Owls");
  assert.deepEqual(meta.attributes, [{ trait_type: "Background", value: "Night" }]);
  assert.equal(meta.files[0].uri, "ipfs://CID/media/1.png");
  assert.equal(meta.files[0].type, "image/png");
  assert.equal(meta.files[0].is_default_file, true);
  assert.equal(meta.files[1].type, "image/gif");
});

test("Cardano CIP-25 metadata nests 721, policy ID, and asset name", () => {
  const meta = buildMetadata({ ...base, standard: "cip25" });
  const asset = meta[721][base.policyId]["Owl #1"];
  assert.equal(meta[721].version, 1);
  assert.equal(asset.name, "Owl #1");
  assert.equal(asset.image, "ipfs://CID/media/1.png");
  assert.equal(asset.mediaType, "image/png");
  assert.equal(asset.description, "A test owl");
  assert.equal(asset.files[0].mediaType, "image/png");
  assert.equal(asset.files[0].src, "ipfs://CID/media/1.png");
  assert.deepEqual(asset.attributes, [{ trait_type: "Background", value: "Night" }]);
});

test("Cardano CIP-25 falls back to the placeholder policy ID", () => {
  const meta = buildMetadata({ ...base, standard: "cip25", policyId: "" });
  assert.ok(meta[721][DEFAULT_POLICY_ID]);
});

test("Cardano CIP-25 splits URIs longer than 64 characters", () => {
  const imageUri = "ipfs://bafybeigdyrzt5examplecidvalueforlayerforgetesting/media/1.png";
  assert.ok(imageUri.length > 64);
  const meta = buildMetadata({ ...base, standard: "cip25", imageUri, animationUri: null, audioUri: null });
  const asset = meta[721][base.policyId]["Owl #1"];
  assert.ok(Array.isArray(asset.image));
  assert.equal(asset.image.join(""), imageUri);
});

test("Tezos TZIP-21 metadata uses artifact, display, and thumbnail URIs", () => {
  const meta = buildMetadata({ ...base, standard: "tzip21" });
  assert.equal(meta.name, "Owl #1");
  assert.equal(meta.description, "A test owl");
  assert.equal(meta.artifactUri, "ipfs://CID/media/1.gif");
  assert.equal(meta.displayUri, "ipfs://CID/media/1.png");
  assert.equal(meta.thumbnailUri, "ipfs://CID/media/1.png");
  assert.equal(meta.decimals, 0);
  assert.equal(meta.isBooleanAmount, true);
  assert.deepEqual(meta.creators, ["LayerForge Studio"]);
  assert.equal(meta.formats[0].mimeType, "image/png");
  assert.deepEqual(meta.attributes, [{ name: "Background", value: "Night" }]);
});

test("Algorand ARC-3 metadata includes image_mimetype and properties", () => {
  const meta = buildMetadata({ ...base, standard: "arc3" });
  assert.equal(meta.name, "Owl #1");
  assert.equal(meta.image, "ipfs://CID/media/1.png");
  assert.equal(meta.image_mimetype, "image/png");
  assert.equal(meta.animation_url, "ipfs://CID/media/1.gif");
  assert.equal(meta.animation_url_mimetype, "image/gif");
  assert.equal(meta.decimals, 0);
  assert.deepEqual(meta.properties, { Background: "Night" });
});

test("Algorand ARC-69 metadata uses standard, mime_type, and properties", () => {
  const meta = buildMetadata({ ...base, standard: "arc69" });
  assert.equal(meta.standard, "arc69");
  assert.equal(meta.description, "A test owl");
  assert.equal(meta.media_url, "ipfs://CID/media/1.gif");
  assert.equal(meta.mime_type, "image/gif");
  assert.deepEqual(meta.properties, { Background: "Night" });
});

test("ERC-1155 metadata uses OpenSea-style fields and 64-character hex filenames", () => {
  const meta = buildMetadata({ ...base, standard: "erc1155" });
  assert.equal(meta.name, "Owl #1");
  assert.equal(meta.image, "ipfs://CID/media/1.png");
  assert.equal(meta.animation_url, "ipfs://CID/media/1.gif");
  assert.equal(meta.attributes[0].trait_type, "Background");
  assert.equal(metadataFileName("erc1155", 1), `${"0".repeat(63)}1.json`);
  assert.equal(metadataFileName("opensea", 1), "1.json");
});

test("Stellar SEP-39 metadata includes name, description, url, image, and attributes", () => {
  const meta = buildMetadata({ ...base, standard: "sep39" });
  assert.equal(meta.name, "Owl #1");
  assert.equal(meta.description, "A test owl");
  assert.equal(meta.url, "ipfs://CID/media/1.png");
  assert.equal(meta.image, "ipfs://CID/media/1.png");
  assert.equal(meta.code, "OWL");
  assert.deepEqual(meta.attributes, [{ trait_type: "Background", value: "Night" }]);
});
