import { randomSource } from './winter.js';

const TAU = Math.PI * 2;
// Coordinates in tree space. One unit is a tenth of the height of the interactive area.
export function growPine() {
  const rng = randomSource(3917),
    polar = (i) => [Math.sin(i), Math.cos(i)];
  const leaves = [],
    decor = [],
    lights = [];
  // x,y,z; nominal diameter; category; color/tone; orientation; seed.
  const push = (buf, x, y, z, size, type, tone, dx = 0, dy = 1, dz = 0) => {
    buf.push(x, y, z, size, type, tone, dx, dy, dz, rng());
  };
  for (let i = 0; i < 2400; i++) {
    const a = rng() * TAU,
      t = rng(),
      r = (1 - t) * 0.125 + 0.02;
    push(leaves, r * Math.sin(a), -4.42 + t * 8.26, r * Math.cos(a), 0.15, 1, rng(), 0, 1, 0);
  }
  // Individual whorls, each with a different phyllotactic offset and irregular length.
  for (let l = 0; l <= 11; l++) {
    const f = l / 11;
    const n = 8 + l;
    const r = 0.205 + 2.96 * Math.pow(f, 1.06);
    for (let arm = 0; arm < n; arm++) {
      const angle = l * 2.4 + ((arm + rng() * 0.45) * TAU) / n;
      const [u, v] = polar(angle);
      const radius = r * (0.79 + rng() * 0.315);
      const start = 3.84 - f * 6.74 - rng() * 0.187;
      const drop = 0.45 + 0.51 * f + rng() * 0.2;
      const bend = (rng() - 0.5) * r * 0.33;
      const sprays = 7 + Math.floor(f * 12);
      const hue = rng() * 0.21;
      for (let j = 0; j < sprays; j++) {
        const t = (j + rng() * 0.4) / sprays;
        const offset = t * t * bend;
        const x = t * radius * u + offset * v,
          z = t * radius * v - offset * u;
        const y = start - drop * (1.85 * t - 0.95 * t * t) + 0.12 * Math.sin(t * 4.5 + arm);
        const sideLength = (0.28 + f * 0.62) * (1 - t * 0.78) * (0.61 + rng() * 0.72);
        // Branchlets fan out, ending in upturned, frost-tipped shoots.
        for (let side = -1; side <= 1; side++) {
          const [sx, sz] = polar(angle + side * (0.48 + rng() * 0.9));
          const branch = sideLength * (side === 0 ? 0.68 : 1);
          const up = side === 0 ? 0.31 : rng() * 0.53 - 0.22;
          const frost = rng() < 0.13;
          const brightness = rng() * 0.28 + 0.17 * t + hue - 0.062;
          for (let k = 0; k < 13; k++) {
            const q = (k + rng()) / 13;
            const px = x + sx * q * branch,
              pz = z + sz * q * branch;
            const py = y + q * up - 0.085 * Math.sin(q * Math.PI) + 0.109 * q * q;
            for (let m = 0; m < 2; m++) {
              const a = angle + side * 0.38 + (m ? 1 : -1) * rng() * 1.65;
              const [dx, dz] = polar(a);
              const dy = rng() * 1.5 - 0.57 + q * 0.52;
              const length = (0.087 + rng() * 0.106) * (0.7 + 0.3 * f) * (1 - 0.4 * q);
              const tone =
                frost && dy > 0.56 && rng() < 0.66
                  ? 1 + rng() * 0.57
                  : brightness + rng() * 0.27 + 0.112 * dy + 0.085 * q;
              push(
                leaves,
                px + dx * length * 0.49,
                py + dy * length * 0.49,
                pz + dz * length * 0.49,
                length,
                0,
                tone,
                dx,
                dy,
                dz,
              );
            }
          }
        }
      }
      if (l > 0) {
        // A handful of loose golden lights near the outer shoots.
        const t = 0.64 + rng() * 0.41;
        push(lights, radius * t * u, start - drop * 0.77, radius * t * v, 0.14 + rng() * 0.36, 3, rng());
      }
    }
  }
  // Mix whorls before changing draw range, so a lower density keeps the full silhouette.
  for (let i = leaves.length / 10 - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    for (let k = 0; k < 10; k++) {
      const a = i * 10 + k,
        b = j * 10 + k,
        tmp = leaves[a];
      leaves[a] = leaves[b];
      leaves[b] = tmp;
    }
  }
  const envelope = (t) => 0.14 + Math.pow(t, 1.07) * 3.14;
  const path = (t) => {
    const a = t * TAU * 5.16 + 1.19;
    const rr = envelope(t) * 1.012 + 0.037 * Math.cos(a * 4);
    return [
      rr * Math.sin(a),
      3.72 - t * 7.33 - 0.198 * Math.cos(a + 0.52) - 0.075 * Math.sin(a * 2.8),
      rr * Math.cos(a),
    ];
  };
  // Continuous fine filament with a second, looser strand of tiny gold beads.
  let distance = 0,
    nextLamp = 0,
    last = path(0);
  for (let i = 0; i < 6400; i++) {
    const t = 0.035 + (i / 6400) * 0.951;
    const [x, y, z] = path(t);
    distance += Math.hypot(x - last[0], y - last[1], z - last[2]);
    last = [x, y, z];
    push(decor, x, y, z, 0.017, 4, 0.53 + rng() * 0.34);
    if (i % 4 === 0)
      push(
        decor,
        x * 1.016,
        y - 0.086 - 0.094 * Math.sin(t * TAU * 14),
        z * 1.016,
        0.023 + rng() * 0.012,
        4,
        rng(),
      );
    if (distance > nextLamp) {
      nextLamp = distance + 0.125 + rng() * 0.075;
      const size = 0.355 + rng() ** 2 * 0.4;
      push(lights, x, y, z, size, 3, rng());
      if (rng() < 0.073) push(lights, x, y, z, 0.22 + rng() * 0.41, 6, rng());
    }
  }
  // Alternating glass and brushed gold baubles hung individually between the strings.
  for (let row = 0; row < 8; row++) {
    const n = 4 + row * 2;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.55 * rng()) * TAU) / n + row * 2.39,
        t = 0.162 + 0.107 * row + 0.082 * rng();
      const rad = envelope(t) * (0.89 + rng() * 0.114);
      const x = rad * Math.sin(a),
        y = 3.72 - t * 7.61,
        z = rad * Math.cos(a);
      const size = (0.154 + rng() ** 1.45 * 0.223) * (0.65 + t * 0.43);
      push(decor, x, y, z, size, 2, rng() < 0.48 ? 0.1 : 0.9);
      push(decor, x, y + size * 0.49, z, 0.048, 4, 0.85);
    }
  }
  for (let i = 0; i < 2400; i++) {
    const a = rng() * TAU,
      t = rng(),
      r = envelope(t) * (0.5 + rng() * 0.68);
    push(
      lights,
      r * Math.sin(a),
      3.79 - t * 7.75,
      r * Math.cos(a),
      0.018 + rng() ** 4 * 0.103,
      5,
      rng(),
    );
  }
  return {
    leaves: new Float32Array(leaves),
    decor: new Float32Array(decor),
    lights: new Float32Array(lights),
  };
}

