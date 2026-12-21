import test from "node:test";
import assert from "node:assert/strict";
import { generateDnaPlan } from "../server/lib/generator.js";
import { violatesRules } from "../server/lib/rules.js";
import { combinationStats, dnaString, hashDna } from "../server/lib/dna.js";

function project(overrides = {}) {
  return {
    layers: [
      {
        id: "bg",
        name: "Background",
        visible: true,
        traits: [
          { id: "bg1", name: "A", weight: 1 },
          { id: "bg2", name: "B", weight: 1 },
        ],
      },
      {
        id: "hat",
        name: "Hat",
        visible: true,
        traits: [
          { id: "hat1", name: "Cap", weight: 1 },
          { id: "hat2", name: "Crown", weight: 1 },
        ],
      },
    ],
    rules: [],
    oneOfOnes: [],
    settings: {
      supply: 4,
      startIndex: 1,
      seed: "dna-seed",
      guaranteeUnique: true,
    },
    ...overrides,
  };
}

test("DNA uniqueness is guaranteed for a small collection", () => {
  const plan = generateDnaPlan(project());
  const hashes = plan.items.map((item) => item.dnaHash);
  assert.equal(hashes.length, 4);
  assert.equal(new Set(hashes).size, 4);
  for (const item of plan.items) {
    assert.equal(item.dnaHash, hashDna(item.dna));
    assert.equal(item.dna, dnaString(item.selection, project().layers));
  }
});

test("the same seed reproduces the same DNA plan", () => {
  const a = generateDnaPlan(project());
  const b = generateDnaPlan(project());
  assert.deepEqual(
    a.items.map((i) => i.dnaHash),
    b.items.map((i) => i.dnaHash)
  );
});

test("exclusion rules never pair forbidden traits", () => {
  const p = project({
    rules: [{ id: "r1", type: "exclude", traitA: "bg1", traitB: "hat2" }],
    settings: { supply: 3, startIndex: 1, seed: "rules", guaranteeUnique: true },
  });
  const plan = generateDnaPlan(p);
  for (const item of plan.items) {
    assert.equal(violatesRules(item.selection, p.rules).ok, true);
    assert.equal(item.selection.bg === "bg1" && item.selection.hat === "hat2", false);
  }
});

test("dependency rules keep required pairs together", () => {
  const p = project({
    layers: [
      {
        id: "bg",
        name: "Background",
        visible: true,
        traits: [
          { id: "bg1", name: "A", weight: 1 },
          { id: "bg2", name: "B", weight: 1 },
        ],
      },
      {
        id: "hat",
        name: "Hat",
        visible: true,
        traits: [
          { id: "hat1", name: "Cap", weight: 1 },
          { id: "hat2", name: "Crown", weight: 1 },
        ],
      },
    ],
    rules: [{ id: "r2", type: "require", traitA: "hat2", traitB: "bg2" }],
    settings: { supply: 3, startIndex: 0, seed: "dep", guaranteeUnique: true },
  });
  const plan = generateDnaPlan(p);
  for (const item of plan.items) {
    if (item.selection.hat === "hat2") assert.equal(item.selection.bg, "bg2");
  }
});

test("combination stats count unique options including None", () => {
  const stats = combinationStats([
    { id: "a", visible: true, allowNone: true, traits: [{ id: "1" }, { id: "2" }] },
    { id: "b", visible: true, traits: [{ id: "3" }, { id: "4" }, { id: "5" }] },
  ]);
  assert.equal(stats.maxUnique, 9);
});
