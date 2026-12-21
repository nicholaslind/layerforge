import test from "node:test";
import assert from "node:assert/strict";
import { generateDnaPlan } from "../server/lib/generator.js";
import { buildRarityReport, liveRarityScore, traitPercent } from "../server/lib/rarity.js";

test("trait percentages follow rarity weights", () => {
  const layer = {
    allowNone: false,
    traits: [
      { id: "a", name: "Common", weight: 75 },
      { id: "b", name: "Rare", weight: 25 },
    ],
  };
  assert.equal(traitPercent(layer, layer.traits[0]), 75);
  assert.equal(traitPercent(layer, layer.traits[1]), 25);
});

test("weighted generation favors heavier traits across a larger sample", () => {
  const project = {
    layers: [
      {
        id: "bg",
        name: "Background",
        visible: true,
        traits: [
          { id: "common", name: "Common", weight: 90 },
          { id: "rare", name: "Rare", weight: 10 },
        ],
      },
    ],
    rules: [],
    oneOfOnes: [],
    settings: { supply: 80, startIndex: 1, seed: "rarity-seed", guaranteeUnique: false },
  };
  const plan = generateDnaPlan(project);
  const common = plan.items.filter((i) => i.selection.bg === "common").length;
  const rare = plan.items.filter((i) => i.selection.bg === "rare").length;
  assert.ok(common > rare, `expected common (${common}) to outnumber rare (${rare})`);
  assert.ok(common >= 50, `expected common to dominate, got ${common}`);
});

test("rarity report ranks items and records trait counts", () => {
  const layers = [
    {
      id: "bg",
      name: "Background",
      traits: [
        { id: "a", name: "Blue" },
        { id: "b", name: "Gold" },
      ],
    },
  ];
  const items = [
    { id: 1, name: "One", dna: "x", dnaHash: "x", attributes: [{ trait_type: "Background", value: "Blue" }] },
    { id: 2, name: "Two", dna: "y", dnaHash: "y", attributes: [{ trait_type: "Background", value: "Blue" }] },
    { id: 3, name: "Three", dna: "z", dnaHash: "z", attributes: [{ trait_type: "Background", value: "Gold" }] },
  ];
  const report = buildRarityReport(items, layers);
  assert.equal(report.items[0].attributes[0].value, "Gold");
  assert.equal(report.items[0].rank, 1);
  const gold = report.traits.find((t) => t.trait === "Gold");
  assert.equal(gold.count, 1);
});

test("live rarity score is higher for rarer estimated traits", () => {
  const layers = [
    {
      id: "bg",
      name: "Background",
      visible: true,
      traits: [
        { id: "common", name: "Common", weight: 90 },
        { id: "rare", name: "Rare", weight: 10 },
      ],
    },
  ];
  const common = liveRarityScore({ bg: "common" }, layers);
  const rare = liveRarityScore({ bg: "rare" }, layers);
  assert.ok(rare.score > common.score);
});
