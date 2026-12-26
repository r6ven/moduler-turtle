import { TurtleCollection, CHARACTERS } from "./TurtleCollection.js";
import { RendererTurtleMethods } from "./RendererTurtle.js";
import { turtleSheet } from "./TurtleRig.js";

export class TurtleWardrobe {
  constructor(progress, turtle, loader) {
    this.progress = progress;
    this.turtle = turtle;
    this.loader = loader;
    this.collection = new TurtleCollection();
    this.renderer = new RendererTurtleMethods();
    this.motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    this.dialog = document.getElementById("wardrobe");
    this.menu = document.getElementById("game-menu-card");
    this.heroes = [...document.querySelectorAll(".menu-turtle")];
    this.winner = document.querySelector(".winner");
    this.reward = document.getElementById("new-character");
    this.stars = document.getElementById("story-stars");
    this.openButton = document.getElementById("wardrobe-btn");
    this.frames = new WeakMap();

    this.options = CHARACTERS.map(item => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "turtle-choice";
      button.dataset.skin = item.id;
      const canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      const label = document.createElement("strong");
      label.textContent = item.name;
      const status = document.createElement("span");
      button.append(canvas, label, status);
      button.addEventListener("click", () => {
        if (!this.collection.choose(item.id)) return;
        this.applySelection();
        this.dialog.close();
      });
      document.getElementById("turtle-options").append(button);
      return { button, canvas, item, status };
    });

    this.openButton.addEventListener("click", () => {
      this.menu.querySelector(".player").open = false;
      this.sync(this.collection.owner);
      for (const { item, button, status } of this.options) {
        const selected = item.id === this.collection.selected;
        button.disabled = !this.collection.isOpen(item.id);
        button.setAttribute("aria-pressed", String(selected));
        status.textContent = button.disabled
          ? "★ " + item.stars + " · " + (item.stars - this.collection.stars) + " yıldız kaldı"
          : selected ? "✓ Seçili" : "Seç";
        turtleSheet(item.id);
      }
      document.getElementById("wardrobe-stars").textContent =
        "★ " + this.collection.stars + " hikâye yıldızı";
      document.getElementById("wardrobe-help").textContent = this.collection.owner === "demo"
        ? "Demo hesabında tüm kaplumbağalar açık."
        : "Her adanın en iyi yıldızları sayılır. Seçim yapınca yıldızların azalmaz.";
      this.dialog.showModal();
      this.draw(performance.now());
    });
    document.getElementById("wardrobe-close").addEventListener("click", () => this.dialog.close());
    this.reward.addEventListener("click", () => {
      if (!this.collection.choose(this.reward.dataset.skin)) return;
      this.applySelection();
      this.reward.textContent = "✓ " + this.reward.dataset.name + " seçildi";
      this.reward.disabled = true;
    });
  }

  sync(owner, reset = false) {
    this.collection.sync(owner, owner ? this.progress.getCompletedLevels() : [], reset);
    this.applySelection();
  }

  applySelection() {
    const { selected, stars } = this.collection;
    this.turtle.skinId = selected;
    this.loader.setCharacter(selected);
    this.stars.textContent = String(stars);
    this.menu.dataset.character = selected;
    this.openButton.title = CHARACTERS.find(item => item.id === selected).name;
  }

  showResult(result) {
    const item = result.mode === "story"
      ? this.collection.finishStory(this.progress.getCompletedLevels()) : null;
    this.reward.hidden = !item;
    this.stars.textContent = String(this.collection.stars);
    if (!item) return;
    this.reward.dataset.skin = item.id;
    this.reward.dataset.name = item.name;
    this.reward.textContent = item.name + " açıldı · Şimdi seç";
    this.reward.disabled = false;
    turtleSheet(item.id);
  }

  draw(timestamp) {
    this.renderer.reducedMotion = !!this.motion?.matches;
    if (this.dialog.open) {
      for (const { canvas, item } of this.options) this.paint(canvas, item.id, timestamp);
      return;
    }
    const selected = this.collection.selected;
    if (this.winner.clientWidth) {
      this.paint(this.winner, this.reward.hidden ? selected : this.reward.dataset.skin, timestamp);
      return;
    }
    for (const canvas of this.heroes) {
      if (canvas.clientWidth) this.paint(canvas, selected, timestamp);
    }
  }

  paint(canvas, id, timestamp) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.round(w * ratio), height = Math.round(h * ratio);
    const sheet = turtleSheet(id);
    const ready = !!sheet?.naturalWidth;
    const last = this.frames.get(canvas);
    if (last?.id === id && last.ready === ready && last.width === width && last.height === height &&
        last.reduced === this.renderer.reducedMotion &&
        (this.renderer.reducedMotion || timestamp - last.timestamp < 1000 / 30)) return;
    this.frames.set(canvas, { id, ready, width, height, timestamp, reduced: this.renderer.reducedMotion });
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2, height * 0.55);
    const scale = Math.min(width / 49, height / 46);
    ctx.scale(scale, scale);
    ctx.fillStyle = "#24110355";
    ctx.beginPath();
    ctx.ellipse(-2, 17.3, 17, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();
    const time = timestamp / 1000;
    this.renderer.drawGeometricTurtle(ctx, {
      skinId: id, animTime: time, motionBlend: 0,
      isCelebrating: () => false,
      getIdleFlipperWave: () => {
        const cycle = time % 6;
        return cycle < 1 ? Math.sin(cycle * Math.PI) * Math.sin(cycle * Math.PI * 2) : 0;
      }
    });
    ctx.restore();
  }
}
