import { CONFIG } from "./config.js";
import { DIR_NEIGHBORS, hexToPixel, tileKey } from "./HexMath.js";
import { PuzzleValidator } from "./PuzzleValidator.js";
import { RendererSceneryMethods } from "./RendererScenery.js";
import { RendererTurtleMethods } from "./RendererTurtle.js";
import { RendererWaterMethods } from "./RendererWater.js";
import { applyRendererMixins } from "./RendererMixin.js";

export class Renderer {
  constructor(canvas, ctx) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.waterFlowPhase = 0;
    this.lastFrameTime = performance.now();
    this.tileSurfaceCache = new Map();
    this.motionPreference = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
    this.flowStarts = new Map();
    this.landmarkImages = this.createLandmarkImages();
    this.quality = CONFIG.performance.profiles.high;
    this.logicalWidth = canvas.width || 1;
    this.logicalHeight = canvas.height || 1;
    this.pixelRatio = 1;
    this.boardOffsetY = 0;
    this.tileLayoutCache = {
      grid: null,
      radius: 0,
      tiles: []
    };
    this.connectionCache = {
      grid: null,
      dirty: true,
      keys: new Set(),
      depths: new Map(),
      orders: new Map()
    };
  }

  setQuality(profile) {
    this.quality = profile || CONFIG.performance.profiles.high;
  }

  createLandmarkImages() {
    if (typeof Image === "undefined") return {};

    const sources = {
      cream: "/felt/cream.webp",
      moss: "/felt/moss.webp"
    };

    return Object.fromEntries(
      Object.entries(sources).map(([name, source]) => {
        const image = new Image();
        image.decoding = "async";
        image.onload = () => this.tileSurfaceCache.clear();
        image.src = source;
        return [name, image];
      })
    );
  }

  setViewport(width, height, pixelRatio = 1, boardOffsetY = 0) {
    const nextRatio = Math.max(1, Number(pixelRatio) || 1);
    const ratioChanged = Math.abs(nextRatio - this.pixelRatio) > 0.001;

    this.logicalWidth = Math.max(1, Number(width) || 1);
    this.logicalHeight = Math.max(1, Number(height) || 1);
    this.pixelRatio = nextRatio;
    this.boardOffsetY = Number(boardOffsetY) || 0;

    if (ratioChanged) {
      this.tileSurfaceCache.clear();
    }
  }

  resetClock(timestamp = performance.now()) {
    this.lastFrameTime = timestamp;
  }

  invalidateConnections() {
    this.connectionCache.dirty = true;
  }

  invalidateGrid() {
    this.tileLayoutCache.grid = null;
    this.tileLayoutCache.tiles = [];
    this.connectionCache.grid = null;
    this.connectionCache.dirty = true;
    this.tileSurfaceCache.clear();
  }

  render({
    grid,
    turtle,
    particleSystem,
    hexRadius,
    victoryTourActive = false
  }) {
    const ctx = this.ctx;
    const now = performance.now();
    const deltaMs = Math.min(50, Math.max(4, now - this.lastFrameTime));

    this.lastFrameTime = now;
    this.reducedMotion = this.motionPreference?.matches;
    this.waterFlowPhase = this.reducedMotion ? 0 : this.waterFlowPhase + deltaMs * 0.001;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    ctx.save();
    ctx.scale(this.pixelRatio, this.pixelRatio);
    ctx.translate(
      this.logicalWidth / 2,
      this.logicalHeight / 2 + this.boardOffsetY
    );

    const flowState = this.getFlowState(grid);
    const tiles = this.getTileLayout(grid, hexRadius);
    const stableTiles = [];
    const liftedTiles = [];

    tiles.forEach((entry) => {
      entry.tile.updateAnimation(deltaMs);
      entry.liftWave = entry.tile.getLiftWave();

      if (entry.liftWave > 0.001) {
        liftedTiles.push(entry);
        return;
      }

      stableTiles.push(entry);
    });

    liftedTiles.sort((a, b) => a.liftWave - b.liftWave);

    for (const entry of [...stableTiles, ...liftedTiles]) {
      this.drawPatchTile(ctx, entry, hexRadius, flowState, victoryTourActive);
    }

    this.drawTurtle(ctx, turtle, hexRadius, flowState);
    particleSystem.draw(ctx);
    // Fixed signs remain legible above the moving character and water.
    tiles.forEach((entry) => this.drawBoardSign(ctx, entry, hexRadius));

    ctx.restore();


  }

  drawBoardSign(ctx, { tile, x, y }, radius) {
    if (!tile.tutorialTarget) return;
    ctx.save();
    ctx.translate(x, y);
    if (tile.tutorialTarget) {
      ctx.strokeStyle = "#fff8e8";
      ctx.lineWidth = 5;
      this.drawHexShape(ctx, radius * 0.94);
      ctx.stroke();
      ctx.strokeStyle = "#83381b";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.translate(0, -radius * 0.42);
      ctx.beginPath();
      ctx.moveTo(-7, -19);
      ctx.lineTo(7, -19);
      ctx.lineTo(7, -9);
      ctx.lineTo(13, -9);
      ctx.lineTo(0, 4);
      ctx.lineTo(-13, -9);
      ctx.lineTo(-7, -9);
      ctx.closePath();
      ctx.fillStyle = "#83381b";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#fff8e8";
      ctx.stroke();
      ctx.fill();
    }
    ctx.restore();
  }

  getTileLayout(grid, hexRadius) {
    if (
      this.tileLayoutCache.grid === grid &&
      this.tileLayoutCache.radius === hexRadius
    ) {
      return this.tileLayoutCache.tiles;
    }

    const tiles = Object.values(grid).map((tile) => {
      const pos = hexToPixel(tile.q, tile.r, hexRadius);

      return {
        tile,
        x: pos.x,
        y: pos.y,
        liftWave: 0
      };
    });

    this.tileLayoutCache = {
      grid,
      radius: hexRadius,
      tiles
    };

    return tiles;
  }

  getFlowState(grid) {
    if (
      this.connectionCache.grid === grid &&
      !this.connectionCache.dirty
    ) {
      return this.connectionCache;
    }

    if (this.connectionCache.grid !== grid) {
      this.tileSurfaceCache.clear();
    }

    const keys = PuzzleValidator.calculateConnectedKeys(grid);
    const depths = this.calculateFlowDepths(grid, keys);
    const traversalOrders = new Map(
      Array.from(depths.keys()).map((key, index) => [key, index])
    );
    const orders = new Map(
      Array.from(keys).map((key) => {
        const victoryIndex = Number(grid[key]?.victoryIndex);
        const order = Number.isFinite(victoryIndex) && victoryIndex >= 0
          ? victoryIndex
          : traversalOrders.get(key);

        return [key, order];
      })
    );

    // Flow advances in graph order. Never replay old pulses on a new map.
    const sameGrid = this.connectionCache.grid === grid;
    const starts = new Map();
    let first = Infinity;
    for (const key of keys) {
      if (!this.connectionCache.keys.has(key)) first = Math.min(first, depths.get(key));
    }
    for (const key of keys) {
      if (!sameGrid || this.reducedMotion) continue;
      if (!this.connectionCache.keys.has(key)) {
        starts.set(key, this.waterFlowPhase + 0.09 + Math.min(0.5, (depths.get(key) - first) * 0.052));
      } else if (this.flowStarts.has(key)) {
        starts.set(key, this.flowStarts.get(key));
      }
    }
    this.flowStarts = starts;

    this.connectionCache = {
      grid,
      dirty: false,
      keys,
      depths,
      orders
    };

    return this.connectionCache;
  }

  calculateFlowDepths(grid, connectedKeys) {
    const sourceKey = tileKey(0, 0);
    const depths = new Map();

    if (!connectedKeys.has(sourceKey) || !grid[sourceKey]?.active) {
      return depths;
    }

    const queue = [sourceKey];
    let queueIndex = 0;

    depths.set(sourceKey, 0);

    while (queueIndex < queue.length) {
      const currentKey = queue[queueIndex];
      const tile = grid[currentKey];
      const currentDepth = depths.get(currentKey);
      const exits = tile.getActualExits();

      queueIndex += 1;

      for (let dirIndex = 0; dirIndex < 6; dirIndex += 1) {
        if (!exits[dirIndex]) continue;
        if (!PuzzleValidator.isExitMatched(tile, dirIndex, grid)) continue;

        const dir = DIR_NEIGHBORS[dirIndex];
        const neighborKey = tileKey(tile.q + dir.q, tile.r + dir.r);

        if (!connectedKeys.has(neighborKey) || depths.has(neighborKey)) {
          continue;
        }

        depths.set(neighborKey, currentDepth + 1);
        queue.push(neighborKey);
      }
    }

    return depths;
  }

  getHexRenderState({ tile }, radius) {
    const wave = this.reducedMotion ? 0 : tile.getLiftWave();
    const lift = radius * 0.15 * wave;
    const scale = 1 + wave * 0.055;
    const progress = tile.actionProgress;
    // Keep the logical rotation and input cooldown in Tile untouched.
    const turn = this.reducedMotion ? tile.rotation : tile.visualRotation
      - wave * 0.17 * Math.cos(Math.PI * progress);
    return { lift, scale, angle: turn * Math.PI / 3 };
  }

  drawPatchTile(ctx, entry, radius, flowState, victoryTourActive) {
    const { tile, x, y } = entry;
    const { lift, scale, angle } = this.getHexRenderState(entry, radius);
    ctx.save();
    ctx.translate(x, y);
    if (lift > 0) {
      this.drawHexShape(ctx, radius * 1.04);
      ctx.fillStyle = "#29140964";
      ctx.fill();
    }
    ctx.translate(0, -lift);
    ctx.scale(scale, scale);
    ctx.save();
    ctx.rotate(angle);
    this.drawTileSurface(ctx, radius, tile);
    if (tile.active) {
      this.drawHexShape(ctx, radius + 0.28);
      ctx.clip();
      this.drawWaterChannels(ctx, radius, tile, flowState);
    }
    ctx.restore();
    if (tile.source || tile.sink) {
      this.drawWaterPortal(ctx, radius, tile, victoryTourActive);
    }
    const glow = Math.max(tile.hintGlow, this.reducedMotion ? 0 : tile.settleGlow * 0.62);
    if (glow > 0) {
      ctx.rotate(angle);
      this.drawHexShape(ctx, radius * 0.94);
      ctx.globalAlpha = Math.min(1, glow * 1.6);
      ctx.strokeStyle = tile.hintGlow ? "#ffac0e" : "#fff6ce";
      ctx.lineWidth = radius * 0.075;
      ctx.stroke();
    }
    ctx.restore();
  }
}

applyRendererMixins(Renderer, RendererSceneryMethods, RendererWaterMethods, RendererTurtleMethods);
