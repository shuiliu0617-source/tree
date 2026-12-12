import { createPoseFilter } from './pose.js';

const messages = {
  off: '摄像头已关闭',
  starting: '正在开启手势…',
  ready: '握拳聚成树，张开手掌散成星沙',
  denied: '摄像头权限未开启，可用下方按钮互动',
  unavailable: '手势识别暂不可用，可用下方按钮互动',
  slow: '帧率过低，手势已关闭，可用下方按钮互动',
};

async function loadRecognizer() {
  // 授权并能播放视频后才加载本地模块、WASM 和模型。
  const { FilesetResolver, GestureRecognizer } = await import('../vendor/mediapipe/vision_bundle.mjs');
  const assets = new URL('../vendor/mediapipe/', import.meta.url);
  const files = await FilesetResolver.forVisionTasks(new URL('wasm', assets).href);
  return GestureRecognizer.createFromOptions(files, {
    baseOptions: { modelAssetPath: new URL('gesture_recognizer.task', assets).href, delegate: 'CPU' },
    runningMode: 'VIDEO',
    numHands: 1,
    minHandDetectionConfidence: 0.45,
    minHandPresenceConfidence: 0.46,
    minTrackingConfidence: 0.45,
  });
}

function releaseStream(stream) {
  for (const track of stream.getTracks()) track.stop();
}

function closeModel(model) {
  // WASM 异常时 close 也可能失败。先停止摄像头，保证仍可手动互动。
  try {
    model?.close();
  } catch {
    /* 已停止轨道 */
  }
}

export function createGestureController(
  { onStatus, onPose, onFeedback = () => {} },
  { host = globalThis, createRecognizer = loadRecognizer } = {},
) {
  // 独立区分每次开启。迟到的授权结果或模型只能释放自己的资源。
  let current = null;
  const report = (state, message = messages[state]) => onStatus({ state, message });

  function stop(state = 'off', message) {
    const session = current;
    if (!session) return;
    current = null;
    host.removeEventListener('pagehide', session.exit);
    host.document.removeEventListener('visibilitychange', session.visibility);
    host.clearTimeout(session.timer);
    if (session.frame != null) host.cancelAnimationFrame(session.frame);
    if (session.videoFrame != null) session.video?.cancelVideoFrameCallback?.(session.videoFrame);
    if (session.stream) {
      for (const track of session.stream.getTracks()) {
        track.removeEventListener('ended', session.ended);
      }
      releaseStream(session.stream);
    }
    if (session.video) {
      session.video.pause();
      session.video.srcObject = null;
    }
    closeModel(session.model);
    report(state, message);
  }

  function recognize(session) {
    const filter = (session.filter = createPoseFilter());
    const { video, model } = session;
    let lastFrame = host.performance.now();
    let frameStamp = -1,
      interval = 38;
    const startTime = lastFrame;
    // 只处理新送达的视频帧。旧浏览器回退到 currentTime。
    const observeFrames = typeof video.requestVideoFrameCallback === 'function';
    if (observeFrames) {
      const receive = (_now, metadata) => {
        if (current !== session) return;
        frameStamp = metadata.presentedFrames ?? metadata.mediaTime;
        session.videoFrame = video.requestVideoFrameCallback(receive);
      };
      session.videoFrame = video.requestVideoFrameCallback(receive);
    }
    let lastTime = -1,
      windowStart,
      count = 0;
    const tick = () => {
      if (current !== session) return;
      const now = host.performance.now();
      if (now - lastFrame > 3000) return stop('slow');
      // 部分浏览器不会给未插入文档的视频派发回调，保留播放时间回退。
      const received = frameStamp !== -1;
      const stamp =
        received || (observeFrames && now - startTime < 700) ? frameStamp : video.currentTime;
      if (now - lastFrame >= interval && video.readyState >= 2 && stamp !== lastTime) {
        lastTime = stamp;
        lastFrame = now;
        let result;
        try {
          result = model.recognizeForVideo(video, now);
        } catch {
          return stop('unavailable');
        }
        if (windowStart === undefined) windowStart = now;
        count += 1;
        const elapsed = now - windowStart;
        if (elapsed >= 3000) {
          if ((count * 1000) / elapsed < 5) return stop('slow');
          windowStart = now;
          count = 0;
        }
        // 单次推理较长时主动为渲染留出余量，避免堆积过期画面。
        const cost = host.performance.now() - now;
        interval = 0.65 * interval + 0.35 * Math.min(90, Math.max(38, cost * 1.65));
        if (!session.paused && now >= session.resumeAfter) {
          const { event, feedback } = filter.step(result, now);
          onFeedback(feedback);
          if (event) onPose(event);
        }
      }
      if (current === session) session.frame = host.requestAnimationFrame(tick);
    };
    session.frame = host.requestAnimationFrame(tick);
  }

  async function start() {
    if (current) return;
    if (!host.isSecureContext)
      return report('unavailable', '手势需要 HTTPS 或 localhost，可用下方按钮互动');
    if (!host.navigator.mediaDevices?.getUserMedia || host.document.hidden) return report('unavailable');

    const session = {
      paused: false,
      resumeAfter: 0,
      exit: () => stop(),
      visibility: () => {
        if (host.document.hidden) stop();
      },
      ended: () => {
        if (current === session) stop('unavailable');
      },
    };
    current = session;
    host.addEventListener('pagehide', session.exit);
    host.document.addEventListener('visibilitychange', session.visibility);
    report('starting');
    try {
      const stream = await host.navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } },
      });
      if (current !== session) return releaseStream(stream);
      session.stream = stream;
      for (const track of stream.getTracks()) track.addEventListener('ended', session.ended);
      session.timer = host.setTimeout(session.ended, 45000);

      const video = (session.video = host.document.createElement('video'));
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      await video.play();
      if (current !== session) return;
      report('loading', '正在加载手势模型…');
      const model = await createRecognizer();
      if (current !== session) return closeModel(model);
      session.model = model;
      host.clearTimeout(session.timer);
      recognize(session);
      report('ready');
    } catch (error) {
      if (current !== session) return;
      const denied = !session.stream && ['NotAllowedError', 'SecurityError'].includes(error?.name);
      if (!session.stream && error?.name === 'NotFoundError') {
        return stop('unavailable', '未找到摄像头，可用下方按钮互动');
      }
      stop(denied ? 'denied' : 'unavailable');
    }
  }

  return {
    start,
    stop,
    pause(value) {
      if (!current) return;
      current.paused = value;
      current.filter?.reset();
    },
    manual() {
      if (!current) return;
      current.filter?.reset();
      current.resumeAfter = host.performance.now() + 450;
      onFeedback({ landmarks: [], candidate: null, pose: null, progress: 0, hint: '已手动切换' });
    },
    get active() {
      return current !== null;
    },
  };
}
