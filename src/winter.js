// Procedural twilight landscape. Draw once per resize, independently of the 3D frame rate.
export function randomSource(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}

const TAU = Math.PI * 2;
function haze(ctx, x, y, rx, ry, color, level = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [k, a] of [
    [0, 1],
    [0.18, 0.84],
    [0.45, 0.47],
    [0.74, 0.13],
    [1, 0],
  ])
    g.addColorStop(k, 'rgba(' + color + ',' + a * level + ')');
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

export function glint(ctx, x, y, r, color = '#ffe1a5') {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  for (let i = 0; i < 4; i++) {
    const u = ((i - 1) * Math.PI) / 2,
      v = (i * Math.PI) / 2;
    ctx.bezierCurveTo(
      x + Math.cos(u) * r * 0.1,
      y + Math.sin(u) * r * 0.1,
      x + Math.cos(v) * r * 0.1,
      y + Math.sin(v) * r * 0.1,
      x + Math.cos(v) * r,
      y + Math.sin(v) * r,
    );
  }
  ctx.fillStyle = color;
  ctx.fill();
}

function distantFir(c, x, y, h, rng, color) {
  c.save();
  c.translate(x, y);
  c.scale(h, h);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, -1);
  const width = 0.14 + rng() * 0.13;
  for (const d of [1, -1]) {
    c.moveTo(0, -1);
    for (let i = 0; i < 26; i++) {
      const t = 0.04 + i * 0.036;
      const w = (0.04 + t) * width * (0.56 + 0.6 * rng()) * d;
      const depth = 0.05 + rng() * 0.04;
      c.lineTo(0.38 * w, t - 1 - 0.014);
      for (let j = 3; j <= 8; j++) {
        const p = j / 8;
        c.lineTo(w * p, t - 1 + p * depth - 0.025 * rng());
        c.lineTo(w * (p + 0.04), t - 1 + p * depth + rng() * 0.017);
      }
      c.lineTo(w * 0.32, t - 1 + depth * 0.67);
    }
    c.lineTo(0, 0);
  }
  c.fill();
  c.restore();
}

