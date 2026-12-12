// 同源浏览器累计值。只保存三项计数，不保存事件明细、时间或设备标识。
const storageKey = 'palm-tree:counts:v1';
const keys = ['interactions', 'cards', 'clicks'];

function readCounts(raw) {
  let saved;
  try {
    saved = JSON.parse(raw);
  } catch {
    // 损坏的数据按空计数处理。
  }
  const counts = {};
  for (const key of keys) {
    const value = saved?.[key];
    counts[key] = Number.isSafeInteger(value) && value >= 0 ? value : 0;
  }
  return counts;
}

function exportCsv({ interactions, cards, clicks, persistent }) {
  const now = new Date();
  const pad = (number) => String(number).padStart(2, '0');
  const date = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join('-');
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map(pad).join(':');
  const scope = persistent ? '本浏览器同源累计' : '本页内存（含已读取的本地累计值）';
  // 只拼接固定文案、程序生成的时间和已校验的非负整数，避免表格公式注入。
  const rows = [
    ['有效互动', interactions, '每次有效切换形态或旋转计一次'],
    ['展开节日卡', cards, '每次展开计一次，含本地示例卡'],
    ['查看活动按钮点击', clicks, '仅统计按钮点击，不代表扫码、到店或成交'],
  ];
  const csv = [
    '统计项目,累计次数,统计口径,本机导出时间,数据范围',
    ...rows.map((row) => [...row, date + ' ' + time, scope].join(',')),
    '',
  ].join('\r\n');
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  try {
    link.href = url;
    link.download = '掌心成树-互动统计-' + date + '-' + time.replaceAll(':', '') + '.csv';
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    // 给浏览器时间读取下载内容，尤其是移动端 Safari。
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}

export function createMetrics() {
  let counts = readCounts(null);
  let persistent = true;

  function refresh() {
    if (!persistent) return;
    try {
      counts = readCounts(globalThis.localStorage.getItem(storageKey));
    } catch {
      persistent = false;
    }
  }

  function save() {
    if (!persistent) return;
    try {
      globalThis.localStorage.setItem(storageKey, JSON.stringify(counts));
    } catch {
      // 写入失败后继续使用本页计数，避免下次读取覆盖未保存的增量。
      persistent = false;
    }
  }

  refresh();
  save();

  function record(key) {
    if (!keys.includes(key)) return;
    refresh();
    if (counts[key] < Number.MAX_SAFE_INTEGER) counts[key]++;
    save();
  }

  function snapshot() {
    refresh();
    return { ...counts, persistent };
  }

  return { record, snapshot, download: () => exportCsv(snapshot()) };
}
