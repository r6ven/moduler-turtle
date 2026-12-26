// A tile and its yarn are cached separately. Only the highlighted stitches
// and the tile transform need to change on a normal frame.
export class RendererSceneryMethods {
  drawPatch(ctx, key, radius, paint) {
    const size = radius * 2.4;
    let patch = this.tileSurfaceCache.get(key);
    if (!patch) {
      patch = document.createElement("canvas");
      patch.width = patch.height = Math.ceil(size * this.pixelRatio);
      const brush = patch.getContext("2d");
      brush.translate(patch.width / 2, patch.height / 2);
      brush.scale(patch.width / size, patch.height / size);
      paint(brush);
      this.tileSurfaceCache.set(key, patch);
    }
    ctx.drawImage(patch, -size / 2, -size / 2, size, size);
  }

  drawTileSurface(ctx, radius, tile) {
    const moss = (tile.q + Math.floor(tile.r / 2)) % 2 !== 0;
    const material = tile.source ? "spring" : moss ? "moss" : "cream";
    const variant = Math.abs(tile.q * 3 + tile.r * 7) % 4;
    this.drawPatch(ctx, [material, variant, radius, !!tile.landmark].join("/"), radius, (brush) => {
      const spring = tile.source;
      const image = this.landmarkImages[moss || spring ? "moss" : "cream"];
      const side = radius * 0.985;
      brush.save();
      brush.translate(0, radius * 0.052);
      this.drawHexShape(brush, side);
      brush.shadowColor = "#180e06bb";
      brush.shadowBlur = radius * this.pixelRatio * 0.066;
      brush.shadowOffsetY = radius * this.pixelRatio * 0.04;
      brush.fillStyle = spring ? "#0a5663" : moss ? "#7a6c2d" : "#956332";
      brush.fill();
      brush.restore();

      this.drawHexShape(brush, side);
      brush.clip();
      brush.fillStyle = spring ? "#14acc0" : moss ? "#d6d886" : "#ffe6b3";
      brush.fill();
      if (image?.width && image.complete !== false) {
        brush.save();
        brush.globalAlpha = spring ? 0.21 : moss ? 0.64 : 0.9;
        brush.rotate(variant * Math.PI / 2);
        brush.drawImage(image, -radius, -radius, 2 * radius, 2 * radius);
        brush.restore();
      }
      const light = brush.createLinearGradient(0, -radius, radius * 0.25, radius);
      light.addColorStop(0, "#fffddd77");
      light.addColorStop(0.45, "#fffae914");
      light.addColorStop(1, "#53250348");
      brush.fillStyle = light;
      brush.fill();
      for (let i = 1; i <= 6; i++) {
        brush.strokeStyle = "rgba(68,36,6," + (0.018 * i) + ")";
        brush.lineWidth = radius * (0.26 - i * 0.038);
        brush.stroke();
      }
      brush.translate(0, radius * 0.021);
      this.drawHexShape(brush, side * 0.962);
      brush.strokeStyle = "#fffde799";
      brush.lineWidth = radius * 0.027;
      brush.stroke();

      if (tile.landmark) {
        brush.rotate(variant * 0.8 - 1.2);
        for (const sign of [-1, 1]) {
          brush.beginPath();
          brush.ellipse(sign * radius * 0.13, 0, radius * 0.11, radius * 0.23, sign * 0.7, 0, 2 * Math.PI);
          brush.fillStyle = sign < 0 ? "#7c812d" : "#5b6e22";
          brush.fill();
          brush.strokeStyle = "#adab4b";
          brush.stroke();
        }
      }
    });
  }

  drawHexShape(ctx, radius) {
    const corner = 0.14;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 - Math.PI / 6;
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * radius;
      const dx = -y * 0.866 * corner;
      const dy = x * 0.866 * corner;
      const u = x * (1 - corner / 2);
      const v = y * (1 - corner / 2);
      if (i === 0) ctx.moveTo(u - dx, v - dy);
      else ctx.lineTo(u - dx, v - dy);
      ctx.quadraticCurveTo(x, y, u + dx, v + dy);
    }
    ctx.closePath();
  }
}
