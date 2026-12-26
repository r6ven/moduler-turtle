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
  game.finishStartupLoading = () => {};
  game.start();
  game.ui.loadingScreen.turtleAnimator.stop();
  get("#loading-overlay").classList.remove("active");
  visible("#login-btn");
  visible("#register-btn");
  game.auth.hasCurrentUser = () => true;
  game.auth.getCurrentUsername = () => "test";
  game.openMenu();
  visible(".player summary").click();
  visible("#logout-btn");
  visible(".player summary").click();
  visible("#levels-btn");
  visible("#records-btn");
  visible('[data-menu-mode="endless"]').click();
  check(get("#endless-mode-panel").offsetWidth, "Sprint panel is hidden");
  get('[data-menu-mode="story"]').click();
  visible("#continue-game-btn").click();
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
  visible("#menu-btn").click();
  visible("#continue-game-btn");
}

test("Chrome exercises the felt menu, board and tutorial at four viewport sizes",
  { skip: !chrome && !process.env.GITHUB_ACTIONS, timeout: 90000 }, async () => {
    assert.ok(chrome, "Chrome is required on the Ubuntu CI runner");
    const { build, preview } = await import("vite");
    const temp = await mkdtemp(join(tmpdir(), "felt-check-"));
    const outDir = join(temp, "dist");
    const sizes = [[360, 640], [390, 844], [844, 390], [1440, 900]];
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
        "--user-data-dir=" + join(temp, "profile"), "--virtual-time-budget=2000", "--dump-dom"];
      if (process.env.GITHUB_ACTIONS) flags.push("--no-sandbox");
      const { stdout } = await promisify(execFile)(chrome, [...flags,
        `http://127.0.0.1:${port}/check.html`], { timeout: 50000 });
      assert.equal(stdout.match(/data-result="passed"/g)?.length, sizes.length, stdout.slice(0, 1200));
    } finally {
      server?.httpServer.close();
      await rm(temp, { recursive: true, force: true });
    }
  });
