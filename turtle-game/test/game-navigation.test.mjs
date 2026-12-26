import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const {
  Game,
  getRankedStartErrorMessage
} = await import("../src/Game.js");

test("continue opens the saved frontier instead of a replayed level", () => {
  const generatedLevels = [];
  const game = {
    auth: {
      hasCurrentUser: () => true
    },
    progress: {
      getSavedLevel: () => 91
    },
    level: 23,
    levelCompleted: false,
    generateLevel() {
      generatedLevels.push(this.level);
    },
    closeMenu() {
      this.menuClosed = true;
    }
  };

  Game.prototype.continueGame.call(game);

  assert.equal(game.level, 91);
  assert.deepEqual(generatedLevels, [91]);
  assert.equal(game.menuClosed, true);
});

test("main menu hides the game canvas", async () => {
  const css = await readFile(
    new URL("../src/style.css", import.meta.url),
    "utf8"
  );

  assert.match(
    css,
    /body\.menu-open\s+#gameCanvas\s*\{[^}]*opacity:\s*0;[^}]*visibility:\s*hidden;/s
  );
});

test("felt menu binds separate actions and ships every local fabric asset", async () => {
  const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");
  const html = await read("index.html");
  for (const id of ["continue-game-btn", "levels-btn", "records-btn", "hint-btn"]) {
    assert.equal(html.split('id="' + id + '"').length, 2);
    assert.ok(html.includes('<button type="button" id="' + id + '"'));
  }
  assert.equal(html.match(/class="felt-title"/g).length, 2);
  const sources = [html, await read("src/style.css"), await read("src/gameplay.css"),
    await read("src/Renderer.js")].join("");
  assert.doesNotMatch(sources, /turtle-layers|completion-lotus/);
  const files = new Set([...sources.matchAll(/"\/(felt\/[^"]+)"/g)].map(match => match[1]));
  assert.ok(files.has("felt/actions.webp") && files.has("felt/forest.webp"));
  for (const file of files) {
    const bytes = await readFile(new URL("../public/" + file, import.meta.url));
    const magic = { woff: "wOFF", webp: "RIFF", svg: "<svg" };
    assert.equal(bytes.toString("ascii", 0, 4), magic[file.split(".").pop()], file);
  }
});

test("level 1 tutorial is restored when the level is replayed", () => {
  const targetKey = "0,1";
  const game = {
    level: 1,
    grid: {
      [targetKey]: { active: true }
    },
    tutorial: {
      active: false,
      targetKey: null
    },
    progress: {
      hasCompletedLevel() {
        throw new Error("tutorial eligibility must not depend on progress");
      }
    },
    ui: {
      hideTutorial() {}
    }
  };

  Game.prototype.configureTutorial.call(game, targetKey);

  assert.equal(game.tutorial.active, true);
  assert.equal(game.tutorial.targetKey, targetKey);
});

test("ranked start failures return to the ranked menu with a clear reason", async () => {
  const messages = [];
  const game = {
    auth: {
      hasCurrentUser: () => true,
      startRankedSprint: async () => ({
        ok: false,
        code: "series_unavailable"
      })
    },
    ui: {
      hideRankedRules() {},
      showLoading() {},
      hideLoading: async () => {},
      showMenuMode(mode) {
        this.mode = mode;
      },
      showSprintKind(kind) {
        this.kind = kind;
      },
      setRankedMessage(message, type) {
        messages.push({ message, type });
      }
    },
    rankedSprint: {
      ranked: false,
      claimed: false,
      complete: false
    },
    invalidateRankedSprint() {
      throw new Error("a rejected start must not invalidate an unclaimed run");
    }
  };

  await Game.prototype.startRankedSprint.call(game);

  assert.equal(game.ui.mode, "endless");
  assert.equal(game.ui.kind, "ranked");
  assert.deepEqual(messages.at(-1), {
    message:
      "Bug\u00fcn\u00fcn dereceli serisi hen\u00fcz yay\u0131mlanmad\u0131. L\u00fctfen biraz sonra tekrar dene.",
    type: "error"
  });
});

test("client hydration failures preserve the server ranked attempt", async () => {
  let invalidations = 0;
  const messages = [];
  const game = {
    auth: {
      hasCurrentUser: () => true,
      startRankedSprint: async () => ({
        ok: true, ranked: true, attempt_id: "attempt-1", puzzle: {}
      })
    },
    rankedSprint: {
      start() {
        throw new Error("hydrate failed");
      },
      reset() {}
    },
    ui: {
      hideRankedRules() {},
      setRankedMessage(message, type) {
        messages.push({ message, type });
      },
      showLoading() {},
      hideLoading: async () => {},
      showMenuMode() {},
      showSprintKind() {}
    },
    invalidateRankedSprint() {
      invalidations += 1;
    }
  };

  await Game.prototype.startRankedSprint.call(game);

  assert.equal(invalidations, 0);
  assert.equal(messages.at(-1).message, "hydrate failed");
  assert.equal(messages.at(-1).type, "error");
});

test("ranked start errors have stable localized fallbacks", () => {
  assert.equal(
    getRankedStartErrorMessage({ code: "slot_unavailable" }),
    "Bug\u00fcn\u00fcn dereceli bulmacas\u0131 haz\u0131rlanamad\u0131. L\u00fctfen biraz sonra tekrar dene."
  );
  assert.equal(
    getRankedStartErrorMessage({ error: "Server unavailable." }),
    "Server unavailable."
  );
});

test("an active ranked slot is hydrated again without resetting the series", () => {
  let generateCount = 0;
  let rulesCount = 0;
  let closeCount = 0;
  const game = {
    gameMode: "story",
    rankedSprint: {
      active: true,
      ranked: true,
      isComplete: () => false,
      hasPlayablePuzzle: () => false,
      getStatus: () => ({
        active: true, ranked: true, valid: true, scoreEligible: false,
        puzzleIndex: 2, sprintLength: 5, totalMoves: 10, totalTimeSeconds: 12
      }),
      reset() {
        throw new Error("an active ranked series must not be reset");
      }
    },
    ui: {
      showRankedRules() {
        rulesCount += 1;
      },
      setHintEnabled() {},
      updateRankedSprintStatus() {},
      updateRankedPuzzleEligibility() {}
    },
    generateRankedPuzzle() {
      generateCount += 1;
    },
    closeMenu() {
      closeCount += 1;
    }
  };

  Game.prototype.requestRankedSprint.call(game);

  assert.equal(generateCount, 1);
  assert.equal(rulesCount, 0);
  assert.equal(closeCount, 1);
  assert.equal(game.gameMode, "ranked");
});

test("opening the menu forfeits only the current ranked puzzle", () => {
  const reasons = [];
  const game = {
    gameMode: "ranked",
    levelCompleted: false,
    menuOpen: false,
    endlessSprint: {
      getStatus: () => ({ active: false })
    },
    rankedSprint: {
      active: true,
      ranked: true,
      claimed: true,
      getStatus: () => ({ active: true, scoreEligible: false })
    },
    auth: {
      hasCurrentUser: () => true,
      getCurrentUsername: () => "demo"
    },
    progress: {
      getSavedLevel: () => 12,
      getCompletedLevels: () => [1, 2]
    },
    ui: {
      hideTutorial() {},
      showGameMenu() {},
      updateEndlessSprintMenu() {},
      showMenuMode() {},
      showSprintKind() {},
      updateRankedSprintStatus() {}
    },
    resetPerformanceSamples() {},
    forfeitCurrentRankedPuzzle(reason) {
      reasons.push(reason);
    }
  };

  Game.prototype.openMenu.call(game);

  assert.deepEqual(reasons, ["menu_opened"]);
  assert.equal(game.menuOpen, true);
});
