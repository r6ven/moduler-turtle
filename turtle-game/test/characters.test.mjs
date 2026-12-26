import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { TurtleCollection, countStoryStars, CHARACTERS } from "../src/TurtleCollection.js";
import { RIGS, drawRig, turtlePose } from "../src/TurtleRig.js";
import { Turtle } from "../src/Turtle.js";
import { ProgressSystem } from "../src/ProgressSystem.js";

const levels = total => Array.from({ length: Math.ceil(total / 3) }, (_, i) =>
  ({ level: i + 1, stars: Math.min(total - 3 * i, 3) }));

test("Palamut is the default and existing best stars unlock each milestone", () => {
  const roster = new TurtleCollection();
  roster.sync("player", []);
  assert.equal(roster.selected, "palamut");
  for (const [total, gelincik, fener] of [
    [0, false, false], [11, false, false], [12, true, false], [29, true, false], [30, true, true]
  ]) {
    roster.sync("player", levels(total));
    assert.ok(roster.isOpen("palamut"));
    assert.equal(roster.isOpen("gelincik"), gelincik);
    assert.equal(roster.isOpen("fener"), fener);
    assert.equal(roster.stars, total);
  }
});

test("a replay unlocks only on an improved best and never spends stars", () => {
  const progress = new ProgressSystem();
  progress.save = () => {};
  const roster = new TurtleCollection();
  progress.bestByLevel = Object.fromEntries(levels(11).map(row => [row.level, row]));
  progress.level = 4;
  roster.sync("player", progress.getCompletedLevels());
  for (const stars of [1, 2, 3, 3]) {
    progress.calculateStars = () => stars;
    const before = roster.stars;
    progress.completeCurrentLevel();
    const unlocked = roster.finishStory(progress.getCompletedLevels());
    if (before === 11 && stars === 3) assert.equal(unlocked.id, "gelincik");
    else assert.equal(unlocked, undefined);
  }
  assert.ok(roster.choose("gelincik"));
  assert.equal(roster.choose("fener"), false);
  assert.equal(roster.selected, "gelincik");
  assert.equal(roster.stars, 12);
  assert.equal(roster.finishStory(levels(30)).id, "fener");
  assert.equal(roster.finishStory(levels(30)), undefined);
});

test("only the exact demo username gets all characters at zero stars", () => {
  const roster = new TurtleCollection();
  for (const player of ["demo1", "testdemo", "demo.test", ""]) {
    roster.sync(player, []);
    assert.equal(roster.choose("fener"), false);
  }
  roster.sync(" Demo ", []);
  for (const { id } of CHARACTERS) assert.ok(roster.choose(id));
  assert.equal(roster.stars, 0);
  assert.equal(roster.choose("unknown"), false);
  assert.equal(roster.finishStory(levels(12)), undefined);
  roster.sync("DEMO", [], true);
  assert.equal(roster.selected, "palamut");
  assert.equal(roster.isOpen("fener"), true);
});

test("preferences survive reload per account but cannot unlock characters", t => {
  const saved = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: k => saved.get(k), setItem: (k,v) => saved.set(k,v), removeItem: k => saved.delete(k)
  } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  });
  const roster = new TurtleCollection();
  roster.sync("Demo", []);
  roster.choose("fener");
  const again = new TurtleCollection();
  again.sync("demo", []);
  assert.equal(again.selected, "fener");
  again.sync("someone", []);
  assert.equal(again.selected, "palamut");
  saved.set(again.key, "fener");
  again.sync("", []);
  again.sync("someone", levels(29));
  assert.equal(again.selected, "palamut");
  assert.equal(again.choose("gelincik"), true);
  again.sync("someone", [], true);
  assert.equal(saved.has(again.key), false);
  assert.equal(again.selected, "palamut");
});

test("malformed data and duplicate records cannot inflate totals", () => {
  assert.equal(countStoryStars([...levels(11), ...levels(11), {level: 1,stars: 1}, null,
    {level: 9, stars: 100}, {level: -1, stars: 2}, {level: 7,stars: 2.5}]), 11);
});

test("rig parts fit their actual spritesheets, all shoulders stay anchored across a cycle", async () => {
  for (const { id } of CHARACTERS) {
    const sheet = await readFile(new URL("../public/felt/turtles/" + id + ".webp", import.meta.url));
    assert.equal(sheet.toString("ascii", 8, 12), "WEBP");
    const width = sheet.readUIntLE(24, 3) + 1, height = sheet.readUIntLE(27, 3) + 1;
    assert.deepEqual([width, height], [1000, 1000]);
    for (const name of ["body","foot","head","ornament"]) {
      const [x, y, w, h] = RIGS[id][name];
      assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height);
    }
    const turtle = new Turtle();
    turtle.skinId = id;
    turtle.reset(0, 0, 33);
    assert.equal(turtle.skinId, id);
    const anchors = pose => pose.legs.map(leg => [leg.x, leg.y]);
    const base = anchors(turtlePose(turtle));
    turtle.motionBlend = 1;
    for (let i = 0; i < 64; i++) {
      turtle.animTime = i / 10;
      turtle.strokePhase = i * Math.PI / 32;
      const pose = turtlePose(turtle);
      assert.deepEqual(anchors(pose), base);
      assert.ok(pose.legs.every(leg => Math.abs(leg.angle) < 1.2));
      assert.ok(Math.abs(pose.sway) < 0.25 && Math.abs(pose.nod) < 0.13);
      let depth = 0, layers = 0;
      const ctx = new Proxy({
        save: () => depth++, restore: () => depth--,
        drawImage(_, ...args) { layers++; assert.ok(args.every(Number.isFinite)); },
        createRadialGradient: () => ({ addColorStop() {} })
      }, {get: (obj, name) => obj[name] ?? (() => {})});
      drawRig(ctx, id, {}, pose);
      assert.equal(depth, 0);
      assert.equal(layers, 7);
    }
    const rest = turtlePose(turtle, true);
    turtle.celebrate();
    turtle.animTime += 2;
    assert.deepEqual(turtlePose(turtle, true), rest);
  }
});
