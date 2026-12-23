import fs from "node:fs";
import path from "node:path";

const URI_KEYS = new Set([
  "image",
  "animation",
  "animation_url",
  "audio",
  "video",
  "file",
  "uri",
  "external_url",
  "src",
  "url",
  "media_url",
  "artifactUri",
  "displayUri",
  "thumbnailUri",
  "externalUri",
]);

export function normalizeBaseUri(uri) {
  return String(uri || "").trim().replace(/\/+$/, "");
}

export function rewriteUri(value, oldBase, newBase) {
  if (typeof value !== "string") return value;
  const from = normalizeBaseUri(oldBase);
  const to = normalizeBaseUri(newBase);
  if (!from) {
    if (/^(ipfs|https?|ar):\/\//i.test(value) || value.startsWith("/")) return value;
    return `${to}/${value.replace(/^\/+/, "")}`;
  }
  if (value === from) return to;
  if (value.startsWith(`${from}/`)) return `${to}${value.slice(from.length)}`;
  return value;
}

export function rewriteMetadataObject(obj, oldBase, newBase) {
  if (Array.isArray(obj)) {
    return obj.map((item) => rewriteMetadataObject(item, oldBase, newBase));
  }
  if (obj && typeof obj === "object") {
    const next = {};
    for (const [key, value] of Object.entries(obj)) {
      if (URI_KEYS.has(key) && typeof value === "string") {
        next[key] = rewriteUri(value, oldBase, newBase);
      } else if (URI_KEYS.has(key) && Array.isArray(value) && value.every((part) => typeof part === "string")) {
        const rewritten = rewriteUri(value.join(""), oldBase, newBase);
        next[key] = rewritten.length > 64 ? chunkUri(rewritten) : rewritten;
      } else {
        next[key] = rewriteMetadataObject(value, oldBase, newBase);
      }
    }
    return next;
  }
  return obj;
}

function chunkUri(uri) {
  const parts = [];
  for (let i = 0; i < uri.length; i += 64) parts.push(uri.slice(i, i + 64));
  return parts;
}

export function updateMetadataBaseUri(metadataDir, oldBase, newBase) {
  if (!fs.existsSync(metadataDir)) {
    throw new Error(`Metadata folder not found: ${metadataDir}`);
  }
  const files = fs.readdirSync(metadataDir).filter((name) => name.endsWith(".json"));
  let updated = 0;
  for (const file of files) {
    const full = path.join(metadataDir, file);
    const raw = fs.readFileSync(full, "utf8");
    const json = JSON.parse(raw);
    const next = rewriteMetadataObject(json, oldBase, newBase);
    fs.writeFileSync(full, `${JSON.stringify(next, null, 2)}\n`);
    updated += 1;
  }
  return { updated, files };
}
