// 只缓存已校验的模型和运行库。关闭相机时仍销毁识别器，缓存中不含视频或识别结果。
const bytesCache = new Map();
const root = new URL('../vendor/mediapipe/', import.meta.url);

// 跨次打开只存校验通过的公开资源。微信或隐私模式下即使缓存被禁用也能启动。
async function fromDisk(key) {
  if (!key || !globalThis.caches) return null;
  let timer;
  try {
    const get = async () => {
      const cache = await caches.open('palm-tree-model-v2');
      const response = await cache.match(key);
      return response ? new Uint8Array(await response.arrayBuffer()) : null;
    };
    return await Promise.race([
      get(),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), 700);
      }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
async function remember(key, bytes) {
  if (!key) return;
  try {
    const cache = await caches.open('palm-tree-model-v2');
    await cache.put(key, new Response(bytes));
  } catch {
    /* 存储不足不影响当次使用。 */
  }
}

function check(signal) {
  if (signal.aborted) throw new DOMException('已取消', 'AbortError');
}

// 部分 WebView 支持 fetch 但没有流式读取。此时只在文件读完时更新进度。
async function download(url, signal, report) {
  const request = new AbortController();
  const cancel = () => request.abort();
  signal.addEventListener('abort', cancel, { once: true });
  let timer;
  const watch = () => {
    clearTimeout(timer);
    timer = setTimeout(cancel, 18000);
  };
  try {
    watch();
    const response = await fetch(url, { signal: request.signal, credentials: 'same-origin' });
    if (!response.ok) throw new Error('下载失败');
    const reader = response.body?.getReader?.();
    if (!reader) return new Uint8Array(await response.arrayBuffer());
    const chunks = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      check(signal);
      watch();
      chunks.push(value);
      length += value.byteLength;
      report(length, chunks[0][0] === 0x1f);
    }
    const data = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      data.set(chunk, offset);
      offset += chunk.length;
    }
    return data;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

async function unpack(bytes, info) {
  // 某些静态托管会主动解码 gzip。按文件头决定是否还需要解压。
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  }
  if (info) {
    if (bytes.length !== info.raw) throw new Error('文件不完整');
    if (globalThis.crypto?.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
      if (hash !== info.sha256) throw new Error('文件校验失败');
    }
  }
  return bytes;
}

async function prepare(files, manifest, signal, onProgress) {
  const compressed =
    typeof DecompressionStream === 'function' && typeof Blob.prototype.stream === 'function';
  const jobs = [files.wasmBinaryPath, new URL('gesture_recognizer.task', root).href].map((path) => {
    const name = path.split('/').pop();
    const info = manifest?.[name];
    const gzip = compressed && !!info;
    return { name, path, info, gzip, loaded: 0, total: gzip ? info.gzip : info?.raw };
  });
  let previous = '';
  function update(retry = false) {
    check(signal);
    const total = jobs[0].total + jobs[1].total;
    const percent = total ? Math.floor((100 * (jobs[0].loaded + jobs[1].loaded)) / total) : null;
    const message =
      (retry ? '重试下载' : '准备手势资源') + (percent === null ? '…' : ' ' + percent + '%');
    if (previous !== message) {
      previous = message;
      onProgress(message, percent === null ? null : percent / 100);
    }
  }
  async function load(job) {
    const cached = bytesCache.get(job.path);
    const cacheKey = job.info && job.path + '?revision=' + job.info.sha256;
    let dataFromDisk;
    if (!cached) {
      try {
        const stored = await fromDisk(cacheKey);
        if (stored) dataFromDisk = await unpack(stored, job.info);
      } catch {
        /* 过期或不完整，重新请求。 */
      }
    }
    check(signal);
    if (cached || dataFromDisk) {
      job.loaded = job.total;
      update();
      if (dataFromDisk) bytesCache.set(job.path, dataFromDisk);
      return cached || dataFromDisk;
    }
    // 压缩包缺失、校验失败或解压不可用时，单独回退该文件。旧机型直接读原件。
    for (let attempt = 0; attempt < 2; attempt++) {
      check(signal);
      const gzip = job.gzip && attempt === 0;
      const path = gzip ? new URL('packed/' + job.name + '.gz', root) : job.path;
      if (attempt) {
        job.total = job.info?.raw;
        job.loaded = 0;
        update(true);
      }
      try {
        const bytes = await download(path, signal, (length, stillCompressed) => {
          if (gzip && !stillCompressed) job.total = job.info.raw;
          job.loaded = Math.min(length, job.total ?? length);
          update();
        });
        check(signal);
        const data = await unpack(bytes, job.info);
        check(signal);
        bytesCache.set(job.path, data);
        void remember(cacheKey, bytes);
        job.loaded = job.total;
        update();
        return data;
      } catch (error) {
        check(signal);
        if (attempt) throw error;
      }
    }
  }
  return Promise.all(jobs.map(load));
}

// MediaPipe 的加载器通过全局 ModuleFactory 启动。串行创建，避免关闭后立刻
// 重开时两次初始化互相覆盖。每个实例只持有本次使用的临时 WASM 地址。
let initializing = Promise.resolve();
export async function loadRecognizer({ signal, onProgress }) {
  const [{ FilesetResolver, GestureRecognizer }, manifest] = await Promise.all([
    import('../vendor/mediapipe/vision_bundle.mjs'),
    import('../vendor/mediapipe/packed/manifest.js').then((m) => m.default).catch(() => null),
  ]);
  check(signal);
  const files = await FilesetResolver.forVisionTasks(new URL('wasm', root).href);
  check(signal);
  const [wasm, model] = await prepare(files, manifest, signal, onProgress);
  check(signal);
  onProgress('正在启动本机识别…', null);
  const start = initializing.then(async () => {
    check(signal);
    const binary = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
    const release = () => URL.revokeObjectURL(binary);
    signal.addEventListener('abort', release, { once: true });
    try {
      return await GestureRecognizer.createFromOptions(
        { ...files, wasmBinaryPath: binary },
        {
          baseOptions: { modelAssetBuffer: model, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.45,
          minHandPresenceConfidence: 0.46,
          minTrackingConfidence: 0.45,
        },
      );
    } finally {
      signal.removeEventListener('abort', release);
      release();
    }
  });
  // 第三方初始化无法强制中断。即使脚本响应永久挂起，也不要阻断下次重试。
  initializing = new Promise((resolve) => {
    const release = () => {
      signal.removeEventListener('abort', release);
      resolve();
    };
    signal.addEventListener('abort', release, { once: true });
    start.then(release, release);
  });
  return start;
}
