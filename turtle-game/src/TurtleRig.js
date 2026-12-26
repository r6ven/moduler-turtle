// Source rectangles in the 1000px atlases. Pivots below are in local units
// relative to the shell center. All art faces right before the final heading.
export const RIGS = {
  palamut: {
    body: [12, 33, 488, 448], head: [530, 27, 462, 468],
    foot: [111, 530, 276, 440], ornament: [544, 527, 375, 442],
    neck: [11, 8], face: [-7, -34, 46, 46.6],
    ankle: 0.04
  },
  gelincik: {
    body: [10, 48, 490, 421], head: [550, 16, 390, 478],
    foot: [106, 564, 260, 379], ornament: [502, 546, 490, 385],
    neck: [12, 8], face: [-8, -38, 39, 47.8],
    ankle: 0.10
  },
  fener: {
    body: [15, 58, 485, 416], head: [580, 55, 379, 430],
    foot: [113, 550, 255, 405], ornament: [628, 555, 250, 380],
    neck: [12, 9], face: [-9, -36, 40, 45.4],
    ankle: 0.21
  }
};

const images = new Map();
export function turtleSheet(id) {
  if (!Object.hasOwn(RIGS, id) || typeof Image === "undefined") return null;
  if (!images.has(id)) {
    const image = new Image();
    image.decoding = "async";
    image.src = "/felt/turtles/" + id + ".webp";
    images.set(id, image);
  }
  return images.get(id);
}

// Far hind, far front, near hind, near front. Opposite diagonals paddle
// together. Each limb is attached at its rounded upper joint, never its center.
const hips = [[-14, 12], [18, 11], [-28, 15], [3, 15]];
const period = Math.PI * 2;

export function turtlePose(turtle, reduced = false) {
  const t = reduced ? 0 : turtle.animTime;
  const power = reduced ? 0 : Math.min(1, Math.max(0, turtle.motionBlend));
  const phase = reduced ? 0 : turtle.strokePhase ?? t * 9;
  const joy = !reduced && turtle.isCelebrating();
  const breath = Math.sin(t * 2.65);
  const stride = Math.sin(phase) * power;
  const wave = reduced ? 0 : (turtle.getIdleFlipperWave?.() || 0);
  const bounce = joy ? Math.abs(Math.sin(t * 8)) : 0;
  const pitch = stride * 0.045 - bounce * 0.085;
  const bob = 0.65 * breath - 1.1 * power * Math.sin(phase * 2) - 4 * bounce;
  const legs = hips.map(([x, y], i) => {
    const sign = i === 0 || i === 3 ? 1 : -1;
    const front = i % 2 === 1;
    const sweep = sign * stride;
    const lift = Math.max(0, sign * Math.cos(phase)) * power;
    return {
      x, y, front, far: i < 2,
      angle: (front ? -0.25 : 0.25) + sweep * 0.52
        - (front ? lift * 0.29 + bounce * 0.65 : -lift * 0.29)
        - (i === 3 ? Math.abs(wave) * 1.05 : 0)
    };
  });
  return {
    t, bob, pitch, legs, bounce,
    nod: Math.sin(t * 2.65 - 0.7) * 0.046 + stride * 0.07 - bounce * 0.15,
    sway: Math.sin(t * 2.1) * 0.055 + Math.sin(phase - 0.65) * power * 0.16
      + (joy ? Math.sin(t * 8) * 0.15 : 0)
  };
}

function halo(ctx, x, y, radius, alpha) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, "rgba(255,241,119," + alpha + ")");
  light.addColorStop(1, "rgba(255,179,33,0)");
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, period);
  ctx.fill();
}

function lantern(ctx, image, rig, pose) {
  // The hook and the eyelet share the same pivot, even on a hard turn.
  const pivotX = -7, pivotY = -43;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-25, -15);
  ctx.bezierCurveTo(-28, -38, -11, -52, pivotX, pivotY);
  ctx.strokeStyle = "#572812";
  ctx.lineWidth = 3.8;
  ctx.stroke();
  ctx.strokeStyle = "#ce8145";
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate(pose.sway - pose.pitch);
  const glow = 0.55 + 0.08 * Math.sin(pose.t * 5);
  halo(ctx, 0, 12, 18, glow);
  ctx.drawImage(image, ...rig.ornament, -7.5, -3.2, 15, 22.8);
  halo(ctx, 0, 12, 7, glow * 0.65);
  ctx.restore();
  for (let i = 0; i < 3; i++) {
    const a = pose.t * 1.8 + i * 2;
    const x = [-37, -26, 12][i] + 3 * Math.cos(a);
    const y = [-22, -36, -38][i] + 3 * Math.sin(a);
    halo(ctx, x, y, 3.4, 0.65);
    ctx.fillStyle = "#ffec77";
    ctx.beginPath();
    ctx.arc(x, y, 0.75 + 0.3 * Math.sin(a), 0, period);
    ctx.fill();
  }
}

export function drawRig(ctx, id, image, pose) {
  const rig = RIGS[id];
  const limb = leg => {
    ctx.save();
    ctx.translate(leg.x, leg.y);
    ctx.rotate(leg.angle - rig.ankle);
    if (leg.far) {
      ctx.scale(0.92, 0.92);
      ctx.globalAlpha = 0.94;
    }
    ctx.drawImage(image, ...rig.foot, -10, -7.5, 19.5, 30);
    ctx.restore();
  };
  ctx.save();
  ctx.translate(0, pose.bob);
  ctx.rotate(pose.pitch);
  limb(pose.legs[0]);
  limb(pose.legs[1]);
  ctx.drawImage(image, ...rig.body, -43, -25, 66, 54);
  // Foreground shoulders disappear under the lip of the carapace.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-58, 6);
  if (id === "fener") {
    ctx.bezierCurveTo(-32, 20, -2, 39, 22, 9);
  } else {
    ctx.bezierCurveTo(-36, 28, 0, 26, 22, 5);
  }
  ctx.lineTo(55, 2);
  ctx.lineTo(55, 58);
  ctx.lineTo(-58, 58);
  ctx.closePath();
  ctx.clip();
  limb(pose.legs[2]);
  limb(pose.legs[3]);
  ctx.restore();
  if (id === "fener") {
    lantern(ctx, image, rig, pose);
  } else {
    ctx.save();
    ctx.translate(-19, -13);
    ctx.rotate(pose.sway * (id === "gelincik" ? 0.65 : 0.45));
    const bounds = id === "gelincik" ? [-20, -24, 41, 32] : [-13, -28, 25, 29.5];
    ctx.drawImage(image, ...rig.ornament, ...bounds);
    ctx.restore();
  }
  ctx.translate(...rig.neck);
  ctx.rotate(pose.nod);
  ctx.beginPath();
  ctx.moveTo(-15, -44);
  ctx.lineTo(46, -44);
  ctx.lineTo(46, 20);
  if (id === "gelincik") {
    ctx.lineTo(-6, 20);
    ctx.lineTo(-6, 7);
    ctx.lineTo(-3, 3);
    ctx.lineTo(-6, -3);
    ctx.lineTo(-12, -4);
  } else {
    ctx.lineTo(9, 20);
    ctx.lineTo(3, 5);
    ctx.quadraticCurveTo(-5, 3, -11, -4);
  }
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(image, ...rig.head, ...rig.face);
  ctx.restore();
}
