// 祝福的金箔、珐琅和刻线只在切换造型、改变分辨率时绘制。
// 坐标以舞台中心为原点，短边为 1000。舞台每帧只需合成一层图和少量光点。
const turn = 2 * Math.PI;
const { sin, cos } = Math;
const clamp = (n) => Math.min(1, Math.max(0, n));
function smooth(n) {
  n = clamp(n);
  return n * n * (3 - 2 * n);
}
const gold = ['#9c4715', '#ffe197', '#fffddd', '#eda538', '#ffefae', '#ad500f'];
const ruby = ['#630923', '#ed382e', '#ab101b', '#71071b', '#f74b2a'];
const cream = '#fff7ca';
const polar = (r, a) => [r * cos(a), r * sin(a)];
const polygon = (pts) => 'M' + pts.join('L') + 'Z';

function plate(id, size) {
  let seed = 2703;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  c.setTransform(size / 1000, 0, 0, size / 1000, size / 2, size / 2);
  c.lineJoin = c.lineCap = 'round';
  const targets = [];
  function gradient(g, colors) {
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  }
  const linear = (x, y, u, v, colors = gold) => gradient(c.createLinearGradient(x, y, u, v), colors);
  const radial = (x, y, r, colors) => gradient(c.createRadialGradient(x, y, 0, x, y, r), colors);
  function draw(path, fill, edge, width = 1.5) {
    const p = typeof path === 'string' ? new Path2D(path) : path;
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (edge) {
      c.strokeStyle = edge;
      c.lineWidth = width;
      c.stroke(p);
    }
    return p;
  }
  function circle(x, y, r, fill, edge, width) {
    const p = new Path2D();
    p.arc(x, y, r, 0, turn);
    return draw(p, fill, edge, width);
  }
  function aura(x, y, r, color = '#ffb42b') {
    circle(x, y, r, radial(x, y, r, [color + '99', color + '28', color + '09', color + '00']));
  }
  function sparkle(x, y, r) {
    aura(x, y, r * 1.9);
    c.save();
    c.translate(x, y);
    c.scale(r, r);
    draw('M0 -1 Q.075 -.09 .74 0 Q.075 .09 0 1 Q-.075 .09 -.74 0 Q-.075 -.09 0 -1', cream);
    c.rotate(Math.PI / 4);
    c.scale(0.49, 0.49);
    draw('M0 -1 Q.05 -.05 1 0 Q.05 .05 0 1 Q-.05 .05 -1 0 Q-.05 -.05 0 -1', '#fff7cecf');
    c.restore();
  }
  function dust(x, y, spread = 5, s = 1) {
    x += (random() - random()) * spread;
    y += (random() - random()) * spread;
    const r = (0.6 + random() ** 3 * 2.6) * s;
    const color = random() > 0.41 ? '#fffacf' : '#ffb43d';
    c.fillStyle = color;
    c.fillRect(x - r * 0.7, y - r * 0.7, r * 1.4, r * 1.4);
    if (r > 2.8) circle(x, y, r * 2.1, color + '2c');
    if (random() < 0.17) targets.push({ x, y, phase: random() * turn, k: random(), r });
  }
  function arcDust(x, y, rx, ry, n, spread = 10, begin = 0, end = turn) {
    for (let i = 0; i < n; i++) {
      const a = begin + random() * (end - begin);
      dust(x + rx * cos(a), y + ry * sin(a), spread);
    }
  }
  function cubic(p, t) {
    const a = 1 - t,
      b = 3 * t * a;
    return [0, 1].map(
      (i) => p[i] * a * a * a + b * (a * p[i + 2] + t * p[i + 4]) + p[i + 6] * t * t * t,
    );
  }
  function trail(points, n = 170, width = 2, scatter = 26) {
    const p = new Path2D();
    p.moveTo(points[0], points[1]);
    p.bezierCurveTo(...points.slice(2));
    draw(p, null, '#ff8b173b', width * 5);
    draw(p, null, '#fff1b5', width);
    for (let i = 0; i < n; i++) dust(...cubic(points, random()), scatter);
  }
  function star(x, y, r, angle = 0) {
    const pts = Array.from({ length: 10 }, (_, i) =>
      polar(i % 2 ? r * 0.46 : r, angle + (i * turn) / 10 - Math.PI / 2),
    );
    c.save();
    c.translate(x, y);
    const outline = polygon(pts);
    draw(outline, linear(-r, -r, r, r), cream, r * 0.024);
    c.scale(0.938, 0.938);
    for (let i = 0; i < 10; i++) {
      const a = pts[i],
        b = pts[(i + 1) % 10];
      const colors =
        i % 2
          ? ['#f3ae27', '#fff6b5', '#ffdc56', '#fff8d3']
          : ['#a5480c', '#e78113', '#ffbf32', '#bc570c'];
      draw(polygon([[0, 0], a, b]), linear(0, 0, ...(i % 2 ? b : a), colors), '#ffcf60', 0.6);
      draw('M0 0L' + a, null, i % 2 ? '#a338086b' : '#fff8ceba', r * 0.009);
    }
    draw(outline, null, '#9d4310', r * 0.011);
    c.restore();
    if (r > 100) {
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % 10];
        for (let j = 0; j < 43; j++) {
          const t = random();
          dust(x + a[0] * (1 - t) + b[0] * t, y + a[1] * (1 - t) + b[1] * t, 14);
        }
      });
    }
  }
  function prize() {
    // 悬垂的双层红缎，两侧各一枝沿弧线舒展的桂叶。
    for (const sign of [-1, 1]) {
      c.save();
      c.scale(sign, 1);
      const ribbon = 'M6 187L127 92L237 351L131 318L75 407Z';
      draw(ribbon, linear(9, 203, 176, 141, ruby), linear(90, 180, 150, 394), 5);
      draw('M24 210L81 376M130 136L210 329', null, '#ffd378', 6);
      draw('M43 225L91 359M117 160L194 323', null, '#f8936a', 2);
      const branch = [15, 245, 245, 215, 391, 75, 340, -192];
      draw('M15 245 C245 215 391 75 340 -192', null, linear(15, 245, 340, -192), 9);
      for (let i = 0; i < 17; i++) {
        const t = 0.16 + 0.049 * i;
        const [x, y] = cubic(branch, t),
          [u, v] = cubic(branch, t + 0.01);
        const a = Math.atan2(v - y, u - x) + (i === 16 ? -0.12 : i % 2 ? -0.67 : 0.82);
        c.save();
        c.translate(x, y);
        c.rotate(a);
        const l = 0.92 + 0.12 * sin(t * 3) - 0.21 * t;
        c.scale(l, l);
        draw('M0 0Q36 -42 106 -7Q63 29 0 0', linear(42, -23, 52, 19), cream, 2);
        draw('M0 0Q49 -10 106 -7Q63 29 0 0', linear(36, 22, 66, -10, ['#7c3306', '#d58117', '#fff09c']));
        draw('M0 0Q46 -10 100 -7', null, cream, 2.7);
        c.restore();
      }
      c.restore();
      for (let i = 0; i < 165; i++) {
        const [x, y] = cubic(branch, random());
        dust(sign * x, y, 77);
      }
    }
    const y = -65;
    circle(0, y, 271, linear(-180, y - 240, 160, y + 270), cream, 3);
    circle(0, y, 260, '#72220d', '#fff3a7', 3);
    for (let i = 0; i < 94; i++) {
      const [x, v] = polar(250, (i * turn) / 94);
      circle(x, y + v, 5.1, '#ffc851', cream, 1.3);
    }
    circle(
      0,
      y,
      240,
      radial(0, y, 242, ['#ffad27', '#dc3817', '#950913', '#5e0d13']),
      linear(-90, -298, 72, 170),
      8,
    );
    c.save();
    c.translate(0, y);
    for (let i = 0; i < 90; i++) {
      c.rotate(turn / 90);
      draw(
        polygon([
          [0, 0],
          [-3, 228],
          [3, 228],
        ]),
        i % 3 ? '#ffb42733' : '#ffec9c6e',
      );
    }
    c.restore();
    circle(0, y, 216, null, '#ffce68', 2);
    arcDust(0, y, 269, 269, 370, 25);
    star(0, y, 247);
    sparkle(0, y, 42);
    sparkle(-170, -261, 54);
    sparkle(216, 92, 37);
    for (const s of [-1, 1]) {
      sparkle(s * 289, -259, 23);
      sparkle(s * 348, 103, 32);
    }
  }

  function scholar() {
    // 书页分成左右书帖。逐层错开页边和金箔压线，留出发光的装订缝。
    for (const s of [-1, 1]) {
      c.save();
      c.scale(s, 1);
      draw(
        'M0 112Q170 -8 366 34L414 268Q162 232 28 331Q12 338 0 338Z',
        linear(40, 103, 100, 338, ruby),
        linear(0, 233, 390, 105),
        6,
      );
      draw('M12 309Q165 221 396 254L356 42', null, '#ffbf4d', 4);
      for (let i = 6; i >= 0; i--) {
        c.save();
        c.translate(i * 1.2, i * 7);
        const page = 'M0 87C90 9 216 -13 334 3L377 205C221 182 87 205 0 273Z';
        draw(
          page,
          linear(
            0,
            147,
            355,
            73,
            i
              ? ['#aa4310', '#fac457', '#ffe586', '#ffc947']
              : ['#dea149', '#fff9c7', '#fff2a8', '#efad3a', '#fff4a4'],
          ),
          i ? '#ac5e1d' : cream,
          i ? 2 : 5,
        );
        c.restore();
      }
      draw('M0 104C88 17 184 17 269 21C176 40 73 72 0 127Z', '#fffadcaf');
      draw('M0 258C115 176 235 183 363 189L323 15', null, '#fff9c8', 3);
      draw('M28 207Q121 148 291 159Q220 160 183 178Q98 180 28 207Z', '#fff8cd73');
      draw(
        'M264 174Q303 168 319 148Q326 139 317 134Q306 128 301 149Q297 169 336 171L328 99',
        null,
        '#b661128b',
        2.7,
      );
      draw(
        'M297 166Q270 172 258 156Q270 149 297 166M322 151Q308 121 318 101Q330 116 322 151',
        '#bd691b7a',
      );
      c.restore();
      trail([0, 276, s * 86, 211, s * 222, 181, s * 376, 204], 110, 2, 15);
      trail([0, 98, s * 95, 21, s * 200, -9, s * 337, 6], 156, 3, 27);
    }
    draw('M0 106L0 279', null, '#fff9d0', 7);
    aura(0, 94, 180);
    sparkle(0, 92, 54);
    // 星轨从书脊向两侧升起。
    trail([-7, 75, -21, -66, -255, -32, -327, -196], 285, 3.5, 46);
    trail([12, 78, 56, -38, 278, -83, 310, -264], 215, 2.7, 40);
    trail([-24, 67, -139, -54, -288, 9, -384, -98], 134, 1.5, 28);
    trail([8, 63, 41, -41, 66, -72, 19, -166], 120, 2, 30);
    star(-298, -151, 43, -0.18);
    star(309, -258, 37, 0.26);
    star(87, -36, 31, 0.25);
    star(-113, -43, 25, -0.16);
    sparkle(-375, -95, 26);
    sparkle(361, -68, 45);
    // 学士帽的宝石红帽围、四角帽板、镀金扣及流苏。
    c.save();
    c.translate(-13, -239);
    c.rotate(-0.135);
    draw('M-155 3L-148 100Q0 190 148 100L155 3Z', linear(-159, 0, 158, 0, ruby), cream, 4);
    draw('M-147 88Q0 173 147 88', null, linear(-147, 0, 147, 0), 10);
    draw('M-147 76Q0 161 147 76', null, cream, 2);
    draw('M-251 0L0 -97L251 0V16L0 117L-251 16Z', linear(-213, 0, 217, 40), cream, 4);
    draw('M-251 0L0 -97L251 0L0 95Z', linear(-15, -107, 20, 98, ruby), '#ffe680', 6);
    draw('M-222 0L0 -84L222 0L0 81Z', null, '#ffcb6b', 2.5);
    draw('M0 0Q100 -12 191 39 Q199 43 182 141', null, '#74350e', 10);
    draw('M0 0Q100 -12 191 39 Q199 43 182 141', null, cream, 6);
    circle(0, 0, 14, linear(-9, -8, 5, 11), cream, 2);
    draw(
      'M182 142Q202 156 199 213Q175 225 156 207Q165 151 182 142',
      linear(156, 143, 202, 150),
      cream,
      2,
    );
    for (let i = -2; i <= 2; i++)
      draw('M182 145Q' + (181 + i * 6) + ' 175 ' + (177 + i * 9) + ' 211', null, cream, 1.5);
    circle(182, 138, 12, linear(169, 138, 192, 141), cream, 2);
    sparkle(-178, -27, 31);
    sparkle(0, -5, 22);
    c.restore();
    sparkle(-331, 1, 35);
    sparkle(356, 184, 29);
  }

  function heart() {
    const shape =
      'M0 -167C-126 -407 -412 -293 -345 -49C-303 100 -136 214 0 348C136 214 303 100 345 -49C412 -293 126 -407 0 -167Z';
    aura(0, 0, 463, '#ff4b11');
    const face = draw(shape, linear(-336, -250, 302, 239), cream, 4);
    c.save();
    c.scale(0.969, 0.969);
    draw(
      shape,
      radial(-167, -195, 525, ['#ffa36a', '#ff4636', '#eb1c18', '#bc021a', '#740620', '#d92314']),
      '#9b3212',
      6,
    );
    c.clip(face);
    // 明暗交界的反光薄边，保留中央珐琅的纯红色。
    draw(
      'M-358 -139C-262 54 -85 249 0 287C180 156 312 38 367 -139L352 306L0 387L-370 270Z',
      linear(-318, -90, 300, 110, ['#ffd26564', '#ff521c20', '#ec520d9c', '#ffb73847']),
    );
    draw(
      'M-303 -130 C-296 -254 -142 -321 -48 -196 C-136 -248 -216 -182 -241 -115 Q-286 -56 -303 -130',
      linear(-210, -273, -203, -96, ['#fff8b6d4', '#ffdf7562', '#ffc86000']),
    );
    draw(
      'M48 -185 C147 -343 318 -246 303 -117 C251 -226 147 -213 48 -185',
      linear(177, -253, 163, -142, ['#ffe98fbc', '#ffab4300']),
    );
    c.save();
    c.scale(0.92, 0.92);
    draw(shape, null, '#ffcf6888', 3);
    c.scale(0.976, 0.976);
    draw(shape, null, '#ffc45566', 1.6);
    c.restore();
    c.restore();
    for (const s of [-1, 1]) {
      trail([0, -167, s * 126, -407, s * 412, -293, s * 345, -49], 286, 3.6, 37);
      trail([s * 345, -49, s * 303, 100, s * 136, 214, 0, 348], 272, 3.6, 31);
      trail([s * 296, -86, s * 261, 37, s * 132, 143, 0, 282], 110, 1.8, 25);
    }
    // 从心尖绕到右上方的光带。
    trail([-380, 33, -548, 278, 273, 75, 391, -132], 463, 5, 38);
    trail([-396, 90, -436, 289, 291, 24, 388, -104], 192, 1.8, 21);
    sparkle(-290, -195, 59);
    sparkle(0, 344, 36);
    sparkle(233, 7, 38);
    star(342, -63, 41, 0.2);
    star(-250, 143, 26, -0.235);
    star(131, 54, 16, 0.16);
    sparkle(241, -261, 32);
  }

  aura(0, -10, 452, '#ffa022');
  arcDust(0, -5, 390, 344, 357, 57);
  for (let i = 0; i < 22; i++) {
    const [x, y] = polar(356 + random() * 77, (i * turn) / 22);
    sparkle(x, y, 8 + random() * 17);
  }
  ({ thumb: prize, ok: scholar, fist: heart })[id]();
  return { canvas, targets };
}

