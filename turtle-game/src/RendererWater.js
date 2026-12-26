import { DIR_NEIGHBORS, DIR_ANGLES, tileKey } from "./HexMath.js";

const full = Math.PI * 2;
const blue = ["#052b53", "#064789", "#0864ba", "#2588d6"];
const taupe = ["#503b32", "#73605b", "#91807c", "#ab9a92"];

export class RendererWaterMethods {
  getWaterLayers(wet, radius = 45) {
    const palette = wet ? blue : taupe;
    return [0.355, 0.325, 0.26, 0.145].map((width, i) => ({
      width: width * radius, color: palette[i]
    }));
  }

  drawWaterChannels(ctx, radius, tile, flow) {
    const key = tileKey(tile.q, tile.r);
    const age = this.waterFlowPhase - (this.flowStarts.get(key) ?? -1);
    const wet = flow.keys.has(key) && (this.reducedMotion || age >= 0);
    const channels = [];
    let mask = 0;
    tile.exits.forEach((open, index) => {
      if (!open) return;
      mask |= 1 << index;
      channels.push({ index, angle: DIR_ANGLES[index], length: radius * Math.sqrt(3) / 2 });
    });
    const curved = channels.length === 2;
    const paths = curved ? [this.getCurvedChannelGeometry(...channels)] : channels;
    const drawCord = (active) => {
      this.drawPatch(ctx, ["cord", mask, active, radius].join("/"), radius, (brush) => {
        const layers = this.getWaterLayers(active, radius);
        brush.save();
        brush.translate(0, radius * 0.04);
        this.drawCompoundChannelLayer(brush, channels, radius * 0.4, "#32190055", tile.endpoint);
        brush.restore();
        for (const { width, color } of layers) {
          this.drawCompoundChannelLayer(brush, channels, width, color, tile.endpoint);
        }
        for (const path of paths) this.knitCord(brush, path, radius, active);
      });
    };
    const mix = this.reducedMotion ? 1 : Math.min(1, Math.max(0, age * 7));
    if (!wet || mix < 1) drawCord(false);
    if (!wet) return;
    ctx.globalAlpha = mix;
    drawCord(true);
    if (this.reducedMotion) return;

    // Sample along the same centerline as the braid, in its local coordinates.
    paths.forEach((path, i) => {
      const end = channels[curved ? 1 : i];
      const neighbor = DIR_NEIGHBORS[(end.index + tile.rotation) % 6];
      const other = tileKey(tile.q + neighbor.q, tile.r + neighbor.r);
      const direction = this.getFlowDirection(key, other, flow.depths.get(key),
        flow.depths.get(other) ?? Infinity, flow.orders.get(key), flow.orders.get(other));
      const phase = (this.waterFlowPhase * (curved ? 0.92 : 1.72) + i * 0.33) % 1;
      const t = direction === 1 ? phase : 1 - phase;
      const point = this.sampleCord(path, t);
      ctx.save();
      ctx.translate(point.x, point.y);
      ctx.rotate(Math.atan2(point.tangentY, point.tangentX));
      ctx.scale(direction * radius, radius);
      ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.83 * mix;
      ctx.lineCap = "round";
      ctx.strokeStyle = "#c7faff";
      ctx.lineWidth = 0.031;
      ctx.beginPath();
      ctx.moveTo(-0.09, -0.073);
      ctx.quadraticCurveTo(0.13, 0, -0.09, 0.073);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-0.135, 0, 0.026, 0, full);
      ctx.fillStyle = "#a0f3ff";
      ctx.fill();
      ctx.restore();
    });
  }

  sampleCord(path, t) {
    if (path.start) return this.getCubicChannelSample(path, t);
    const tangentX = Math.cos(path.angle);
    const tangentY = Math.sin(path.angle);
    const distance = t * (path.length + 1);
    return { x: distance * tangentX, y: distance * tangentY, tangentX, tangentY };
  }

  knitCord(ctx, path, radius, wet) {
    const count = path.start ? 16 : 8;
    ctx.lineCap = "round";
    for (let i = 0; i <= count; i++) {
      const p = this.sampleCord(path, i / count);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.tangentY, p.tangentX));
      ctx.scale(radius, radius);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(1, side);
        ctx.translate(side * 0.022, 0);
        for (const [width, color, shift] of [
          [0.096, wet ? "#003775b0" : "#604c46b0", 0],
          [0.077, wet ? "#1475c3" : "#a2938c", -0.009],
          [0.022, wet ? "#69bcf0a6" : "#ebe2cea1", -0.032],
          [0.01, "#ffffff60", -0.009]
        ]) {
          ctx.beginPath();
          ctx.moveTo(-0.068 + shift, 0.12);
          ctx.quadraticCurveTo(0.014 + shift, 0.11, 0.044 + shift, 0.012);
          ctx.lineWidth = width;
          ctx.strokeStyle = color;
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  drawWaterPortal(ctx, radius, tile, celebrating) {
    const t = this.waterFlowPhase;
    ctx.save();
    ctx.scale(radius, radius);
    if (tile.source) {
      ctx.rotate(-t * 0.52);
      const pool = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 0.635);
      pool.addColorStop(0, "#81e6ee");
      pool.addColorStop(0.72, "#00aabb");
      pool.addColorStop(1, "#006f89b3");
      ctx.fillStyle = pool;
      ctx.beginPath();
      ctx.arc(0, 0, 0.635, 0, full);
      ctx.fill();
      for (let i = 0; i < 7; i++) {
        const a = i * 2.37;
        ctx.beginPath();
        ctx.arc(0, 0, 0.39 + i * 0.039 + 0.016 * Math.sin(t * 4 + a), a, a + 2.75);
        ctx.strokeStyle = i % 2 ? "#95f4f3" : "#fffef0ab";
        ctx.lineWidth = 0.022;
        ctx.stroke();
      }
    } else {
      const bloom = this.reducedMotion ? 0 : tile.flowerScale * 0.13;
      const size = 1 + bloom + (celebrating ? 0.055 * Math.sin(5 * t) : 0);
      ctx.scale(size, size);
      const petal = (x, y, w, h, angle, fill, stroke) => {
        ctx.beginPath();
        ctx.ellipse(x, y, w, h, angle, 0, full);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 0.022;
        ctx.stroke();
      };
      for (const sign of [-1, 1]) petal(sign * 0.39, 0.27, 0.115, 0.24, sign * 0.83, "#68781a", "#434910");
      ctx.rotate(0.055 * Math.sin(2.6 * t));
      for (let i = 0; i < 8; i++) {
        ctx.rotate(full / 8);
        petal(0, -0.256, 0.17, 0.24, 0.17, i % 2 ? "#ec1f20" : "#d80d14", "#970d12");
        petal(0.044, -0.34, 0.026, 0.11, 0.35, "#ff6445", "#fe5238");
      }
      petal(0, 0, 0.158, 0.158, 0, "#27100f", "#68080c");
      for (let i = 0; i < 7; i++) {
        ctx.rotate(full / 7);
        petal(0, -0.111, 0.014, 0.014, 0, "#ffc45d", "#fabc64");
      }
    }
    ctx.restore();
  }

  getFlowDirection(
    currentKey,
    neighborKey,
    currentDepth,
    neighborDepth,
    currentOrder = null,
    neighborOrder = null
  ) {
    if (
      Number.isFinite(currentOrder) &&
      Number.isFinite(neighborOrder) &&
      currentOrder !== neighborOrder
    ) {
      return neighborOrder > currentOrder ? 1 : -1;
    }

    if (neighborDepth > currentDepth) return 1;
    if (neighborDepth < currentDepth) return -1;

    return currentKey.localeCompare(neighborKey) < 0 ? 1 : -1;
  }

  drawCompoundChannelLayer(
    ctx,
    channels,
    width,
    color,
    portalCentered = false
  ) {
    const centerOverlap = portalCentered ? 0 : width * 0.42;

    ctx.save();
    ctx.beginPath();

    if (channels.length === 2) {
      this.appendCurvedChannelTurn(ctx, channels[0], channels[1], width);
    } else {
      channels.forEach((channel) => {
        this.appendWaterSegment(
          ctx,
          0,
          0,
          channel.length * Math.cos(channel.angle),
          channel.length * Math.sin(channel.angle),
          width,
          centerOverlap,
          0.8
        );
      });

      this.appendRoundedChannelJunction(ctx, channels, width);
    }

    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  appendCurvedChannelTurn(ctx, firstChannel, secondChannel, width) {
    const geometry = this.getCurvedChannelGeometry(
      firstChannel,
      secondChannel
    );
    const halfWidth = width * 0.5;
    const leftPoints = [];
    const rightPoints = [];
    const segmentCount = 18;

    for (let index = 0; index <= segmentCount; index += 1) {
      const t = index / segmentCount;
      const point = this.getCubicChannelSample(geometry, t);
      const normalX = -point.tangentY;
      const normalY = point.tangentX;

      leftPoints.push({
        x: point.x + normalX * halfWidth,
        y: point.y + normalY * halfWidth
      });
      rightPoints.push({
        x: point.x - normalX * halfWidth,
        y: point.y - normalY * halfWidth
      });
    }

    ctx.moveTo(leftPoints[0].x, leftPoints[0].y);
    leftPoints.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
    rightPoints.reverse().forEach((point) => ctx.lineTo(point.x, point.y));
    ctx.closePath();
  }

  getCurvedChannelGeometry(firstChannel, secondChannel) {
    // Extend past the clipping edge and force radial endpoint tangents.
    // Neighboring hexes therefore expose identical rectangular mouths.
    const boundaryOverlap = 1.4;
    const firstLength = firstChannel.length + boundaryOverlap;
    const secondLength = secondChannel.length + boundaryOverlap;
    const firstAxis = {
      x: Math.cos(firstChannel.angle),
      y: Math.sin(firstChannel.angle)
    };
    const secondAxis = {
      x: Math.cos(secondChannel.angle),
      y: Math.sin(secondChannel.angle)
    };
    const handleLength =
      Math.min(firstChannel.length, secondChannel.length) * 0.82;
    const start = {
      x: firstAxis.x * firstLength,
      y: firstAxis.y * firstLength
    };
    const end = {
      x: secondAxis.x * secondLength,
      y: secondAxis.y * secondLength
    };

    return {
      start,
      end,
      firstControl: {
        x: start.x - firstAxis.x * handleLength,
        y: start.y - firstAxis.y * handleLength
      },
      secondControl: {
        x: end.x - secondAxis.x * handleLength,
        y: end.y - secondAxis.y * handleLength
      }
    };
  }

  getCubicChannelSample(geometry, t) {
    const inverse = 1 - t;
    const inverseSquared = inverse * inverse;
    const tSquared = t * t;
    const { start, end, firstControl, secondControl } = geometry;
    const x =
      inverseSquared * inverse * start.x +
      3 * inverseSquared * t * firstControl.x +
      3 * inverse * tSquared * secondControl.x +
      tSquared * t * end.x;
    const y =
      inverseSquared * inverse * start.y +
      3 * inverseSquared * t * firstControl.y +
      3 * inverse * tSquared * secondControl.y +
      tSquared * t * end.y;
    const tangentX =
      3 * inverseSquared * (firstControl.x - start.x) +
      6 * inverse * t * (secondControl.x - firstControl.x) +
      3 * tSquared * (end.x - secondControl.x);
    const tangentY =
      3 * inverseSquared * (firstControl.y - start.y) +
      6 * inverse * t * (secondControl.y - firstControl.y) +
      3 * tSquared * (end.y - secondControl.y);
    const tangentLength = Math.max(0.001, Math.hypot(tangentX, tangentY));

    return {
      x,
      y,
      tangentX: tangentX / tangentLength,
      tangentY: tangentY / tangentLength
    };
  }

  appendRoundedChannelJunction(ctx, channels, width) {
    if (channels.length === 0) return;

    let rotation = channels[0].angle;

    if (channels.length === 2) {
      const vectorX = Math.cos(channels[0].angle) + Math.cos(channels[1].angle);
      const vectorY = Math.sin(channels[0].angle) + Math.sin(channels[1].angle);

      if (Math.hypot(vectorX, vectorY) > 0.001) {
        rotation = Math.atan2(vectorY, vectorX);
      }
    }

    const majorRadius = width * (channels.length === 2 ? 0.56 : 0.53);
    const minorRadius = width * 0.5;

    ctx.moveTo(
      Math.cos(rotation) * majorRadius,
      Math.sin(rotation) * majorRadius
    );
    ctx.ellipse(
      0,
      0,
      majorRadius,
      minorRadius,
      rotation,
      0,
      Math.PI * 2
    );
    ctx.closePath();
  }

  appendWaterSegment(
    ctx,
    startX,
    startY,
    endX,
    endY,
    width,
    startExtension = 0,
    endExtension = 0
  ) {
    const deltaX = endX - startX;
    const deltaY = endY - startY;
    const length = Math.hypot(deltaX, deltaY);

    if (length < 0.001) return;

    const axisX = deltaX / length;
    const axisY = deltaY / length;
    const normalX = -axisY;
    const normalY = axisX;
    const halfWidth = width * 0.5;
    const extendedStartX = startX - axisX * startExtension;
    const extendedStartY = startY - axisY * startExtension;
    const extendedEndX = endX + axisX * endExtension;
    const extendedEndY = endY + axisY * endExtension;

    ctx.moveTo(
      extendedStartX + normalX * halfWidth,
      extendedStartY + normalY * halfWidth
    );
    ctx.lineTo(
      extendedEndX + normalX * halfWidth,
      extendedEndY + normalY * halfWidth
    );
    ctx.lineTo(
      extendedEndX - normalX * halfWidth,
      extendedEndY - normalY * halfWidth
    );
    ctx.lineTo(
      extendedStartX - normalX * halfWidth,
      extendedStartY - normalY * halfWidth
    );
    ctx.closePath();
  }
  drawWaterPortalThroat(ctx, tile, connected) {
    const exitIndex = tile.exits.findIndex(Boolean);

    if (exitIndex < 0) return;

    const angle =
      (exitIndex - 1) * Math.PI / 3 + tile.visualRotation * Math.PI / 3;
    const throatLength = 15;

    this.getWaterLayers(connected).forEach((layer) => {
      ctx.beginPath();
      this.appendWaterSegment(
        ctx,
        0,
        0,
        Math.cos(angle) * throatLength,
        Math.sin(angle) * throatLength,
        layer.width,
        0,
        1.2
      );
      ctx.fillStyle = layer.color;
      ctx.fill();
    });
  }

}
