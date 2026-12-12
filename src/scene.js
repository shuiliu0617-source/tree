import { createWishes } from './wishes.js';
import { landscape } from './winter.js';
import { growPine } from './pine.js';
import { threeRenderer, flatRenderer, snowfall } from './render.js';

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const ease = (n) => n * n * (3 - 2 * n);

export function createScene({ onRotate, onSlow }) {
  const stage = document.querySelector('#stage'),
    root = document.querySelector('#window');
  const snow = snowfall(document.querySelector('#snow'));
  const sky = document.querySelector('#winter');
  const groups = growPine();
  const wishes = createWishes(document.querySelector('#wish-art'));
  let formId = 'tree';
  let frame,
    renderer,
    canvas = document.querySelector('#pine');
  let level =
    navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 3
      ? 0
      : navigator.hardwareConcurrency <= 6 || matchMedia('(pointer:coarse)').matches
        ? 1
        : 2;
  const qualities = [
    { density: 0.32, ratio: 1 },
    { density: 0.64, ratio: 1.45 },
    { density: 1, ratio: 2 },
  ];
  function fallback() {
    const replacement = canvas.cloneNode();
    canvas.replaceWith(replacement);
    canvas = replacement;
    renderer = flatRenderer(canvas, groups);
    level = 0;
    root.dataset.renderer = '2d';
  }
  try {
    if (!canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' }))
      throw new Error();
    renderer = threeRenderer(canvas, groups);
    root.dataset.renderer = 'three';
    canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault();
        fallback();
        resize();
      },
      { once: true },
    );
  } catch {
    fallback();
  }

  let gestureReady = false,
    transition = null;
  let time = 0,
    angle = 0,
    wantedAngle = 0,
    progress = 0,
    target = 0,
    focus = 0;
  let reduced = matchMedia('(prefers-reduced-motion: reduce)').matches,
    frozen = false,
    dirty = true;
  let previous = 0,
    sampleStart = 0,
    samples = 0,
    slow = 0,
    opening = null,
    lastSnow = -Infinity;
  function setQuality() {
    const { density, ratio } = qualities[level],
      dpr = Math.min(
        Math.max(devicePixelRatio, level === 2 ? 1.42 : 1),
        ratio,
        Math.sqrt(4000000 / (frame.w * frame.h)),
      );
    renderer.resize(frame, density, dpr);
    snow.resize(frame, density, dpr);
    root.dataset.density = String(density);
    dirty = true;
    lastSnow = -Infinity;
  }
  function resize() {
    const w = root.clientWidth,
      h = root.clientHeight;
    const r = stage.getBoundingClientRect();
    const mobile = r.width >= 0.9 * w;
    const unit = Math.min(r.height / 10, r.width / (mobile ? 8.1 : 7.85));
    frame = {
      w,
      h,
      x: r.left + r.width * 0.5,
      y: r.top - root.getBoundingClientRect().top + r.height * 0.5,
      unit,
      mobile,
    };
    landscape(sky, frame);
    wishes.resize();
    setQuality();
  }
  function measure(now) {
    if (!sampleStart) sampleStart = now;
    samples++;
    if (now - sampleStart < 2300) return;
    const fps = (samples * 1000) / (now - sampleStart);
    slow = fps < 12 ? slow + 1 : 0;
    if (fps < 28 && level > 0) {
      level--;
      setQuality();
    } else if (gestureReady && slow >= 2) onSlow();
    sampleStart = now;
    samples = 0;
  }
  function tick(now) {
    requestAnimationFrame(tick);
    if (document.hidden || (frozen && !dirty)) return;
    if (reduced && !dirty && !opening) return;
    const elapsed = previous ? now - previous : 16;
    // Avoid running continuously at 120 Hz on high refresh rate displays.
    if (!dirty && elapsed < (root.dataset.renderer === '2d' ? 48 : 15)) return;
    const dt = Math.min(80, elapsed) * 0.001;
    previous = now;
    dirty = false;
    if (!reduced && !frozen) {
      measure(now);
      time += dt;
      angle += (wantedAngle - angle) * (1 - Math.exp(-dt * 12));
      if (transition) {
        // 手势切换优先给出视觉响应。换向时只走剩余距离，避免回到起点。
        const p = clamp((now - transition.start) / transition.duration, 0, 1);
        const curve = transition.gesture ? 1 - (1 - p) ** 2 : ease(p);
        progress = transition.from + (target - transition.from) * curve;
        if (p === 1) {
          progress = target;
          transition = null;
        }
      }
    } else {
      angle = wantedAngle;
      progress = target;
      transition = null;
    }
    if (opening) {
      const p = reduced ? 1 : clamp((now - opening.start) / 850, 0, 1);
      focus = ease(p);
    }
    renderer.draw({ time, angle, blend: progress, focus });
    if (time - lastSnow > 1 / 34) {
      snow.draw(time);
      lastSnow = time;
    }
    if (opening && focus >= 1) {
      const done = opening.done;
      opening = null;
      frozen = true;
      done();
    }
  }
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(root);
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    previous = 0;
    sampleStart = 0;
    samples = 0;
    dirty = true;
  });
  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    if (drag || e.button !== 0 || opening || frozen) return;
    drag = { id: e.pointerId, start: e.clientX, base: wantedAngle, moved: false };
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.start;
    if (!drag.moved && Math.abs(dx) < 5) return;
    drag.moved = true;
    wantedAngle = drag.base + dx / (frame.unit * 1.9);
    dirty = true;
  });
  stage.addEventListener('lostpointercapture', (e) => {
    if (drag && drag.id === e.pointerId) {
      if (drag.moved) onRotate();
      drag = null;
    }
  });
  stage.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key) || opening || frozen) return;
    e.preventDefault();
    wantedAngle += e.key === 'ArrowLeft' ? -0.32 : 0.32;
    if (!e.repeat) onRotate();
    dirty = true;
  });
  resize();
  requestAnimationFrame(tick);
  return {
    gestures(value) {
      gestureReady = value;
      sampleStart = 0;
      samples = 0;
      slow = 0;
    },
    pose(form, gesture = false) {
      formId = form;
      const art = ['thumb', 'ok', 'fist'].includes(form);
      wishes.show(art ? form : null);
      target = form === 'tree' ? 0 : 1;
      root.dataset.pose = form;
      root.classList.toggle('has-art', art);
      transition = {
        from: progress,
        gesture,
        start: performance.now(),
        duration: Math.max(120, Math.abs(target - progress) * (gesture ? 395 : 770)),
      };
      dirty = true;
    },
    motion(value) {
      reduced = value;
      wishes.motion(value);
      dirty = true;
      sampleStart = 0;
      samples = 0;
      lastSnow = -Infinity;
    },
    gather(done) {
      wishes.show(null);
      root.classList.add('opening');
      opening = { start: performance.now(), done };
      dirty = true;
    },
    restore() {
      root.classList.remove('opening');
      if (root.classList.contains('has-art')) wishes.show(formId);
      frozen = false;
      focus = 0;
      dirty = true;
      previous = 0;
      sampleStart = 0;
      samples = 0;
    },
  };
}
