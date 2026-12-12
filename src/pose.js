// 距离取自 MediaPipe 的三维手部关键点。各项都除以手自身的尺寸，
// 不用画面朝向猜左右手，也不依赖手指恰好指向屏幕上方。
function fingerShape(points) {
  if (points?.length !== 21) return null;
  const distance = (a, b) => {
    const p = points[a],
      q = points[b];
    return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
  };
  const palm = distance(0, 9);
  if (!(palm > 0)) return null;
  let straight = 0,
    bent = 0,
    partlyBent = 0;
  for (const first of [5, 9, 13, 17]) {
    const length =
      distance(first, first + 1) + distance(first + 1, first + 2) + distance(first + 2, first + 3);
    const alignment = distance(first, first + 3) / length;
    const reach = distance(0, first + 3) / distance(0, first + 1);
    if (alignment > 0.82 && reach > 1.17) straight++;
    if (alignment < 0.71 && reach < 1.02) bent++;
    if (alignment < 0.83 && reach < 1.09) partlyBent++;
  }
  const tucked = distance(4, 9) < palm * 0.95 && distance(0, 4) < palm * 1.48;
  return { straight, bent, partlyBent, tucked };
}

export function readHand(result) {
  const top = result.gestures?.[0]?.[0];
  const label = top?.categoryName;
  const score = top?.score ?? 0;
  const landmarks = result.landmarks?.[0] ?? [];
  const shape = fingerShape(result.worldLandmarks?.[0]);
  const seen = landmarks.length === 21 || !!shape || !!top;
  let form = null;
  const recognized = label === 'Open_Palm' ? 'sand' : label === 'Closed_Fist' ? 'tree' : null;
  const other = label && label !== 'None' && !recognized && score >= 0.42;
  // 高置信度的非目标动作（点赞、比耶、单指等）不使用几何推断覆盖。
  if (!other) {
    if (recognized && score >= 0.65) form = recognized;
    else if (shape) {
      const { straight, bent, partlyBent, tucked } = shape;
      const palm = straight >= 3 && bent === 0;
      const fist = bent >= 3 && partlyBent === 4 && straight === 0 && tucked;
      if (palm && recognized !== 'tree') form = 'sand';
      if (fist && recognized !== 'sand') form = 'tree';
      // 部分关节被挡住时，要求模型和手指形状提供一致证据。
      if (score >= 0.48 && recognized === 'sand' && straight >= 3 && bent <= 1) form = 'sand';
      if (score >= 0.48 && recognized === 'tree' && bent >= 2 && straight === 0 && tucked) form = 'tree';
    }
  }
  let hint = seen ? '请张掌或握拳' : '请举起一只手';
  if (seen && !form && landmarks.length === 21) {
    const xs = landmarks.map((p) => p.x),
      ys = landmarks.map((p) => p.y);
    if (landmarks.some((p) => p.x < 0.018 || p.x > 0.982 || p.y < 0.018 || p.y > 0.982))
      hint = '手放到画面中间';
    else if (Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < 0.14)
      hint = '请靠近摄像头';
    else if (other) hint = '请张掌或握拳';
    else hint = '请让手掌朝向镜头';
  }
  return { landmarks, form, seen, other, hint };
}

// 至少三次不同视频帧投票。一个不确定帧不清空累积，明确反向立刻重新计时。
// 没手时不能接着凑票，稳定形态交给场景保留，无需持续举手。
export function createPoseFilter() {
  let candidate = null,
    latched = null,
    since = 0,
    lastHit = -Infinity,
    votes = 0,
    weak = 0;
  const threshold = 100;
  function clear() {
    candidate = null;
    votes = 0;
    weak = 0;
  }
  function reset() {
    clear();
    latched = null;
    lastHit = -Infinity;
  }
  function step(result, now) {
    const { landmarks, form, seen, other, hint } = readHand(result);
    if (now - lastHit > 230) reset();
    let event = null;
    if (!form) {
      if (!seen || other || ++weak > 1 || now - lastHit > 120) clear();
    } else {
      if (form !== candidate || (weak && now - lastHit > 165)) {
        clear();
        candidate = form;
        since = now;
      }
      weak = 0;
      lastHit = now;
      votes++;
      if (form !== latched && votes >= 3 && now - since >= threshold) {
        latched = form;
        event = form;
      }
    }
    const pose = latched && latched === candidate ? latched : null;
    const progress = pose
      ? 1
      : candidate
        ? Math.min(0.95, votes / 3, 0.18 + (0.82 * (lastHit - since)) / threshold)
        : 0;
    return { event, feedback: { landmarks, pose, candidate, progress, hint } };
  }
  return { step, reset };
}
