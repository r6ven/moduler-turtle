import { drawRig, turtlePose, turtleSheet } from "./TurtleRig.js";
import { pixelToHex, tileKey } from "./HexMath.js";

const circle = Math.PI * 2;

// Radial shading, short edge fibres and a single strand around each seam.
function plush(ctx, x, y, width, height, light, base, dark, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(width, height);
  const shade = ctx.createRadialGradient(-0.28, -0.39, 0.04, -0.12, -0.2, 1.14);
  shade.addColorStop(0, light);
  shade.addColorStop(0.72, base);
  shade.addColorStop(1, dark);
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, circle);
  ctx.fill();
  ctx.lineWidth = 0.045;
  ctx.strokeStyle = dark;
  ctx.stroke();
  ctx.beginPath();
  for (let i = 1; i <= 36; i++) {
    const a = i * 2.4;
    const distance = 1 - (i % 7) * 0.095;
    const u = Math.cos(a) * distance;
    const v = Math.sin(a) * distance;
    ctx.moveTo(u, v);
    ctx.lineTo(u + v * 0.1 + 0.04, v - u * 0.15 - 0.072);
  }
  ctx.strokeStyle = "#fff6e34d";
  ctx.stroke();
  ctx.restore();
}

const wool = ["#fff6d8", "#efbf7b", "#935026"];
const scarf = ["#ffdb3a", "#f49a06", "#a14204"];

export class RendererTurtleMethods {
  getTurtleFlowStatus(turtle, hexRadius, flowState) {
    if (!flowState) return true;
    const current = pixelToHex(turtle.x, turtle.y, hexRadius);
    return flowState.keys.has(tileKey(current.q, current.r));
  }

  drawTurtle(ctx, turtle, hexRadius, flowState) {
    const pose = turtlePose(turtle, this.reducedMotion);
    const jump = pose.bounce * 5;
    const scale = hexRadius / 39;
    const direction = Math.cos(turtle.angle) < 0 ? -1 : 1;
    if (!this.reducedMotion && this.getTurtleFlowStatus(turtle, hexRadius, flowState)) {
      ctx.save();
      ctx.lineWidth = scale;
      ctx.strokeStyle = "#ceffff";
      for (let i = 0; i < turtle.wakeTrail.length; i += this.quality.wakeTrailStep * 2) {
        const p = turtle.wakeTrail[i];
        ctx.globalAlpha = p.life * 0.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, (1 - p.life) * 6 * scale, 0, circle);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.save();
    ctx.translate(turtle.x, turtle.y);
    ctx.scale(direction * scale, scale);
    ctx.fillStyle = "#24140960";
    ctx.beginPath();
    ctx.ellipse(0, 10, 20 - jump, 6, 0, 0, circle);
    ctx.fill();
    if (!this.reducedMotion) {
      ctx.rotate(direction * 0.25 * Math.sin(turtle.angle) * turtle.motionBlend);
    }
    this.drawGeometricTurtle(ctx, turtle, pose);
    ctx.restore();
  }

  drawGeometricTurtle(ctx, turtle, pose = turtlePose(turtle, this.reducedMotion)) {
    const id = turtle.skinId || "palamut";
    const sheet = turtleSheet(id);
    if (sheet?.complete && sheet.naturalWidth) {
      ctx.save();
      ctx.scale(0.46, 0.46);
      ctx.translate(-1, 2);
      drawRig(ctx, id, sheet, pose);
      ctx.restore();
      return;
    }
    // A small procedural fallback remains playable while a sheet downloads.
    this.drawFallbackTurtle(ctx, turtle);
  }

  drawFallbackTurtle(ctx, turtle) {
    const t = this.reducedMotion ? 0 : turtle.animTime;
    const motion = this.reducedMotion ? 0 : turtle.motionBlend;
    const stride = Math.sin(10 * t) * motion;
    const breath = Math.sin(2.8 * t);
    const blink = t % 4.7 > 4.54;
    ctx.save();
    ctx.lineCap = "round";
    const leg = (x, side, far) => {
      const step = (far ? -1 : 1) * side * stride;
      plush(ctx, x + step * 3, (far ? 6 : 9) - Math.max(0, step * 3),
        4.5, 6, ...wool, step * 0.68 + side * 0.19);
    };
    leg(-9, -1, true);
    leg(11, 1, true);
    plush(ctx, -17, 4, 5, 2.8, ...wool, -0.3);
    plush(ctx, -1, 4, 16, 6, ...wool);
    leg(-13, -1, false);
    leg(4, 1, false);
    ctx.save();
    ctx.translate(-5, -2 + 0.38 * breath);
    ctx.rotate(0.075 * stride);
    plush(ctx, 0, 0, 14.5, 12.5, "#d17a34", "#a94715", "#56240e");
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const a = i * 0.137;
      const x = Math.cos(a) * i * 0.137;
      const y = Math.sin(a) * i * 0.108;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.lineWidth = 3.3;
    ctx.strokeStyle = "#763008";
    ctx.stroke();
    ctx.lineWidth = 2.15;
    ctx.strokeStyle = "#f2b466";
    ctx.stroke();
    ctx.restore();

    ctx.translate(12, -5 + breath * 0.75 - Math.abs(stride));
    ctx.rotate(0.054 * Math.sin(t * 2.1));
    plush(ctx, 0, 3, 6.5, 8.6, ...wool);
    plush(ctx, 2, -3, 10.3, 9.5, ...wool);
    ctx.fillStyle = "#291009";
    ctx.beginPath();
    ctx.ellipse(-1.2, -4, 1.68, blink ? 0.3 : 2.14, 0, 0, circle);
    ctx.fill();
    if (!blink) {
      ctx.fillStyle = "white";
      ctx.beginPath();
      ctx.arc(-1.62, -4.86, 0.64, 0, circle);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(4.4, -2.5);
    ctx.quadraticCurveTo(7, 0.6, 9.2, -3.1);
    ctx.strokeStyle = "#58250d";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.save();
    ctx.translate(-1, 6);
    ctx.rotate(0.14 * breath + stride * 0.24 + motion * 0.57);
    plush(ctx, 1, 4, 2.9, 6.4, ...scarf, -0.27);
    ctx.restore();
    plush(ctx, -1, 5, 8.7, 3.5, ...scarf, 0.34);
    ctx.restore();
  }
}
