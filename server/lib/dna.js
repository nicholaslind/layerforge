import crypto from "node:crypto";

export function dnaString(selection, layers) {
  const parts = [];
  for (const layer of layers) {
    if (layer.visible === false) continue;
    const chosen = selection[layer.id];
    if (!chosen || chosen === "none") {
      parts.push(`${layer.id}:none`);
    } else {
      parts.push(`${layer.id}:${chosen}`);
    }
  }
  return parts.join("|");
}

export function hashDna(dna) {
  return crypto.createHash("sha256").update(String(dna)).digest("hex");
}

export function shortDna(hash) {
  return String(hash).slice(0, 16);
}

export function combinationStats(layers, rules = []) {
  const active = (layers || []).filter((layer) => layer.visible !== false && (layer.traits || []).length);
  if (!active.length) {
    return { maxUnique: 0, estimated: true, layers: 0 };
  }

  let product = 1;
  for (const layer of active) {
    const traitCount = (layer.traits || []).filter((t) => t.enabled !== false && (t.weight == null || Number(t.weight) > 0)).length;
    const none = layer.allowNone && (layer.noneWeight == null || Number(layer.noneWeight) > 0) ? 1 : 0;
    const options = traitCount + none;
    if (options <= 0) return { maxUnique: 0, estimated: true, layers: active.length };
    product *= options;
    if (!Number.isFinite(product) || product > 1e15) {
      return { maxUnique: product, estimated: true, layers: active.length, overflow: true };
    }
  }

  const exclusionCount = (rules || []).filter((r) => r.type === "exclude").length;
  const dependencyCount = (rules || []).filter((r) => r.type === "require").length;
  const estimated = exclusionCount + dependencyCount > 0;
  return {
    maxUnique: product,
    estimated,
    layers: active.length,
    note: estimated
      ? "Trait rules reduce the true unique count below this upper bound."
      : "Exact unique combinations before duplicate filtering.",
  };
}
