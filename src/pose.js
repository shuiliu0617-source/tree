// MediaPipe 的分类器没有 OK 类别。优先用手部三维坐标判断指节伸屈，
// 用图像坐标复核指尖是否接触；仅有 HandLandmarker 输出时也能工作。
function valid(points) {
  return (
    points?.length === 21 &&
    points.every((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y) && Number.isFinite(p?.z ?? 0))
  );
}

function distances(points, flat = false) {
  const d = (a, b) => {
    const p = points[a],
      q = points[b];
    return Math.hypot(p.x - q.x, p.y - q.y, flat ? 0 : (p.z ?? 0) - (q.z ?? 0));
  };
  // 掌长和掌宽取较大值，用于消除手的大小与远近对阈值的影响。
  const scale = Math.max(d(0, 9), d(5, 17));
  if (!(scale > 0)) return null;
  return (a, b) => d(a, b) / scale;
}

function finger(d, base) {
  const length = d(base, base + 1) + d(base + 1, base + 2) + d(base + 2, base + 3);
  const alignment = d(base, base + 3) / length;
  const reach = d(0, base + 3) / d(0, base + 1);
  return {
    straight: alignment > 0.82 && reach > 1.15,
    raised: alignment > 0.76 && reach > 1.09,
    bent: alignment < 0.71 && reach < 1.02,
    curled: alignment < 0.84 && reach < 1.09,
    hooked: alignment < 0.84 || reach < 1.14,
  };
}

// 拇指尖 4 与食指尖 8 靠近，食指中节 6 仍应与拇指尖拉开，形成圆圈。
// 同时要求另外三指展开，以排除握拳碰指、捏取及食指指向等动作。
function isLoop(d) {
  const gap = d(4, 8);
  return gap < 0.3 && gap < d(4, 6) * 0.7 && d(4, 6) > 0.2 && d(4, 5) > 0.24;
}

function classify(d, image, recognized, score) {
  const fingers = [5, 9, 13, 17].map((i) => finger(d, i));
  const straight = fingers.filter((f) => f.straight).length;
  const bent = fingers.filter((f) => f.bent).length;
  const others = fingers.slice(1);
  const near = image && distances(image, true);
  // 指尖在画面中相触时，估计深度可能偏差较大，不能只看三维距离。
  const loop = near ? isLoop(near) : isLoop(d);
  if (
    loop &&
    others.every((f) => f.raised) &&
    others.filter((f) => f.straight).length >= 2 &&
    (fingers[0].hooked || (near && finger(near, 5).hooked))
  )
    return 'ok';

  // 张掌要求食指也朝外，避免尚未捏拢的 OK 被识别为张掌。
  if (
    straight >= 3 &&
    fingers[0].raised &&
    !loop &&
    bent === 0 &&
    (fingers.every((f) => f.raised) || (recognized === 'tree' && score >= 0.55))
  )
    return 'tree';

  const curled = fingers.every((f) => f.curled) && bent >= 3;
  const modelClosed =
    (recognized === 'thumb' || recognized === 'fist') &&
    score >= 0.55 &&
    bent >= 2 &&
    fingers.every((f) => !f.raised);
  if (!curled && !modelClosed) return null;

  // 拳头和点赞都有四指内收，必须再检查拇指是否伸直并离开拳面。
  const extended = d(2, 4) > 0.85 * (d(2, 3) + d(3, 4)) && d(0, 4) > d(0, 3) * 1.05;
  const away = d(4, 5) > 0.52 && d(4, 9) > 0.7 && d(0, 4) > 1.19;
  const likelyThumb = recognized === 'thumb' && score >= 0.55 && d(4, 5) > 0.46 && d(4, 9) > 0.58;
  if (extended && (away || likelyThumb)) {
    // 仅图像坐标有明确的上下方向。排除明显朝下的倒赞。
    if (
      near &&
      image[4].y - image[2].y > 0.5 * Math.hypot(image[4].x - image[2].x, image[4].y - image[2].y)
    )
      return null;
    return 'thumb';
  }
  const tucked = d(4, 9) < 0.87 && d(4, 5) < 0.65 && d(0, 4) < 1.46;
  if (tucked && !away && !(extended && d(4, 5) > 0.52)) return 'fist';
  return null;
}

export function readHand(result) {
  const top = result?.gestures?.[0]?.[0];
  const label = top?.categoryName;
  const score = top?.score ?? 0;
  const image = result?.landmarks?.[0];
  const world = result?.worldLandmarks?.[0];
  const landmarks = valid(image) ? image : [];
  const metric = (valid(world) && distances(world)) || (landmarks.length && distances(landmarks));
  const seen = landmarks.length === 21 || !!metric || !!top;
  const recognized =
    label === 'Open_Palm'
      ? 'tree'
      : label === 'Closed_Fist'
        ? 'fist'
        : label === 'Thumb_Up'
          ? 'thumb'
          : null;
  // 横转的拳头可能得到低分的“倒赞”。只拦截分类器有把握的非目标动作。
  const other = !!label && label !== 'None' && !recognized && score >= 0.55;
  let form = null;
  if (!other) {
    if (metric) form = classify(metric, landmarks.length ? landmarks : null, recognized, score);
    else if (score >= 0.65 && !image?.length && !world?.length) form = recognized;
    if (label === 'Thumb_Down' && form === 'thumb') form = null;
  }

  let hint = seen ? '请保持一个手势' : '请举起一只手';
  if (!form && landmarks.length) {
    const xs = landmarks.map((p) => p.x),
      ys = landmarks.map((p) => p.y);
    if (landmarks.some((p) => p.x < 0.018 || p.x > 0.982 || p.y < 0.018 || p.y > 0.982))
      hint = '手放到画面中间';
    else if (Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < 0.14)
      hint = '请靠近摄像头';
    else if (other) hint = '请换一个手势';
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
