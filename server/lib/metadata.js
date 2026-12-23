export const XLS24D_SCHEMA = "ipfs://QmNpi8rcXEkohca8iXu7zysKKSJYqCvBJn3xJwga8jXqWU";
export const HIP412_FORMAT = "HIP412@2.0.0";
export const DEFAULT_POLICY_ID = "00000000000000000000000000000000000000000000000000000000";

export const METADATA_STANDARDS = {
  xls24d: "XRPL XLS-24d",
  opensea: "OpenSea / ERC-721",
  metaplex: "Solana / Metaplex",
  hip412: "Hedera HIP-412",
  cip25: "Cardano CIP-25",
  tzip21: "Tezos TZIP-21",
  arc3: "Algorand ARC-3",
  arc69: "Algorand ARC-69",
  erc1155: "ERC-1155",
  sep39: "Stellar SEP-39",
};

export function joinUri(base, filename) {
  const cleanBase = String(base || "").replace(/\/+$/, "");
  const cleanFile = String(filename || "").replace(/^\/+/, "");
  if (!cleanBase) return cleanFile;
  return `${cleanBase}/${cleanFile}`;
}

export function formatItemName(pattern, id, collectionName) {
  const raw = pattern || `${collectionName || "Item"} #{id}`;
  return raw
    .replaceAll("{id}", String(id))
    .replaceAll("{ID}", String(id))
    .replaceAll("{collection}", collectionName || "Collection");
}

export function attributesFromSelection(selection, layers, extra = []) {
  const attributes = [];
  for (const layer of layers || []) {
    if (layer.visible === false) continue;
    if (layer.kind === "audio" && layer.includeInMetadata === false) continue;
    const chosen = selection[layer.id];
    if (!chosen || chosen === "none") {
      if (layer.allowNone) {
        attributes.push({ trait_type: layer.name, value: "None" });
      }
      continue;
    }
    const trait = (layer.traits || []).find((t) => t.id === chosen);
    if (trait) attributes.push({ trait_type: layer.name, value: trait.name });
  }
  return [...attributes, ...extra];
}

export function metadataFileName(standard, id) {
  if (standard === "erc1155") return `${erc1155HexId(id)}.json`;
  return `${id}.json`;
}

export function erc1155HexId(id) {
  return BigInt(id).toString(16).padStart(64, "0");
}

export function buildMetadata({
  standard = "xls24d",
  id,
  name,
  description,
  collectionName,
  collectionFamily,
  symbol,
  creator,
  policyId,
  imageUri,
  animationUri,
  audioUri,
  attributes,
  files = [],
}) {
  const attrs = (attributes || []).map((a) => ({
    trait_type: a.trait_type,
    value: a.value,
  }));
  const creatorName = creator || collectionFamily || collectionName || "";
  const imageMime = guessMime(imageUri);

  if (standard === "opensea" || standard === "erc1155") {
    return buildOpenSeaStyle({ name, description, imageUri, animationUri, audioUri, attrs });
  }

  if (standard === "metaplex") {
    const fileList = files.length
      ? files
      : mediaFiles({ imageUri, animationUri, audioUri });
    return {
      name,
      symbol: symbol || "",
      description: description || "",
      image: imageUri,
      animation_url: animationUri || audioUri || undefined,
      attributes: attrs,
      properties: {
        files: fileList,
        category: animationUri ? "video" : audioUri ? "audio" : "image",
      },
    };
  }

  if (standard === "hip412") {
    const fileList = files.length
      ? files.map((file) => ({ uri: file.uri, type: file.type }))
      : mediaFiles({ imageUri, animationUri, audioUri }).map((file, index) => ({
          uri: file.uri,
          type: file.type,
          ...(index === 0 ? { is_default_file: true } : {}),
        }));
    return {
      name,
      creator: creatorName,
      description: description || "",
      image: imageUri,
      type: imageMime,
      format: HIP412_FORMAT,
      properties: {
        collection: collectionName || "",
        ...(collectionFamily ? { family: collectionFamily } : {}),
      },
      attributes: attrs,
      files: fileList,
    };
  }

  if (standard === "cip25") {
    const assetName = cip25AssetName(name, id);
    const policy = String(policyId || DEFAULT_POLICY_ID);
    const cipFiles = (files.length ? files : mediaFiles({ imageUri, animationUri, audioUri })).map((file) => ({
      name: file.name || fileNameFromUri(file.uri),
      mediaType: file.type || guessMime(file.uri),
      src: cip25Uri(file.uri),
    }));
    return {
      721: {
        [policy]: {
          [assetName]: {
            name,
            image: cip25Uri(imageUri),
            mediaType: imageMime,
            description: description || "",
            files: cipFiles,
            attributes: attrs,
          },
        },
        version: 1,
      },
    };
  }

  if (standard === "tzip21") {
    const artifactUri = animationUri || audioUri || imageUri;
    const formats = [];
    if (imageUri) formats.push({ uri: imageUri, mimeType: imageMime });
    if (animationUri) formats.push({ uri: animationUri, mimeType: guessMime(animationUri) });
    if (audioUri) formats.push({ uri: audioUri, mimeType: guessMime(audioUri) });
    return {
      name,
      description: description || "",
      artifactUri,
      displayUri: imageUri,
      thumbnailUri: imageUri,
      decimals: 0,
      isBooleanAmount: true,
      creators: creatorName ? [creatorName] : [],
      formats,
      attributes: attrs.map((a) => ({ name: a.trait_type, value: String(a.value) })),
    };
  }

  if (standard === "arc3") {
    const meta = {
      name,
      description: description || "",
      image: imageUri,
      image_mimetype: imageMime,
      decimals: 0,
      properties: traitsObject(attrs),
    };
    if (animationUri) {
      meta.animation_url = animationUri;
      meta.animation_url_mimetype = guessMime(animationUri);
    } else if (audioUri) {
      meta.animation_url = audioUri;
      meta.animation_url_mimetype = guessMime(audioUri);
    }
    return meta;
  }

  if (standard === "arc69") {
    const mediaUri = animationUri || imageUri;
    return {
      standard: "arc69",
      description: description || "",
      media_url: mediaUri,
      mime_type: guessMime(mediaUri),
      properties: traitsObject(attrs),
    };
  }

  if (standard === "sep39") {
    return {
      name,
      description: description || "",
      url: imageUri,
      image: imageUri,
      attributes: attrs,
      ...(symbol ? { code: symbol } : {}),
    };
  }

  const meta = {
    schema: XLS24D_SCHEMA,
    nftType: "art.v0",
    name,
    description: description || "",
    image: imageUri,
    collection: {
      name: collectionName || "LayerForge Collection",
      ...(collectionFamily ? { family: collectionFamily } : {}),
    },
    attributes: attrs,
  };
  if (animationUri) meta.animation = animationUri;
  if (audioUri) meta.audio = audioUri;
  return meta;
}

