import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { execFile } from "node:child_process";

const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/lib/chromium/chromium"]
  .find(path => path && existsSync(path));

// Injected into the test build only. This profile never contacts the backend.
function exercise(game, hexToPixel) {
  const get = selector => document.querySelector(selector);
  const check = (condition, message) => { if (!condition) throw Error(message); };
  const visible = selector => {
    const element = get(selector);
    const rect = element.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    check(rect.width > 0 && rect.top >= -1 && rect.bottom <= innerHeight + 1 &&
      rect.left >= -1 && rect.right <= innerWidth + 1 && element.contains(hit), selector + " unreachable " + [rect.left, rect.top, rect.width, rect.height, hit?.id].join(","));
    return element;
  };
  const checkScene = selector => {
    const panel = get(selector);
    const box = panel.getBoundingClientRect();
    const style = getComputedStyle(panel);
    check(Math.abs(box.x) <= 1 && Math.abs(box.y) <= 1 &&
      box.width >= innerWidth - 1 && box.height >= innerHeight - 1, selector + " does not fill viewport");
    check(style.borderRadius === "0px" && style.boxShadow === "none" &&
      !style.backgroundImage.includes("forest.webp"), selector + " has nested scenery");
    check(getComputedStyle(get("#game-container")).backgroundImage === "none", "board mat under menu");
    check(getComputedStyle(panel.parentElement).backgroundImage.includes("clearing.webp"), "menu scenery");
  };
  game.finishStartupLoading = () => {};
  game.start();
  game.ui.loadingScreen.turtleAnimator.stop();
  get("#loading-overlay").classList.remove("active");
  checkScene("#auth-card");
  check(get("#auth-card img").naturalWidth > 0, "title missing");
  visible("#login-btn");
  visible("#register-btn");
  game.auth.hasCurrentUser = () => true;
  game.auth.getCurrentUsername = () => "test";
  game.openMenu();
  checkScene("#game-menu-card");
  visible("#wardrobe-btn").click();
  const option = id => '[data-skin="' + id + '"]';
  check(visible(option("gelincik")).disabled && visible(option("fener")).disabled, "locked characters");
  visible("#wardrobe-close").click();
  game.auth.getCurrentUsername = () => "Demo";
  game.openMenu();
  for (const id of ["palamut", "gelincik", "fener"]) {
    visible("#wardrobe-btn").click();
    visible(option(id)).click();
    check(game.turtle.skinId === id && !get("#wardrobe").open, "demo selection " + id);
    check(game.ui.loadingScreen.turtleAnimator.turtle.skinId === id, "loading selection");
  }
  game.ui.showLevelSelect([]);
  checkScene(".level-select-card");
  visible("#level-select-back-btn").click();
  game.ui.showRecords();
  checkScene(".records-card");
  visible("#records-back-btn").click();
  visible(".player summary").click();
  visible("#logout-btn");
  visible(".player summary").click();
  visible("#levels-btn");
  visible("#records-btn");
  visible('[data-menu-mode="endless"]').click();
  checkScene("#game-menu-card");
  check(get("#endless-mode-panel").offsetWidth, "Sprint panel is hidden");
  get('[data-menu-mode="story"]').click();
  visible("#continue-game-btn").click();
  check(getComputedStyle(get("#game-container")).backgroundImage.includes("forest.webp"), "board mat missing");
  check(game.turtle.skinId === "fener", "selected character lost on continue");
  visible("#menu-btn");
  visible("#sound-toggle").click();
  check(get("#sound-toggle").getAttribute("aria-pressed") === "false", "sound");
  visible("#hint-btn");
  const target = game.grid[game.tutorial.targetKey];
  const point = hexToPixel(target.q, target.r, game.hexRadius);
  const bounds = game.canvas.getBoundingClientRect();
  const clientX = bounds.left + bounds.width / 2 + point.x;
  const clientY = bounds.top + bounds.height / 2 + point.y + game.boardOffsetY;
  check(document.elementFromPoint(clientX, clientY) === game.canvas, "target covered");
  game.canvas.dispatchEvent(new PointerEvent("pointerdown", {clientX, clientY}));
  check(game.tutorial.step === 2 && get("#move-val").innerText === "1", "first turn");
  visible("#tutorial-next-btn").click();
  visible("#tutorial-next-btn").click();
  check(!game.tutorial.active, "tutorial");
  game.renderer.render({ grid: game.grid, hexRadius: game.hexRadius,
    turtle: game.turtle, particleSystem: game.particles });
  game.ui.showCompletion({ stars: 3, moves: 4, targetMoves: 5, minimumMoves: 4, timeSeconds: 10 });
  check(get("#star-result").querySelectorAll(".earned").length === 3, "reward");
  game.ui.hideCompletion();
  game.auth.getCurrentUsername = () => "test";
  game.ui.wardrobe.sync("test");
  game.progress.bestByLevel = {1:{stars:3},2:{stars:3},3:{stars:3},4:{stars:3}};
  game.ui.showCompletion({ mode:"story", stars:3, moves:4, targetMoves:5, minimumMoves:4, timeSeconds:10 });
  check(!get("#new-character").hidden, "no unlock at 12");
  get("#new-character").click();
  check(game.turtle.skinId === "gelincik", "reward selection");
  game.ui.hideCompletion();
  visible("#menu-btn").click();
  visible("#continue-game-btn");
}

test("Chrome exercises the felt menu, board and tutorial at six viewport sizes",
  { skip: !chrome && !process.env.GITHUB_ACTIONS, timeout: 90000 }, async () => {
    assert.ok(chrome, "Chrome is required on the Ubuntu CI runner");
    const { build, preview } = await import("vite");
    const temp = await mkdtemp(join(tmpdir(), "felt-check-"));
    const outDir = join(temp, "dist");
    const sizes = [[360, 640], [390, 844], [691, 1379], [768, 1024], [844, 390], [1440, 900]];
    let server;
    try {
      const config = { configFile: false, logLevel: "error", build: { outDir } };
      await build({ ...config, plugins: [{
        name: "felt-smoke-test",
        enforce: "pre",
        transform(code, id) {
          if (!id.endsWith("/src/main.js")) return;
          return code.replace("game.start();", `
            import { hexToPixel } from "./HexMath.js";
            window.addEventListener("load", () => {
              try {
                (${exercise})(game, hexToPixel);
                window.frameElement.dataset.result = "passed";
              } catch (error) {
                window.frameElement.dataset.result = error.message;
              }
            });
          `);
        }
      }] });
      await writeFile(join(outDir, "check.html"), sizes.map(([w,h]) =>
        `<iframe width="${w}" height="${h}" src="/"></iframe>`).join(""));
      server = await preview({ ...config, preview: { host: "127.0.0.1", port: 41237, open: false } });
      const { port } = server.httpServer.address();
      const flags = ["--headless", "--disable-gpu", "--no-first-run", "--disable-background-networking",
        "--user-data-dir=" + join(temp, "profile"), "--dump-dom"];
      if (process.env.GITHUB_ACTIONS) flags.push("--no-sandbox");
      const { stdout, stderr } = await promisify(execFile)(chrome, [...flags,
        `http://127.0.0.1:${port}/check.html`], { timeout: 50000 });
      assert.ok(stdout, stderr.slice(-1200));
      assert.equal(stdout.match(/data-result="passed"/g)?.length, sizes.length, stdout.slice(0, 1200));
    } finally {
      server?.httpServer.close();
      await rm(temp, { recursive: true, force: true });
    }
  });
