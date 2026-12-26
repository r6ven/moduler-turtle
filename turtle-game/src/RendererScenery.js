import { CONFIG } from "./config.js";

export class RendererSceneryMethods {
  drawLanternVictoryGlow(ctx, layout, radius) {
    const wave = 0.5 + Math.sin(this.waterFlowPhase * 5.4) * 0.5;
    const flicker = 0.82 + Math.sin(this.waterFlowPhase * 13.7) * 0.18;
    const intensity = (0.18 + wave * 0.48) * flicker;
    const glowX = layout.x;
    const glowY = layout.y - layout.size * 0.46;
    const glowRadius = radius * (0.22 + wave * 0.12);
    const glow = ctx.createRadialGradient(
      glowX,
      glowY,
      0,
      glowX,
      glowY,
      glowRadius
    );

    glow.addColorStop(0, `rgba(255, 226, 120, ${intensity})`);
    glow.addColorStop(0.42, `rgba(255, 169, 62, ${intensity * 0.48})`);
    glow.addColorStop(1, "rgba(255, 142, 39, 0)");

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(glowX, glowY, glowRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  getLandmarkLayout(tile, radius) {
    return { x: 0, y: radius * .36, size: radius * .96, anchorRatio: .91 };
  }

  drawLandmarkSprite(
    ctx,
    name,
    size,
    offsetX = 0,
    offsetY = 0,
    anchorRatio = 0.5
  ) {
    const image = this.landmarkImages[name];

    if (!image?.complete || image.naturalWidth <= 0) return;

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.filter = "saturate(1.08) contrast(1.045)";
    ctx.drawImage(image, -size / 2, -size * anchorRatio, size, size);
    ctx.restore();
  }

  drawTileSurface(ctx, radius, tile, connected) {
    const surface = this.getTileSurface(radius, tile, connected);
    const logicalSize = surface.logicalSize || surface.width / this.pixelRatio;

    ctx.drawImage(
      surface,
      -logicalSize / 2,
      -logicalSize / 2,
      logicalSize,
      logicalSize
    );
  }

  getTileSurface(radius, tile, connected) {
    const state = !tile.active
      ? "inactive"
      : tile.flowerBloomed
        ? "solved"
        : connected
          ? "connected"
          : "active";
    const cacheKey = [
      Math.round(radius * 10),
      state,
      Math.round(this.pixelRatio * 100),
      tile.decorSeed,
      tile.landmark || "none",
      tile.q,
      tile.r
    ].join(":");

    if (this.tileSurfaceCache.has(cacheKey)) {
      return this.tileSurfaceCache.get(cacheKey);
    }

    const padding = 5;
    const size = Math.ceil((radius + padding) * 2);
    const pixelSize = Math.max(1, Math.ceil(size * this.pixelRatio));
    const surface = document.createElement("canvas");
    const surfaceCtx = surface.getContext("2d");

    surface.width = pixelSize;
    surface.height = pixelSize;
    surface.logicalSize = size;

    surfaceCtx.imageSmoothingEnabled = true;
    surfaceCtx.imageSmoothingQuality = "high";
    surfaceCtx.scale(this.pixelRatio, this.pixelRatio);
    surfaceCtx.translate(size / 2, size / 2);
    this.paintTileSurface(surfaceCtx, radius, tile, connected);
    this.tileSurfaceCache.set(cacheKey, surface);

    return surface;
  }

  // Only the face is inset. Water still reaches the shared mathematical edge.
  lagoonFace(ctx, radius, y, paint) {
    const corner = radius * .18;
    const dx = Math.sqrt(3) * radius / 2;
    const points = [[0,-radius],[dx,-radius/2],[dx,radius/2],
      [0,radius],[-dx,radius/2],[-dx,-radius/2]];
    ctx.beginPath();
    ctx.moveTo(-dx / 2, y - .75 * radius);
    for (let i = 0; i < 6; i++) {
      const [x0, y0] = points[i];
      const [x1, y1] = points[(i + 1) % 6];
      const [xp, yp] = points[(i + 5) % 6];
      const f = corner / radius;
      ctx.lineTo(x0 + f * (xp - x0), y + y0 + f * (yp - y0));
      ctx.quadraticCurveTo(x0, y + y0, x0 + f * (x1 - x0), y + y0 + f * (y1 - y0));
    }
    ctx.closePath();
    ctx.fillStyle = paint;
    ctx.fill();
  }

  paintTileSurface(ctx, radius, tile, connected) {
    const c = CONFIG.colors;
    const random = this.createSeededRandom(this.getTileSeed(tile));
    if (!tile.active) {
      this.paintShallows(ctx, radius, tile, random);
      return;
    }

    const solved = tile.flowerBloomed;
    const r = radius - 1.15;
    const depth = Math.min(4, radius * .095);
    const face = ctx.createLinearGradient(-r * .5, -r, r * .28, r);
    face.addColorStop(0, solved ? c.solvedTileTop : c.activeTileTop);
    face.addColorStop(.67, solved ? c.activeSolvedTile : c.activeTile);
    face.addColorStop(1, solved ? c.solvedTileBottom : c.activeTileBottom);
    this.lagoonFace(ctx, r, depth + 1, c.tileShadow);
    this.lagoonFace(ctx, r, depth, solved ? c.solvedTileSide : c.tileSide);
    this.lagoonFace(ctx, r, 0, face);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = solved ? c.solvedStroke : c.idleStroke;
    ctx.stroke();
    this.lagoonFace(ctx, r - 1.6, -.25, face);
    ctx.strokeStyle = connected ? "#edffdb" : "#ffffe4";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // A few flecks on the sand, leaving the centre free for turns and forks.
    for (let i = 0; i < 11; i++) {
      const a = random() * Math.PI * 2;
      const d = (.47 + random() * .23) * r;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d, Math.sin(a) * d, .5 + random() * .9, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 ? "#fffde4bc" : "#b3762536";
      ctx.fill();
    }
  }

  paintShallows(ctx, radius, tile, random) {
    ctx.save();
    ctx.scale(radius, radius);
    const islet = Boolean(tile.landmark);
    const oval = (x, y, w, h, fill) => {
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    };
    if (islet) {
      oval(0, .11, .76, .64, "#06668755");
      oval(0, .04, .72, .61, "#d7ffffd6");
      oval(0, .02, .64, .54, "#df9243");
      oval(0, -.04, .63, .52, "#ffe796");
      oval(-.1, -.13, .49, .37, "#fff1b8");
      if (tile.landmark === "shrub") {
        ctx.rotate(random() * Math.PI * 2);
        ctx.scale(.83 + random() * .23, .94);
        for (let i = 0; i < 8; i++) {
          ctx.rotate(Math.PI / 4);
          const size = .43 + random() * .23;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(-.27, -.32, 0, -size);
          ctx.quadraticCurveTo(.24, -.32, 0, 0);
          const green = ctx.createLinearGradient(-.12, 0, .12, 0);
          green.addColorStop(0, "#c5ed39");
          green.addColorStop(.49, "#69cb33");
          green.addColorStop(.5, "#22a958");
          green.addColorStop(1, "#007e67");
          ctx.fillStyle = green;
          ctx.fill();
        }
        for (let i = 0; i < 5; i++) {
          ctx.rotate(Math.PI * .4);
          oval(0, -.1, .086, .12, "#ff564b");
        }
        oval(0, 0, .068, .068, "#ffec71");
      }
    } else if (random() < .48) {
      ctx.translate(random() * .5 - .25, random() * .6 - .3);
      ctx.rotate(random() * .46 - .23);
      oval(0, 0, .12, .018, "#e8ffff99");
      oval(.21, -.08, .044, .015, "#f1fffeaa");
    }
    ctx.restore();
  }

  getTileSeed(tile) {
    return tile.decorSeed ?? Math.abs(tile.q * 37 + tile.r * 61 + 17);
  }

  createSeededRandom(seed) {
    let state = seed >>> 0;

    return () => {
      state = (state + 0x6d2b79f5) >>> 0;

      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  drawFlower(ctx, tile) {
    if (tile.source || tile.sink || tile.flowerScale <= 0.01) return;

    const flowerPulse = .78 + Math.sin(tile.pulsePhase * 2) * .035;
    const variant = this.getTileSeed(tile) % 3;

    ctx.save();
    ctx.rotate(tile.visualRotation * Math.PI / 3);
    ctx.scale(tile.flowerScale * flowerPulse, tile.flowerScale * flowerPulse);

    if (variant === 1) {
      this.drawCenterLotus(ctx, tile);
    } else if (variant === 2) {
      this.drawCenterStarFlower(ctx, tile);
    } else {
      this.drawCenterDaisy(ctx, tile);
    }

    ctx.restore();
  }

  drawCenterDaisy(ctx, tile) {
    const blush = ctx.createRadialGradient(0, 0, 3, 0, 0, 13);
    blush.addColorStop(0, "#de3353");
    blush.addColorStop(.65, CONFIG.colors.flowerPetal);
    blush.addColorStop(1, "#ffb783");
    ctx.fillStyle = blush;

    for (let i = 0; i < 5; i += 1) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(0, -6, 4, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    this.drawFlowerCenter(ctx, tile, tile.endpoint ? 5 : 4);
  }

  drawCenterLotus(ctx, tile) {
    const pink = ctx.createRadialGradient(0, 0, 2, 0, 0, 12);
    pink.addColorStop(0, "#ed3966");
    pink.addColorStop(.7, CONFIG.colors.wildflowerLavender);
    pink.addColorStop(1, "#fff5d5");
    ctx.fillStyle = pink;

    for (let i = 0; i < 6; i += 1) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 6);
      ctx.beginPath();
      ctx.ellipse(0, -5.4, 3.2, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = "rgba(255, 255, 255, 0.42)";

    for (let i = 0; i < 3; i += 1) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 3 + Math.PI / 6);
      ctx.beginPath();
      ctx.ellipse(0, -3.7, 2.2, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    this.drawFlowerCenter(ctx, tile, tile.endpoint ? 4.7 : 3.7);
  }

  drawCenterStarFlower(ctx, tile) {
    const pointCount = 8;

    ctx.fillStyle = CONFIG.colors.wildflowerPink;
    ctx.beginPath();

    for (let i = 0; i < pointCount * 2; i += 1) {
      const radius = i % 2 === 0 ? 8.2 : 3.6;
      const angle = -Math.PI / 2 + (i * Math.PI) / pointCount;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;

      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.48)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    this.drawFlowerCenter(ctx, tile, tile.endpoint ? 4.6 : 3.6);
  }

  drawFlowerCenter(ctx, tile, radius) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = tile.endpoint
      ? CONFIG.colors.endpointCenter
      : CONFIG.colors.flowerCenter;
    ctx.fill();
  }
}
