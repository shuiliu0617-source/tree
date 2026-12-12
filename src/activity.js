import qrcode from '../vendor/qrcode.mjs';

export function cleanSettings(input = {}) {
  const text = (v) => (typeof v === 'string' ? v.trim() : '');
  const accent = text(input.primaryColor);
  return {
    merchant: text(input.merchant) || '冬日橱窗',
    greeting: text(input.greeting) || '愿你心中有暖，眼里有光。',
    primaryColor: /^#[a-f0-9]{6}$/i.test(accent) ? accent : '#F3D296',
    activityUrl: text(input.activityUrl),
    confirmedActivityUrl: text(input.confirmedActivityUrl),
    endsAt: input.endsAt == null || typeof input.endsAt === 'string' ? text(input.endsAt) : 'invalid',
  };
}

function timestamp(value) {
  const m =
    /^(\d{4})-(0[1-9]|1[012])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.exec(
      value,
    );
  if (!m || new Date(Date.UTC(+m[1], +m[2], 0)).getUTCDate() < +m[3]) return NaN;
  return Date.parse(value);
}

// No activity link can be enabled from the query string, storage, or a URL alone.
export function inspectActivity(settings, now = Date.now()) {
  const { activityUrl: raw, confirmedActivityUrl, endsAt } = settings;
  if (!raw) return { reason: '未配置活动链接，仅显示本地示例卡。' };
  if (raw !== confirmedActivityUrl) return { reason: '链接尚未确认或两处填写不一致，仅显示示例卡。' };
  const invalid = { reason: '请填写可公开访问的 HTTPS 活动链接。当前仅显示示例卡。' };
  if (!/^https:\/\//i.test(raw) || /[\s\\]/.test(raw)) return invalid;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return invalid;
  }
  const host = url.hostname.toLowerCase();
  if (
    url.username ||
    url.password ||
    !host.includes('.') ||
    /^\d+(\.\d+){3}$/.test(host) ||
    /(^|\.)(localhost|test|invalid|internal|local|example|example\.com|example\.net|example\.org)\.?$/.test(
      host,
    )
  )
    return invalid;
  const end = endsAt ? timestamp(endsAt) : Infinity;
  if (Number.isNaN(end)) return { reason: '截止时间或时区格式有误，仅显示示例卡。' };
  if (end <= now) return { reason: '已到截止时间，活动入口已收起。' };
  // Use the same ASCII serialization for both the code and the button.
  return { activity: { url: url.href, end } };
}

export function activityFor(settings, now = Date.now()) {
  return inspectActivity(settings, now).activity ?? null;
}

// Matrix is generated locally after the animation. Five full modules of white all around.
export function makeCode(url) {
  const qr = qrcode(0, 'M');
  qr.addData(url, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  const side = n + 10;
  const unit = Math.floor(Math.min(276, window.innerWidth * 0.7) / side);
  if (unit < 2) throw new RangeError('活动链接过长，请使用更短的官方链接');
  const code = document.createElement('canvas');
  code.setAttribute('role', 'img');
  code.setAttribute('aria-label', '活动二维码，可用另一部手机扫描');
  code.width = code.height = side * unit;
  const ctx = code.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, code.width, code.height);
  ctx.fillStyle = '#000';
  for (let row = 0; row < n; row++)
    for (let col = 0; col < n; col++) {
      if (qr.isDark(row, col)) ctx.fillRect((5 + col) * unit, (5 + row) * unit, unit, unit);
    }
  return code;
}
