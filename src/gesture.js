import { createPoseFilter } from './pose.js';
import { loadRecognizer } from './model-loader.js';

const messages = {
  off: '摄像头已关闭',
  loading: '正在准备手势资源…',
  starting: '正在请求摄像头权限…',
  ready: '手势识别已开启，请举起一只手',
  denied: '摄像头权限未开启，可用下方按钮互动',
  unavailable: '手势识别暂不可用，可用下方按钮互动',
  slow: '帧率过低，手势已关闭，可用下方按钮互动',
};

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
  const report = (state, message = messages[state], progress = null) =>
    onStatus({ state, message, progress });

  function stop(state = 'off', message) {
    const session = current;
    if (!session) return;
    current = null;
    session.abort.abort();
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
      session.video.remove?.();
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
    let lastCallback = lastFrame;
    // 只处理新送达的视频帧。旧浏览器回退到 currentTime。
    const observeFrames = typeof video.requestVideoFrameCallback === 'function';
    if (observeFrames) {
      const receive = (_now, metadata) => {
        if (current !== session) return;
        frameStamp = metadata.presentedFrames ?? metadata.mediaTime;
        lastCallback = host.performance.now();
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
      // 部分内置浏览器会中途停止派发视频帧回调，保留播放时间回退。
      const stamp = observeFrames && now - lastCallback < 700 ? frameStamp : video.currentTime;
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
      abort: new AbortController(),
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
    // 浏览器权限对话框和第三方初始化可能一直不返回。取消时立即结束
    // 当前 start()，异步任务若稍后返回，仍由同一 session 释放资源。
    const cancelled = new Promise((resolve) => {
      session.abort.signal.addEventListener('abort', () => resolve(), { once: true });
    });
    await Promise.race([activate(session), cancelled]);
  }

  async function activate(session) {
    const timeout = (ms, message) => {
      host.clearTimeout(session.timer);
      session.timer = host.setTimeout(() => {
        if (current === session) stop('unavailable', message);
      }, ms);
    };
    const onProgress = (message, progress) => {
      if (current !== session) return;
      if (message === '正在启动本机识别…') timeout(18000, '识别引擎启动超时，请重试或使用系统浏览器');
      report('loading', message, progress);
    };
    let preparing = true;
    try {
      timeout(90000, '手势资源加载超时，请检查网络后重试，也可直接点按');
      report('loading');
      if (current !== session) return;
      const model = await createRecognizer({ signal: session.abort.signal, onProgress });
      if (current !== session) return closeModel(model);
      session.model = model;
      preparing = false;
      if (host.document.hidden) return stop();
      timeout(45000, '等待相机授权超时，请重新开启手势');
      report('starting');
      if (current !== session) return;
      const stream = await host.navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } },
      });
      if (current !== session) return releaseStream(stream);
      session.stream = stream;
      for (const track of stream.getTracks()) track.addEventListener('ended', session.ended);
      timeout(10000, '摄像头未能播放，请关闭其他相机应用后重试');
      // iOS 内置浏览器可能冻结未挂入文档或 display:none 的视频。
      // 在视口内放置一个不透明度为零的静音内联元素，不展示相机画面。
      const video = (session.video = host.document.createElement('video'));
      video.autoplay = video.defaultMuted = video.muted = video.playsInline = true;
      for (const attr of ['muted', 'playsinline', 'webkit-playsinline', 'x5-playsinline'])
        video.setAttribute?.(attr, '');
      video.setAttribute?.('aria-hidden', 'true');
      video.setAttribute?.(
        'style',
        'position:fixed;top:0;left:0;width:2px;height:2px;opacity:0;pointer-events:none',
      );
      host.document.body?.append(video);
      video.srcObject = stream;
      await video.play();
      if (current !== session) return;
      host.clearTimeout(session.timer);
      recognize(session);
      report('ready');
    } catch (error) {
      if (current !== session) return;
      if (preparing) return stop('unavailable', '手势资源加载失败，请重试或用系统浏览器打开');
      if (!session.stream && ['NotAllowedError', 'SecurityError'].includes(error?.name))
        return stop('denied');
      if (!session.stream && error?.name === 'NotFoundError')
        return stop('unavailable', '未找到摄像头，可用下方按钮互动');
      stop('unavailable', '摄像头无法启动，请关闭其他相机应用或用系统浏览器打开');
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
