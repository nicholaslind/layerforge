export function layerWeightTotal(layer) {
  const traitWeight = (layer.traits || [])
    .filter((t) => t.enabled !== false)
    .reduce((sum, t) => sum + Math.max(0, Number(t.weight) || 0), 0);
  const noneWeight = layer.allowNone ? Math.max(0, Number(layer.noneWeight) || 0) : 0;
  return traitWeight + noneWeight;
}

export function traitPercent(layer, trait) {
  const total = layerWeightTotal(layer);
  if (total <= 0) return 0;
  return (Math.max(0, Number(trait.weight) || 0) / total) * 100;
}

export function nonePercent(layer) {
  if (!layer.allowNone) return 0;
  const total = layerWeightTotal(layer);
  if (total <= 0) return 0;
  return (Math.max(0, Number(layer.noneWeight) || 0) / total) * 100;
}

export function estimatedTraitFrequency(layer, traitId) {
  const total = layerWeightTotal(layer);
  if (total <= 0) return 0;
  if (traitId === "none" || !traitId) {
    return layer.allowNone ? Math.max(0, Number(layer.noneWeight) || 0) / total : 0;
  }
  const trait = (layer.traits || []).find((t) => t.id === traitId);
  if (!trait) return 0;
  return Math.max(0, Number(trait.weight) || 0) / total;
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
