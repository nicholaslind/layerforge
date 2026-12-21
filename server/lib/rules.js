export function selectionHasTrait(selection, traitId) {
  return Object.values(selection || {}).includes(traitId);
}

export function violatesRules(selection, rules = []) {
  for (const rule of rules || []) {
    if (!rule || !rule.traitA || !rule.traitB) continue;
    const hasA = selectionHasTrait(selection, rule.traitA);
    const hasB = selectionHasTrait(selection, rule.traitB);
    if (rule.type === "exclude" && hasA && hasB) {
      return { ok: false, rule, reason: "exclusion" };
    }
    if (rule.type === "require" && hasA && !hasB) {
      return { ok: false, rule, reason: "dependency" };
    }
  }
  return { ok: true };
}

export function allowedTraitsForLayer(layer, selection, rules = []) {
  const traits = (layer.traits || []).filter((t) => t.enabled !== false);
  return traits.filter((trait) => {
    const next = { ...selection, [layer.id]: trait.id };
    return violatesRules(next, rules).ok || !partiallyImpossible(next, layer, rules);
  });
}

function partiallyImpossible(selection, currentLayer, rules) {
  // Keep traits that could still become valid once later layers are chosen.
  for (const rule of rules || []) {
    if (rule.type !== "exclude") continue;
    const hasA = selectionHasTrait(selection, rule.traitA);
    const hasB = selectionHasTrait(selection, rule.traitB);
    if (hasA && hasB) return true;
  }
  return false;
}

export function describeRule(rule, layers) {
  const lookup = traitLookup(layers);
  const a = lookup.get(rule.traitA);
  const b = lookup.get(rule.traitB);
  const aName = a ? `${a.layerName} / ${a.traitName}` : rule.traitA;
  const bName = b ? `${b.layerName} / ${b.traitName}` : rule.traitB;
  if (rule.type === "require") return `Only pair ${aName} with ${bName}`;
  return `Never pair ${aName} with ${bName}`;
}

export function traitLookup(layers) {
  const map = new Map();
  for (const layer of layers || []) {
    for (const trait of layer.traits || []) {
      map.set(trait.id, {
        layerId: layer.id,
        layerName: layer.name,
        traitName: trait.name,
        trait,
        layer,
      });
    }
  }
  return map;
}
