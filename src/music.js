// 一段由 Web Audio 实时合成的八音盒旋律。只有按下音符键才出声。
export function chimes(button, notice) {
  let audio,
    volume,
    loop,
    cursor,
    next,
    enabled = false;
  const phrase = [
    0,
    4,
    7,
    11,
    9,
    7,
    4,
    null,
    2,
    5,
    9,
    14,
    11,
    null,
    7,
    null,
    9,
    12,
    16,
    14,
    12,
    7,
    4,
    null,
    5,
    9,
    7,
    2,
    4,
    null,
    0,
    null,
  ];
  const bass = [-12, -5, -10, -5, -8, -12, -7, -12];
  function bell(n, time, power = 0.06) {
    const hz = 392 * 2 ** (n / 12);
    for (const [ratio, intensity, length] of [
      [1, 1, 2.25],
      [2.003, 0.2, 1.2],
      [3.01, 0.045, 0.48],
    ]) {
      const osc = audio.createOscillator(),
        gain = audio.createGain();
      osc.frequency.value = hz * ratio;
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(power * intensity, time + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.00005, time + length);
      osc.connect(gain);
      gain.connect(volume);
      osc.start(time);
      osc.stop(time + length + 0.02);
    }
  }
  function play() {
    if (!enabled) return;
    next = Math.max(next, audio.currentTime);
    while (next < audio.currentTime + 0.4) {
      if (cursor % 4 === 0) bell(bass[cursor / 4], next, 0.046);
      if (phrase[cursor] != null) bell(phrase[cursor], next);
      next += 0.45;
      cursor = (cursor + 1) % phrase.length;
    }
  }
  function mute() {
    clearInterval(loop);
    enabled = false;
    if (volume) {
      volume.gain.setTargetAtTime(0, audio.currentTime, 0.03);
      volume = null;
    }
    if (audio) {
      audio.close().catch(() => {});
      audio = null;
    }
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', (button.title = '开启音乐'));
    button.querySelector('use').setAttribute('href', '#i-mute');
  }
  button.onclick = async () => {
    if (enabled) return mute();
    try {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      volume = audio.createGain();
      volume.connect(audio.destination);
      enabled = true;
      await audio.resume();
      if (!enabled) return;
      button.setAttribute('aria-pressed', 'true');
      button.setAttribute('aria-label', (button.title = '关闭音乐'));
      button.querySelector('use').setAttribute('href', '#i-note');
      cursor = 0;
      next = audio.currentTime;
      play();
      loop = setInterval(play, 220);
    } catch {
      mute();
      notice('当前浏览器无法播放音乐');
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && enabled) mute();
  });
  window.addEventListener('pagehide', mute);
  return (form) => {
    if (!enabled || !volume) return;
    const tones = {
      thumb: [4, 7, 12],
      ok: [2, 9, 14],
      fist: [0, 4, 9],
      sand: [7, 11, 14],
      tree: [0, 7, 12],
      card: [7, 12, 16],
    };
    tones[form].forEach((n, i) => bell(n, audio.currentTime + 0.13 * i, 0.048));
  };
}
