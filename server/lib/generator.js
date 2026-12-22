import { createRng, pickWeighted, shuffleInPlace } from "./rng.js";
import { dnaString, hashDna, combinationStats } from "./dna.js";
import { violatesRules } from "./rules.js";
import { attributesFromSelection } from "./metadata.js";

function enabledTraits(layer) {
  return (layer.traits || []).filter((t) => t.enabled !== false);
}

function rollLayer(layer, rng) {
  const options = enabledTraits(layer)
    .map((t) => ({ id: t.id, weight: Math.max(0, Number(t.weight) || 0) }))
    .filter((option) => option.weight > 0);
  if (layer.allowNone) {
    const noneWeight = Math.max(0, Number(layer.noneWeight) || 0);
    if (noneWeight > 0) options.push({ id: "none", weight: noneWeight });
  }
  if (!options.length) {
    if (layer.allowNone) return "none";
    throw new Error(`Layer "${layer.name || "Untitled layer"}" has no traits with a percentage above 0%.`);
  }
  return pickWeighted(options, rng)?.id || options[0].id;
}

export function rollSelection(project, rng) {
  const selection = {};
  const layers = (project.layers || []).filter((l) => l.visible !== false);
  for (const layer of layers) {
    selection[layer.id] = rollLayer(layer, rng);
  }
  return selection;
}

export function rollValidSelection(project, rng, { maxAttempts = 800 } = {}) {
  for (let i = 0; i < maxAttempts; i += 1) {
    const selection = rollSelection(project, rng);
    if (violatesRules(selection, project.rules).ok) return selection;
  }
  throw new Error("Could not find a trait combination that satisfies the current rules. Relax exclusions or dependencies and try again.");
}

function assignOneOfOnes(project, supply, startIndex, rng) {
  const ones = [...(project.oneOfOnes || [])];
  const pinned = new Map();
  const floating = [];
  for (const item of ones) {
    if (item.pinnedId !== null && item.pinnedId !== undefined && item.pinnedId !== "") {
      pinned.set(Number(item.pinnedId), item);
    } else {
      floating.push(item);
    }
  }
  const ids = [];
  for (let i = 0; i < supply; i += 1) ids.push(startIndex + i);
  const available = ids.filter((id) => !pinned.has(id));
  shuffleInPlace(available, rng);
  floating.forEach((item, index) => {
    if (index < available.length) pinned.set(available[index], item);
  });
  return pinned;
}

export function generateDnaPlan(project) {
  const settings = project.settings || {};
  const supply = Math.max(1, Number(settings.supply) || 1);
  const startIndex = Number(settings.startIndex) === 0 ? 0 : Number(settings.startIndex) || 1;
  const rng = createRng(settings.seed || "layerforge");
  const stats = combinationStats(project.layers, project.rules);
  const oneOfOneMap = assignOneOfOnes(project, supply, startIndex, rng);
  const generativeSupply = supply - [...oneOfOneMap.keys()].filter((id) => id >= startIndex && id < startIndex + supply).length;

  if (settings.guaranteeUnique !== false && stats.maxUnique > 0 && generativeSupply > stats.maxUnique && !stats.estimated) {
    const warning = `Requested ${generativeSupply} generative items but only ${stats.maxUnique} unique combinations exist.`;
    if (settings.failOnImpossibleUnique) {
      throw new Error(warning);
    }
  }

  const used = new Set();
  const items = [];
  const warnings = [];
  if (stats.maxUnique > 0 && generativeSupply > stats.maxUnique) {
    warnings.push(
      `Requested supply exceeds the estimated unique combinations (${stats.maxUnique}). Duplicate DNA may be unavoidable.`
    );
  }

  for (let i = 0; i < supply; i += 1) {
    const id = startIndex + i;
    const special = oneOfOneMap.get(id);
    if (special) {
      const dna = `1of1:${special.id}`;
      const dnaHash = hashDna(dna);
      used.add(dnaHash);
      items.push({
        id,
        kind: "oneOfOne",
        oneOfOne: special,
        selection: {},
        dna,
        dnaHash,
        attributes: [{ trait_type: "Special", value: special.name || "1 of 1" }],
      });
      continue;
    }

    let chosen = null;
    for (let attempt = 0; attempt < 2000; attempt += 1) {
      const selection = rollValidSelection(project, rng);
      const dna = dnaString(selection, project.layers);
      const dnaHash = hashDna(dna);
      if (settings.guaranteeUnique === false || !used.has(dnaHash)) {
        chosen = { selection, dna, dnaHash };
        used.add(dnaHash);
        break;
      }
    }
    if (!chosen) {
      throw new Error(
        `Unable to find a unique DNA for token ${id}. Reduce supply, add more traits, or disable the duplicate-free guarantee.`
      );
    }
    items.push({
      id,
      kind: "generated",
      selection: chosen.selection,
      dna: chosen.dna,
      dnaHash: chosen.dnaHash,
      attributes: attributesFromSelection(chosen.selection, project.layers),
    });
  }

  return { items, warnings, stats, startIndex, supply };
}

export function previewRoll(project, seed = Date.now()) {
  const rng = createRng(seed);
  const selection = rollValidSelection(project, rng);
  const dna = dnaString(selection, project.layers);
  return { selection, dna, dnaHash: hashDna(dna) };
}
