import { chimes } from './music.js';
import { createHandFeedback } from './hand-feedback.js';
import { createMetrics } from './metrics.js';
import { createGestureController } from './gesture.js';
import { activityFor, inspectActivity, cleanSettings, makeCode } from './activity.js';
import { createScene } from './scene.js';

const $ = (id) => document.getElementById(id);
async function startWindow() {
  let config;
  try {
    config = cleanSettings((await import('../config.js')).default);
  } catch {
    config = cleanSettings();
    $('storage').dataset.error = '配置读取失败，正在使用示例卡。';
  }
  const { merchant, greeting, primaryColor } = config;
  document.title = '掌心成树 · ' + merchant;
  $('merchant').textContent = $('signature').textContent = merchant;
  $('wish').textContent = greeting;
  const theme = document.documentElement.style;
  const rgb = primaryColor.match(/[a-f0-9]{2}/gi).map((v) => parseInt(v, 16));
  const dark = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 < 147;
  theme.setProperty(
    '--gold',
    dark ? 'color-mix(in srgb,' + primaryColor + ' 44%,#fff 56%)' : primaryColor,
  );
  theme.setProperty('--accent', primaryColor);
  if (dark) theme.setProperty('--ink', '#fff');

  const metrics = createMetrics();
  let pose = 'tree',
    busy = false,
    timer,
    expiryTimer;
  function notice(text) {
    clearTimeout(timer);
    $('notice').textContent = text;
    $('notice').hidden = false;
    if (text) timer = setTimeout(() => ($('notice').hidden = true), 4800);
    else $('notice').hidden = true;
  }
  const melody = chimes($('music'), notice);
  const captions = {
    tree: ['掌心成树', '轻点图标，或开启手势送祝福'],
    thumb: ['宝贝，你真棒！', '每一次小小的努力，都在闪闪发光'],
    ok: ['祝你学业有成！', '愿你翻开的每一页，都有新的发现'],
    fist: ['身体健健康康！', '愿你吃得香、睡得甜，每天都充满活力'],
    sand: ['漫天星沙', '愿每一颗星，都装着你的心愿'],
  };
  const feedback = createHandFeedback();
  const controller = createGestureController({
    onFeedback: (data) => feedback.update(data),
    onStatus({ state, message, progress }) {
      const loading = state === 'loading',
        preparing = loading || state === 'starting';
      const active = preparing || state === 'ready';
      const retry = state === 'denied' || state === 'unavailable' || state === 'slow';
      $('camera').setAttribute('aria-pressed', String(active));
      $('camera').querySelector('span').textContent = preparing
        ? '取消开启'
        : active
          ? '关闭手势'
          : retry
            ? '重试手势'
            : '开启手势';
      $('status').textContent =
        state === 'ready' ? '手势识别中' : state === 'starting' ? '等待摄像头' : '摄像头已关闭';
      $('privacy').dataset.state = state;
      $('window').dataset.camera = state;
      $('loader').hidden = !preparing;
      $('subtitle').hidden = active;
      if (preparing) {
        $('load-label').textContent = loading ? message || '正在准备手势识别' : '请允许使用摄像头';
        const bar = $('loader').querySelector('progress');
        if (Number.isFinite(progress)) bar.value = progress;
        else bar.removeAttribute('value');
      }
      scene.gestures(state === 'ready');
      if (state === 'ready') {
        feedback.show();
        controller.pause($('preferences').open);
      } else feedback.hide();
      if (
        retry &&
        /MicroMessenger/i.test(navigator.userAgent) &&
        (state === 'denied' || /摄像头/.test(message || ''))
      ) {
        notice('微信内未能开启摄像头。可直接点图标，或从右上角「···」选择在浏览器中打开。');
      } else notice(active || state === 'off' ? '' : message);
    },
    onPose: (form) => switchForm(form, true),
  });
  const scene = createScene({
    onRotate: () => metrics.record('interactions'),
    onSlow: () => controller.stop('slow'),
  });
  notice('');
  const motionPref = matchMedia('(prefers-reduced-motion: reduce)');
  function motion(value) {
    $('motion').checked = value;
    document.body.classList.toggle('reduce', value);
    scene.motion(value);
  }
  motion(motionPref.matches);
  if (motionPref.addEventListener) motionPref.addEventListener('change', (e) => motion(e.matches));
  else motionPref.addListener((e) => motion(e.matches));
  $('motion').addEventListener('change', (e) => motion(e.target.checked));

  function switchForm(form, fromGesture = false) {
    if (busy || $('preferences').open || !captions[form]) return;
    if (!fromGesture) controller.manual();
    if (form === pose) return;
    pose = form;
    for (const id of Object.keys(captions)) $(id).setAttribute('aria-pressed', String(id === form));
    $('title').textContent = captions[form][0];
    $('subtitle').textContent = captions[form][1];
    $('sand').querySelector('span').textContent = form === 'sand' ? '聚成树' : '散成星沙';
    $('sand')
      .querySelector('use')
      .setAttribute('href', form === 'sand' ? '#i-pine' : '#i-dust');
    $('stage').setAttribute(
      'aria-label',
      form === 'tree' ? '立体圣诞树，左右拖动或用方向键旋转' : captions[form][0],
    );
    $('greeting').textContent = form === 'tree' || form === 'sand' ? '圣诞快乐' : captions[form][0];
    scene.pose(form, fromGesture);
    if (!document.body.classList.contains('reduce') && $('title').animate)
      $('title').animate(
        [
          { opacity: 0.42, transform: 'translateY(5px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 385, easing: 'ease-out' },
      );
    melody(form);
    metrics.record('interactions');
  }
  for (const id of Object.keys(captions))
    $(id).onclick = () => switchForm(id === 'sand' && pose === 'sand' ? 'tree' : id);
  $('camera').onclick = () => {
    if (busy) return;
    if (controller.active) controller.stop();
    else controller.start();
  };
  const fs = $('fullscreen');
  if (!document.fullscreenEnabled) fs.hidden = true;
  fs.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      notice('此浏览器暂不支持全屏展示');
    }
  };
  document.addEventListener('fullscreenchange', () => {
    const active = !!document.fullscreenElement;
    fs.setAttribute('aria-label', (fs.title = active ? '退出全屏' : '全屏展示'));
    fs.querySelector('use').setAttribute('href', active ? '#i-collapse' : '#i-expand');
  });

  function updateStats() {
    const counts = metrics.snapshot();
    const { reason, activity } = inspectActivity(config);
    $('config-status').textContent = reason || '活动入口已启用 · ' + new URL(activity.url).hostname;
    for (const id of ['interactions', 'cards', 'clicks'])
      $(id).textContent = counts[id].toLocaleString('zh-CN');
    $('storage').textContent =
      ($('storage').dataset.error || '') +
      (counts.persistent
        ? '仅在当前浏览器、当前地址匿名累计。'
        : '本地存储不可用，请在离开前导出本页计数。');
  }
  $('settings').onclick = () => {
    if (busy) return;
    updateStats();
    controller.pause(true);
    $('preferences').showModal();
  };
  $('preferences').addEventListener('close', () => controller.pause(false));
  $('export').onclick = () => {
    updateStats();
    metrics.download();
  };
  window.addEventListener('storage', () => {
    if ($('preferences').open) updateStats();
  });
  for (const dialog of document.querySelectorAll('dialog')) {
    if (typeof dialog.showModal !== 'function') {
      dialog.classList.add('compat-dialog');
      Object.defineProperty(dialog, 'open', { get: () => dialog.hasAttribute('open') });
      dialog.showModal = () => {
        dialog.setAttribute('open', '');
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.querySelector('.close').focus();
      };
      dialog.close = () => {
        dialog.removeAttribute('open');
        dialog.dispatchEvent(new Event('close'));
      };
      dialog.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') dialog.close();
      });
    }
    dialog.querySelector('.close').onclick = () => dialog.close();
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });
  }
  function clearActivity() {
    clearTimeout(expiryTimer);
    $('card').classList.remove('live');
    $('sample').hidden = false;
    $('activity').hidden = true;
    $('visit').removeAttribute('href');
    $('qr').replaceChildren();
  }
  function enforceEnd() {
    const current = activityFor(config);
    if (!current) {
      clearActivity();
      return;
    }
    if (Number.isFinite(current.end))
      expiryTimer = setTimeout(enforceEnd, Math.min(60000, Math.max(1, current.end - Date.now())));
  }
  function fillActivity() {
    clearActivity();
    const current = activityFor(config);
    if (!current) return;
    try {
      $('qr').append(makeCode(current.url));
      $('qr-label').textContent = '用另一部手机扫码，或直接查看活动';
    } catch {
      $('qr-label').textContent = '此链接无法生成清晰的二维码，请直接查看活动';
    }
    $('visit').href = current.url;
    $('card').classList.add('live');
    $('sample').hidden = true;
    $('activity').hidden = false;
    $('end').hidden = !config.endsAt;
    $('end').textContent = config.endsAt
      ? '截止时间 ' + config.endsAt.replace('T', ' ').replace('Z', ' UTC')
      : '';
    enforceEnd();
  }
  $('open-card').onclick = () => {
    if (busy) return;
    busy = true;
    controller.stop();
    notice('');
    $('window').inert = true;
    melody('card');
    scene.gather(() => {
      $('window').inert = false;
      fillActivity();
      $('card').showModal();
      $('card').scrollTop = 0;
      metrics.record('cards');
    });
  };
  // The native close event can arrive a frame later than Esc. Restore the controls
  // as soon as the dialog loses 'open', before the next keyboard or pointer event.
  new MutationObserver(() => {
    if ($('card').open || !busy) return;
    clearActivity();
    scene.restore();
    busy = false;
    $('open-card').focus({ preventScroll: true });
  }).observe($('card'), { attributes: true, attributeFilter: ['open'] });
  $('visit').addEventListener('click', (event) => {
    if (!activityFor(config)) {
      event.preventDefault();
      clearActivity();
      return;
    }
    metrics.record('clicks');
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && $('card').open) {
      clearTimeout(expiryTimer);
      enforceEnd();
    }
  });
}
startWindow().catch(() => {
  $('notice').hidden = false;
  $('notice').textContent = '页面加载失败，请刷新或在手机自带浏览器打开。';
});
