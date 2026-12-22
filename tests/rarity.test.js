import test from "node:test";
import assert from "node:assert/strict";
import { generateDnaPlan } from "../server/lib/generator.js";
import {
  buildRarityReport,
  liveRarityScore,
  traitPercent,
  layerWeightTotal,
  layerPercentValidationMessage,
  percentTotalStatus,
} from "../server/lib/rarity.js";
import { defaultProject } from "../server/lib/project.js";

test("trait percentages stay locked to the typed values", () => {
  const layer = {
    allowNone: false,
    traits: [
      { id: "a", name: "Common", weight: 75 },
      { id: "b", name: "Rare", weight: 25 },
    ],
  };
  assert.equal(traitPercent(layer, layer.traits[0]), 75);
  assert.equal(traitPercent(layer, layer.traits[1]), 25);
  layer.traits[1].weight = 10;
  assert.equal(traitPercent(layer, layer.traits[0]), 75);
  assert.equal(traitPercent(layer, layer.traits[1]), 10);
});

test("layer totals treat floating-point percentages cleanly", () => {
  const layer = {
    allowNone: true,
    noneWeight: 33.3,
    traits: [
      { id: "a", name: "A", weight: 33.3 },
      { id: "b", name: "B", weight: 33.4 },
    ],
  };
  assert.equal(layerWeightTotal(layer), 100);
  assert.equal(percentTotalStatus(layerWeightTotal(layer)), "exact");
  assert.equal(layerPercentValidationMessage([{ ...layer, name: "Background", visible: true }]), null);
});

test("generation validation names layers that are not at 100%", () => {
  const message = layerPercentValidationMessage([
    {
      id: "bg",
      name: "Background",
      visible: true,
      traits: [
        { id: "a", name: "Night", weight: 40 },
        { id: "b", name: "Dawn", weight: 40 },
      ],
    },
  ]);
  assert.match(message, /Background \(80%\)/);
});

test("zero-percent traits are never picked", () => {
  const project = {
    layers: [
      {
        id: "bg",
        name: "Background",
        visible: true,
        traits: [
          { id: "keep", name: "Keep", weight: 100 },
          { id: "skip", name: "Skip", weight: 0 },
        ],
      },
    ],
    rules: [],
    oneOfOnes: [],
    settings: { supply: 25, startIndex: 1, seed: "zero-weight", guaranteeUnique: false },
  };
  const plan = generateDnaPlan(project);
  assert.equal(plan.items.every((item) => item.selection.bg === "keep"), true);
});

test("fresh projects default to animated GIF XRPL drop settings", () => {
  const settings = defaultProject().settings;
  assert.equal(settings.format, "gif");
  assert.equal(settings.gifDither, "bayer");
  assert.equal(settings.width, 1000);
  assert.equal(settings.height, 1000);
  assert.equal(settings.fps, 12);
  assert.equal(settings.durationMode, "auto");
  assert.equal(settings.exportThumbnails, false);
  assert.equal(settings.itemNamePattern, "#{id}");
  assert.equal(settings.startIndex, 1);
  assert.equal(settings.guaranteeUnique, true);
  assert.equal(settings.metadataStandard, "xls24d");
  assert.equal(settings.collectionName, "Untitled Collection");
  assert.equal(settings.supply, 10);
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
