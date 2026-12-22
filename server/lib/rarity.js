export const PERCENT_EPSILON = 0.001;

export function clampPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, n));
}

export function roundPercent(value) {
  return Math.round((Number(value) || 0) * 10000) / 10000;
}

export function formatPercent(value) {
  const rounded = roundPercent(value);
  return `${rounded}%`;
}

export function layerWeightTotal(layer) {
  const traitWeight = (layer.traits || [])
    .filter((t) => t.enabled !== false)
    .reduce((sum, t) => sum + clampPercent(t.weight), 0);
  const noneWeight = layer.allowNone ? clampPercent(layer.noneWeight) : 0;
  return roundPercent(traitWeight + noneWeight);
}

export function percentTotalStatus(total) {
  const rounded = roundPercent(total);
  if (Math.abs(rounded - 100) <= PERCENT_EPSILON) return "exact";
  if (rounded - 100 > PERCENT_EPSILON) return "over";
  return "under";
}

export function traitPercent(_layer, trait) {
  return clampPercent(trait?.weight);
}

export function nonePercent(layer) {
  if (!layer.allowNone) return 0;
  return clampPercent(layer.noneWeight);
}

export function layerNeedsPercentTotal(layer) {
  if (!layer || layer.visible === false) return false;
  const hasTraits = (layer.traits || []).some((t) => t.enabled !== false);
  return hasTraits || Boolean(layer.allowNone);
}

export function layersMissingHundredPercent(layers) {
  const problems = [];
  for (const layer of layers || []) {
    if (!layerNeedsPercentTotal(layer)) continue;
    const total = layerWeightTotal(layer);
    if (percentTotalStatus(total) !== "exact") {
      problems.push({
        id: layer.id,
        name: layer.name || "Untitled layer",
        total,
      });
    }
  }
  return problems;
}

export function layerPercentValidationMessage(layers) {
  const problems = layersMissingHundredPercent(layers);
  if (!problems.length) return null;
  const details = problems.map((item) => `${item.name} (${formatPercent(item.total)})`).join(", ");
  return `Each visible layer must total 100% before generating. These layers are not at 100%: ${details}.`;
}

export function estimatedTraitFrequency(layer, traitId) {
  const total = layerWeightTotal(layer);
  if (total <= 0) return 0;
  if (traitId === "none" || !traitId) {
    return layer.allowNone ? clampPercent(layer.noneWeight) / total : 0;
  }
  const trait = (layer.traits || []).find((t) => t.id === traitId);
  if (!trait || trait.enabled === false) return 0;
  return clampPercent(trait.weight) / total;
}

export function liveRarityScore(selection, layers) {
  let score = 0;
  const breakdown = [];
  for (const layer of layers || []) {
    if (layer.visible === false) continue;
    const chosen = selection[layer.id];
    const freq = estimatedTraitFrequency(layer, chosen);
    const contribution = freq > 0 ? 1 / freq : 0;
    score += contribution;
    const trait = (layer.traits || []).find((t) => t.id === chosen);
    breakdown.push({
      layer: layer.name,
      trait: chosen === "none" || !chosen ? "None" : trait?.name || "Unknown",
      frequency: freq,
      percent: freq * 100,
      contribution,
    });
  }
  return { score, breakdown };
}

export function buildRarityReport(items, layers) {
  const counts = {};
  for (const layer of layers || []) {
    counts[layer.name] = {};
  }
  for (const item of items) {
    for (const attr of item.attributes || []) {
      if (!counts[attr.trait_type]) counts[attr.trait_type] = {};
      const key = String(attr.value);
      counts[attr.trait_type][key] = (counts[attr.trait_type][key] || 0) + 1;
    }
  }

  const supply = items.length || 1;
  const scored = items.map((item) => {
    let score = 0;
    for (const attr of item.attributes || []) {
      const count = counts[attr.trait_type]?.[String(attr.value)] || 1;
      score += supply / count;
    }
    return { ...item, rarityScore: score };
  });

  scored.sort((a, b) => b.rarityScore - a.rarityScore);
  scored.forEach((item, index) => {
    item.rank = index + 1;
  });

  const traitStats = [];
  for (const [layerName, values] of Object.entries(counts)) {
    for (const [value, count] of Object.entries(values)) {
      traitStats.push({
        layer: layerName,
        trait: value,
        count,
        percent: (count / supply) * 100,
      });
    }
  }
  traitStats.sort((a, b) => a.layer.localeCompare(b.layer) || b.count - a.count);

  return {
    supply: items.length,
    generatedAt: new Date().toISOString(),
    items: scored.map((item) => ({
      id: item.id,
      name: item.name,
      dna: item.dna,
      dnaHash: item.dnaHash,
      rarityScore: Number(item.rarityScore.toFixed(4)),
      rank: item.rank,
      attributes: item.attributes,
    })),
    traits: traitStats,
  };
}

export function rarityReportCsv(report) {
  const lines = ["rank,id,name,dna,rarityScore,attributes"];
  for (const item of report.items) {
    const attrs = (item.attributes || [])
      .map((a) => `${a.trait_type}=${a.value}`)
      .join("; ");
    lines.push(
      [item.rank, item.id, csvEscape(item.name), item.dnaHash, item.rarityScore, csvEscape(attrs)].join(",")
    );
  }
  lines.push("");
  lines.push("layer,trait,count,percent");
  for (const trait of report.traits) {
    lines.push([csvEscape(trait.layer), csvEscape(trait.trait), trait.count, trait.percent.toFixed(4)].join(","));
  }
  return lines.join("\n");
}

function csvEscape(value) {
  const str = String(value ?? "");
  if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}