export function createWishes(canvas) {
  const c = canvas.getContext('2d');
  const mote = document.createElement('canvas');
  mote.width = mote.height = 40;
  const sprite = mote.getContext('2d');
  const falloff = sprite.createRadialGradient(20, 20, 0, 20, 20, 20);
  falloff.addColorStop(0, '#fffde4');
  falloff.addColorStop(0.13, '#ffefa7');
  falloff.addColorStop(0.26, '#ffc45974');
  falloff.addColorStop(0.53, '#ff8f1a29');
  falloff.addColorStop(1, '#ff590000');
  sprite.fillStyle = falloff;
  sprite.fillRect(0, 0, 40, 40);
  let id = null,
    art,
    frame = 0,
    start = 0,
    last = 0,
    reduced = false;
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function paint(now) {
    frame = 0;
    if (!id || !art) return;
    const elapsed = Math.max(0, (now - start) * 0.001);
    const t = reduced ? 0 : elapsed;
    const done = reduced || elapsed >= 1.31;
    if (!reduced) frame = requestAnimationFrame(paint);
    if (!reduced && now - last < (done ? 38 : 24)) return;
    last = now;
    const { width: w, height: h } = canvas,
      side = Math.min(w, h);
    const a = reduced ? 1 : smooth((elapsed - 0.13) / 0.91);
    c.clearRect(0, 0, w, h);
    c.save();
    c.translate(w / 2, h / 2 + side * 0.006 * sin(t * 1.52));
    const scale = (side / 1000) * (0.93 + 0.07 * a);
    c.scale(scale, scale);
    c.globalAlpha = a;
    c.drawImage(art.canvas, -500, -500, 1000, 1000);
    c.globalCompositeOperation = 'lighter';
    const points = art.targets;
    const stride = done ? 4 : 1;
    for (let i = 0; i < points.length; i += stride) {
      const { x, y, phase, k, r } = points[i];
      const p = done ? 1 : smooth((t - 0.45 * k) / 0.86);
      const angle = phase + (1 - p) * 1.8;
      const u = x * p + cos(angle) * 415 * (1 - p) + 4 * sin(0.91 * t + phase);
      const v = y * p + sin(angle) * 415 * (1 - p) + 6 * cos(0.76 * t + phase);
      const strength = 0.64 + 0.32 * sin(t * 1.61 + phase);
      c.globalAlpha = (reduced ? 1 : smooth(t * 4)) * strength * (i % 4 === 0 ? 1 : 1 - p);
      const s = r + 1.7 + 3 * (1 - p);
      c.drawImage(mote, u - s * 2.3, v - s * 2.3, s * 4.6, s * 4.6);
      if (i % 20 === 0) {
        const ray = s * strength * 3.3;
        c.fillStyle = cream;
        c.fillRect(u - ray, v - 1, 2 * ray, 2);
        c.fillRect(u - 1, v - ray, 2, 2 * ray);
      }
    }
    c.restore();
  }
  function resize() {
    if (!id) return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2200000 / (w * h)));
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const side = Math.min(1440, Math.min(width, height));
    if (!art || art.canvas.width !== side) art = plate(id, side);
    stop();
    last = -Infinity;
    paint(performance.now());
  }
  function show(next) {
    const value = ['thumb', 'ok', 'fist'].includes(next) ? next : null;
    if (value === id) return;
    stop();
    art = null;
    id = value;
    c.clearRect(0, 0, canvas.width, canvas.height);
    if (id) {
      start = performance.now();
      resize();
    }
  }
  function motion(value) {
    if (reduced === !!value) return;
    reduced = !!value;
    if (id) {
      start = performance.now() - 1500;
      resize();
    }
  }
  return { show, motion, resize };
}
