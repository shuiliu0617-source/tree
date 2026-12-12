// 只接收当前一只手的关键点，不接触相机、视频帧或存储。
const chains = [
  [0, 1, 2, 3, 4],
  [2, 5, 6, 7, 8],
  [5, 9, 10, 11, 12],
  [9, 13, 14, 15, 16],
  [13, 17, 18, 19, 20],
  [17, 0],
];
const names = { tree: '张掌', thumb: '点赞', ok: 'OK', fist: '握拳' };
const effects = { tree: '圣诞树', thumb: '你真棒', ok: '学业有成', fist: '身体健康' };
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

function drawHand(ctx, points, positions) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (let i = 0; i < 21; i++) {
    const point = points[i];
    const x = (1 - (point.x ?? point[0])) * width;
    const y = (point.y ?? point[1]) * height;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    positions[i * 2] = x;
    positions[i * 2 + 1] = y;
  }

  // 放大小手势，同时保留左右移动的方向，并避免指尖超出小窗。
  const scale = Math.min(2.5, (width - 24) / (right - left), (height - 24) / (bottom - top));
  const dx = clamp(((1 - scale) * (left + right)) / 2, 12 - scale * left, width - 12 - scale * right);
  const dy = clamp(((1 - scale) * (top + bottom)) / 2, 12 - scale * top, height - 12 - scale * bottom);
  for (let i = 0; i < 42; i += 2) {
    positions[i] = positions[i] * scale + dx;
    positions[i + 1] = positions[i + 1] * scale + dy;
  }
  ctx.beginPath();
  for (const chain of chains) {
    ctx.moveTo(positions[chain[0] * 2], positions[chain[0] * 2 + 1]);
    for (let i = 1; i < chain.length; i++)
      ctx.lineTo(positions[chain[i] * 2], positions[chain[i] * 2 + 1]);
  }
  ctx.lineWidth = 3.8;
  ctx.strokeStyle = '#f5c691';
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 21; i++) {
    const r = i % 4 === 0 ? 6 : 4.1;
    const x = positions[i * 2];
    const y = positions[i * 2 + 1];
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.fillStyle = '#ffe1a9';
  ctx.fill();
}

export function createHandFeedback() {
  const panel = document.createElement('div');
  panel.hidden = true;
  panel.id = 'hand-feedback';
  panel.innerHTML = `
    <div class="hand-view" aria-hidden="true">
      <svg><use href="#i-hand" /></svg>
      <canvas width="240" height="180"></canvas>
    </div>
    <div class="hand-copy">
      <span class="hand-label"></span>
      <span class="hand-tip"></span>
      <span class="hand-track" aria-hidden="true"><span></span></span>
    </div>
    <span class="hand-announcement" role="status" aria-atomic="true"></span>`;
  document.querySelector('.guide').append(panel);
  const canvas = panel.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const label = panel.querySelector('.hand-label');
  const tip = panel.querySelector('.hand-tip');
  const bar = panel.querySelector('.hand-track span');
  const announcement = panel.querySelector('.hand-announcement');
  const positions = new Float32Array(42);
  let lastSeen, lastDraw, lastSuccess, lastProgress;

  function update({ landmarks, candidate, pose, progress = 0, hint }) {
    if (panel.hidden) return;
    const now = performance.now();
    const seen = landmarks?.length === 21;
    if (seen) {
      lastSeen = now;
      // 只在有新数据时绘制，不另开动画循环。
      if (ctx && now - lastDraw >= 33) {
        drawHand(ctx, landmarks, positions);
        lastDraw = now;
      }
    } else if (now - lastSeen < 145) return;

    // 短暂漏检时保留上一个成功提示。新手势的进度仍立即反馈。
    if (pose) lastSuccess = now;
    else if (!candidate && now - lastSuccess < 185) return;
    const status = pose ? 'confirmed' : candidate ? 'holding' : seen ? 'visible' : 'waiting';
    if (panel.dataset.state !== status) {
      panel.dataset.state = status;
      if (!seen) {
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
        positions.fill(0);
      }
    }
    const title = pose
      ? names[pose] + '已识别'
      : candidate
        ? '请保持' + names[candidate]
        : hint || (seen ? '请保持手势' : '请举起一只手');
    const detail = pose ? effects[pose] : candidate ? '正在确认' : seen ? '手已入镜' : '等待入镜';
    if (label.textContent !== title) label.textContent = title;
    if (tip.textContent !== detail) tip.textContent = detail;
    const value = pose ? 1 : candidate ? clamp(progress, 0, 1) : 0;
    if (lastProgress !== value) {
      bar.style.transform = 'scaleX(' + value + ')';
      lastProgress = value;
    }
    // 读屏只播报确认结果。同一姿势保持期间不重复播报。
    if (pose && announcement.textContent !== title) announcement.textContent = title;
    if (!seen && now - lastSeen > 900 && announcement.textContent) announcement.textContent = '';
  }

  function show() {
    if (!panel.hidden) return;
    lastSeen = lastDraw = lastSuccess = -Infinity;
    panel.hidden = false;
    update({});
  }
  function hide() {
    if (panel.hidden) return;
    panel.hidden = true;
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    positions.fill(0);
    announcement.textContent = '';
  }
  return { show, hide, update };
}