export function drawStar(canvas) {
  const c = canvas.getContext('2d');
  canvas.width = canvas.height = 512;
  c.translate(256, 256);
  const halo = c.createRadialGradient(0, 0, 0, 0, 0, 255);
  for (const [f, col] of [
    [0, '#fffcd8'],
    [0.17, '#ffd778c9'],
    [0.3, '#ffb42e57'],
    [0.6, '#ffb42e20'],
    [1, '#ffb42e00'],
  ])
    halo.addColorStop(f, col);
  c.fillStyle = halo;
  c.fillRect(-256, -256, 512, 512);
  for (let i = 0; i < 20; i++) {
    c.rotate(TAU / 20);
    const len = i % 5 === 4 ? 244 : i % 2 ? 139 : 90;
    const grad = c.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0, '#ffffea');
    grad.addColorStop(1, '#f9d27b00');
    c.beginPath();
    c.moveTo(0, -4);
    c.lineTo(len, 0);
    c.lineTo(0, 4);
    c.fillStyle = grad;
    c.fill();
  }
  const p = (i) => [
    Math.sin((i * TAU) / 10) * (i % 2 ? 33 : 79),
    -Math.cos((i * TAU) / 10) * (i % 2 ? 33 : 79),
  ];
  for (let i = 0; i < 10; i++) {
    const a = p(i),
      b = p(i + 1);
    const grad = c.createLinearGradient(0, 0, ...(i % 2 ? b : a));
    grad.addColorStop(0, '#fffff3');
    grad.addColorStop(
      0.55,
      [
        '#ffdc81',
        '#fff7b0',
        '#fac456',
        '#fff8cf',
        '#f7b335',
        '#fff194',
        '#ffd056',
        '#fff6b3',
        '#ffc04c',
        '#ffffdc',
      ][i],
    );
    grad.addColorStop(1, '#fffbce');
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(...a);
    c.lineTo(...b);
    c.closePath();
    c.fill();
    c.strokeStyle = '#fff0bb';
    c.lineWidth = 1.55;
    c.stroke();
  }
  return canvas;
}
