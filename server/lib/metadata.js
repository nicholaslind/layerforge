export const XLS24D_SCHEMA = "ipfs://QmNpi8rcXEkohca8iXu7zysKKSJYqCvBJn3xJwga8jXqWU";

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

export function buildMetadata({
  standard = "xls24d",
  id,
  name,
  description,
  collectionName,
  collectionFamily,
  symbol,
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

  if (standard === "opensea") {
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

  if (standard === "metaplex") {
    const fileList = files.length
      ? files
      : [
          { uri: imageUri, type: guessMime(imageUri) },
          ...(animationUri ? [{ uri: animationUri, type: guessMime(animationUri) }] : []),
          ...(audioUri ? [{ uri: audioUri, type: guessMime(audioUri) }] : []),
        ];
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
}) {
  if (standard === "opensea") {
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

function guessMime(uri) {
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