export function landscape(canvas, { w, h, x, y, unit, mobile }) {
  const c = canvas.getContext('2d', { alpha: false });
  const dpr = Math.min(devicePixelRatio, 1.55, 2200 / w);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const rng = randomSource(725);
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#041822');
  g.addColorStop(0.51, '#092c36');
  g.addColorStop(0.82, '#285059');
  g.addColorStop(1, '#061921');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  const base = y + unit * 4.42;
  // Blue-green atmosphere and reflected light.
  haze(c, x, y - unit * 0.5, unit * 8, unit * 8, '31,119,122', 0.53);
  haze(c, x, y + unit * 2.5, unit * 6, unit * 3.8, '97,155,143', 0.32);
  haze(c, x, y - unit * 3.9, unit * 2.55, unit * 2.7, '244,195,104', 0.15);
  haze(c, x, base - unit * 0.35, w * 0.57, h * 0.22, '175,207,203', 0.33);
  for (let i = 0; i < 40; i++) {
    const dx = (rng() - 0.5) * w * 1.35;
    haze(
      c,
      x + dx,
      base - h * (0.045 + rng() * 0.16),
      h * 0.3 * rng() + 12,
      h * (0.02 + rng() * 0.07),
      '160,207,211',
      0.058,
    );
  }
  // Forest of irregular spruces, fading into mist towards the center.
  for (let layer = 0; layer < 4; layer++) {
    const color = ['#315b63', '#214752', '#113441', '#082632'][layer];
    const avg = h * (0.052 + layer * 0.017);
    const ground = [];
    c.globalAlpha = [0.38, 0.55, 0.84, 1][layer];
    for (let ix = -0.1 * w; ix < w * 1.13; ix += avg * (0.07 + 0.25 * rng())) {
      const d = Math.min(1.55, (Math.abs(ix - x) / w) * 2.9);
      const edge = Math.max(0, 1 - Math.min(ix, w - ix) / (0.22 * w));
      const depth =
        base +
        h * (0.014 * layer - 0.082) +
        d * h * 0.036 * Math.sin((ix / w) * 8.5 + layer * 1.4) -
        h * 0.044 * edge;
      const size = avg * (0.38 + rng() * 0.9) * (1 + edge * 1.6 + d * 0.3);
      distantFir(c, ix, depth, size, rng, color);
      ground.push([ix, depth - 1]);
    }
    c.beginPath();
    c.moveTo(-w, h);
    for (const [xx, yy] of ground) c.lineTo(xx, yy);
    c.lineTo(w * 2, h);
    c.closePath();
    c.fillStyle = color;
    c.fill();
    c.globalAlpha = 1;
    if (layer < 3) haze(c, x, base, w * 0.7, h * 0.23, '134,186,189', 0.28);
  }
  // Snow in shadow, with a low curling bank along the horizon.
  const floor = c.createLinearGradient(0, base - h * 0.065, 0, h);
  floor.addColorStop(0, '#55777c');
  floor.addColorStop(0.22, '#254d59');
  floor.addColorStop(0.64, '#0a2936');
  floor.addColorStop(1, '#051820');
  c.fillStyle = floor;
  c.beginPath();
  c.moveTo(0, h);
  for (let i = 0; i <= w + 4; i += 4)
    c.lineTo(
      i,
      base -
        h * 0.029 +
        h * 0.011 * Math.sin((i / w) * 11) -
        h * 0.024 * Math.pow(Math.min(1, (Math.abs(i - x) / w) * 2.9), 2),
    );
  c.lineTo(w, h);
  c.closePath();
  c.fill();
  haze(c, x, base - h * 0.046, w * 0.53, h * 0.12, '101,158,165', 0.24);
  haze(c, x, base, unit * 5.8, unit * 0.81, '155,181,167', 0.51);
  haze(c, x, base, unit * 3.75, unit * 0.49, '255,187,96', 0.36);
  for (let i = 0; i < w * 3; i++) {
    const xx = rng() * w,
      yy = base + rng() ** 1.6 * h * 0.26 - h * 0.017;
    c.fillStyle = 'rgba(173,213,227,' + rng() * 0.19 + ')';
    c.fillRect(xx, yy, 1 + rng() * 4, rng() * 1.4);
  }
  haze(c, x, base, unit * 2.8, unit * 0.39, '4,23,25', 0.95);
  // Leave the text field quiet.
  if (!mobile) {
    const veil = c.createLinearGradient(0, 0, w * 0.64, 0);
    veil.addColorStop(0, 'rgba(2,17,26,.60)');
    veil.addColorStop(0.41, 'rgba(3,23,32,.69)');
    veil.addColorStop(0.7, 'rgba(5,27,35,.30)');
    veil.addColorStop(1, 'rgba(5,27,35,0)');
    c.fillStyle = veil;
    c.fillRect(0, 0, w, h);
  }
  const vignette = c.createRadialGradient(x, y, unit * 2.3, x, y, Math.max(w * 0.74, h * 0.76));
  vignette.addColorStop(0, '#00132000');
  vignette.addColorStop(0.56, '#02131a4c');
  vignette.addColorStop(1, '#020e18b0');
  c.fillStyle = vignette;
  c.fillRect(0, 0, w, h);
  // Distant ice crystals, pinpoints and diffuse warm specks.
  for (let i = 0; i < (w * h) / 2050; i++) {
    const xx = rng() * w,
      yy = rng() * h;
    if (!mobile && xx < w * 0.47 && yy > h * 0.2 && yy < h * 0.74 && rng() < 0.75) continue;
    const warm = rng() < 0.39,
      r = 0.24 + 1.2 * rng() ** 2;
    c.globalAlpha = 0.14 + rng() * 0.64;
    if (r > 1.15) haze(c, xx, yy, r * 6, r * 6, warm ? '255,193,80' : '211,245,255', 0.35);
    c.fillStyle = warm ? '#ffdb84' : '#d1f6ff';
    c.beginPath();
    c.arc(xx, yy, r, 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;
  for (const [fx, fy, r] of [
    [-0.37, -0.29, 6],
    [0.297, -0.365, 5],
    [0.36, 0.005, 8],
    [-0.285, -0.067, 4],
    [0.43, -0.225, 3],
    [-0.424, 0.245, 4],
    [0.32, 0.351, 5],
  ]) {
    const xx = x + fx * unit * 10,
      yy = y + fy * unit * 10;
    haze(c, xx, yy, r * 3, r * 3, '255,203,110', 0.18);
    glint(c, xx, yy, r, '#ffe1abdc');
  }
  for (let i = 0; i < 32; i++) {
    const dx = rng() - 0.5,
      xx = x + dx * unit * 10,
      yy = base - unit * (0.18 + rng() ** 2 * 2.91);
    const r = unit * (0.03 + rng() ** 2 * 0.15);
    haze(c, xx, yy, r * 2, r * 2, '255,196,94', 0.128);
    haze(c, xx, yy, r * 0.72, r * 0.72, '255,214,127', 0.25);
  }
  // Light traces on the snow follow the same plane as the tree.
  c.save();
  c.translate(x, base);
  c.scale(unit, unit * 0.129);
  for (const [radius, start, end, alpha] of [
    [3.25, 0, TAU, 0.37],
    [3.47, 0.17, 2.7, 0.62],
    [3.56, 2.12, 4.75, 0.48],
    [3.58, -1.4, 0.89, 0.4],
    [2.86, 2.66, 6.2, 0.57],
    [3.07, 0.42, 3.75, 0.22],
  ]) {
    c.beginPath();
    c.arc(0, 0, radius, start, end);
    c.lineWidth = 0.031;
    c.strokeStyle = 'rgba(255,210,136,' + alpha + ')';
    c.stroke();
  }
  c.restore();
  for (let i = 0; i < 590; i++) {
    const a = rng() * TAU,
      radius = 3.28 + (rng() - 0.5) * (0.35 + rng() * 1.45);
    const xx = x + Math.cos(a) * radius * unit,
      yy = base + Math.sin(a) * unit * radius * 0.129 + (rng() - 0.65) * unit * 0.124;
    const r = (0.26 + rng() ** 3 * 1.26) * Math.min(unit / 62, 1.4);
    c.globalAlpha = 0.23 + rng() * 0.75;
    if (r > 1) haze(c, xx, yy, r * 6, r * 6, '255,174,72', 0.59);
    c.fillStyle = '#ffe3a3';
    c.beginPath();
    c.arc(xx, yy, r, 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;
}