export function buildCollectionMetadata({
  standard = "xls24d",
  collectionName,
  description,
  imageUri,
  supply,
  symbol,
  creator,
  policyId,
}) {
  if (standard === "opensea" || standard === "erc1155") {
    return {
      name: collectionName,
      description: description || "",
      image: imageUri,
      total_supply: supply,
    };
  }
  if (standard === "metaplex") {
    return {
      name: collectionName,
      symbol: symbol || "",
      description: description || "",
      image: imageUri,
      total_supply: supply,
    };
  }
  if (standard === "hip412") {
    return {
      name: collectionName,
      creator: creator || collectionName || "",
      description: description || "",
      image: imageUri,
      type: guessMime(imageUri),
      format: HIP412_FORMAT,
      properties: { total_supply: supply },
    };
  }
  if (standard === "cip25") {
    return {
      721: {
        [String(policyId || DEFAULT_POLICY_ID)]: {
          [cip25AssetName(collectionName, 0)]: {
            name: collectionName,
            image: cip25Uri(imageUri),
            mediaType: guessMime(imageUri),
            description: description || "",
          },
        },
        version: 1,
      },
    };
  }
  if (standard === "tzip21") {
    return {
      name: collectionName,
      description: description || "",
      thumbnailUri: imageUri,
      decimals: 0,
    };
  }
  if (standard === "arc3") {
    return {
      name: collectionName,
      description: description || "",
      image: imageUri,
      image_mimetype: guessMime(imageUri),
      decimals: 0,
    };
  }
  if (standard === "arc69") {
    return {
      standard: "arc69",
      description: description || "",
      mime_type: guessMime(imageUri),
      media_url: imageUri,
    };
  }
  if (standard === "sep39") {
    return {
      name: collectionName,
      description: description || "",
      url: imageUri,
      image: imageUri,
      ...(symbol ? { code: symbol } : {}),
    };
  }
  return {
    schema: XLS24D_SCHEMA,
    nftType: "art.v0",
    name: collectionName,
    description: description || "",
    image: imageUri,
    collection: { name: collectionName },
    total_supply: supply,
  };
}

function buildOpenSeaStyle({ name, description, imageUri, animationUri, audioUri, attrs }) {
  const meta = {
    name,
    description: description || "",
    image: imageUri,
    attributes: attrs,
  };
  if (animationUri) meta.animation_url = animationUri;
  if (audioUri && !animationUri) meta.animation_url = audioUri;
  if (audioUri) meta.audio = audioUri;
  return meta;
}

function mediaFiles({ imageUri, animationUri, audioUri }) {
  return [
    { uri: imageUri, type: guessMime(imageUri) },
    ...(animationUri ? [{ uri: animationUri, type: guessMime(animationUri) }] : []),
    ...(audioUri ? [{ uri: audioUri, type: guessMime(audioUri) }] : []),
  ];
}

function traitsObject(attrs) {
  const properties = {};
  for (const attr of attrs) properties[attr.trait_type] = attr.value;
  return properties;
}

function cip25Uri(uri) {
  const value = String(uri || "");
  if (value.length <= 64) return value;
  const parts = [];
  for (let i = 0; i < value.length; i += 64) parts.push(value.slice(i, i + 64));
  return parts;
}

function cip25AssetName(name, id) {
  const raw = String(name || `NFT${id ?? ""}`);
  if (Buffer.byteLength(raw, "utf8") <= 32) return raw;
  const fallback = `NFT${id ?? ""}`;
  return fallback.slice(0, 32);
}

function fileNameFromUri(uri) {
  const clean = String(uri || "").split("?")[0];
  const parts = clean.split("/");
  return parts[parts.length - 1] || "file";
}

export function guessMime(uri) {
  const lower = String(uri || "").toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".mp4")) return "video/mp4";
  if (lower.endsWith(".mov")) return "video/quicktime";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".wav")) return "audio/wav";
  return "application/octet-stream";
}

export function visualExtension(format) {
  if (format === "jpg" || format === "jpeg") return "jpg";
  if (format === "gif") return "gif";
  if (format === "mp4") return "mp4";
  if (format === "mov") return "mov";
  return "png";
}

export function isAnimatedFormat(format) {
  return format === "gif" || format === "mp4" || format === "mov";
}

export function isSilentFormat(format) {
  return format === "png" || format === "jpg" || format === "jpeg" || format === "gif";
}
