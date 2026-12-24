/**
 * 持仓视界 · 静坐室梵音（Web Audio 实时合成，无录音文件）
 * 一组低声诵唱（五声音阶，元音按“南-无-阿-弥-陀-佛”变化）+ 持续的“嗡”声 + 颂钵，统一送入殿堂混响。
 */

const C3 = 130.81;
const semis = (n) => C3 * 2 ** (n / 12);

// 元音共振峰 [频率, 频率, 频率] 与各自强度
const VOWELS = {
  a: [[700, 1.0], [1120, 0.5], [2500, 0.16]],
  o: [[430, 1.0], [800, 0.42], [2450, 0.08]],
  i: [[290, 1.0], [2050, 0.2], [2700, 0.12]],
};

// [相对 C3 的半音, 元音, 拍数]；三句循环，每句末尾留出换气
const PHRASES = [
  [[0, 'a', 1], [2, 'o', 1.4], [4, 'a', 1], [2, 'i', 1], [0, 'o', 1.2], [-3, 'o', 2.6]],
  [[0, 'a', 1], [4, 'o', 1.4], [7, 'a', 1.2], [4, 'i', 1], [2, 'o', 1.2], [0, 'o', 2.8]],
  [[-3, 'a', 1], [0, 'o', 1.4], [2, 'a', 1], [0, 'i', 1], [-3, 'o', 1.2], [-5, 'o', 3]],
];
// 手机和笔记本喇叭放不出低频，主要能量要落在元音所在的 300~1500Hz
const FORMANT_GAIN = 3.2;
const BEAT = 1.15;
const REST = 1.9;

function createHall(ctx) {
  const seconds = 5.2;
  const length = Math.floor(ctx.sampleRate * seconds);
  const ir = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // 越往后高频衰减越多，像木石大殿
      low += (Math.random() * 2 - 1 - low) * (0.5 - 0.42 * t);
      data[i] = low * (1 - t) ** 2.6 * Math.min(1, i / 700);
    }
  }
  const hall = ctx.createConvolver();
  hall.buffer = ir;
  return hall;
}

/**
 * @param {BaseAudioContext} ctx 传入 OfflineAudioContext 时可离线渲染校验
 */
export function createChant(ctx) {
  const out = ctx.createDynamicsCompressor();
  out.threshold.value = -16;
  out.ratio.value = 4;
  out.connect(ctx.destination);

  const ambience = ctx.createGain(); // 诵唱与“嗡”声的总音量，开关时淡入淡出
  ambience.gain.value = 0;
  const hall = createHall(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 1.1;
  const dry = ctx.createGain();
  dry.gain.value = 0.8;
  ambience.connect(dry).connect(out);
  ambience.connect(hall);
  hall.connect(wet).connect(out);

  const sources = [];
  const osc = (type, freq, detune, at) => {
    const node = ctx.createOscillator();
    node.type = type;
    node.frequency.value = freq;
    node.detune.value = detune;
    node.start(at);
    sources.push(node);
    return node;
  };

  /* 诵唱：五个略微失谐的声部共用一组共振峰 */
  const throat = ctx.createGain();
  throat.gain.value = 0;
  const formants = VOWELS.o.map(([freq, level], i) => {
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = [5, 8, 10][i];
    const gain = ctx.createGain();
    gain.gain.value = level * FORMANT_GAIN;
    throat.connect(filter).connect(gain).connect(ambience);
    return { filter, gain };
  });
  const chest = ctx.createBiquadFilter();
  chest.type = 'lowpass';
  chest.frequency.value = 260;
  const chestGain = ctx.createGain();
  chestGain.gain.value = 0.12;
  throat.connect(chest).connect(chestGain).connect(ambience);

  const singers = [-11, -5, 0, 6, 12].map((cents, i) => {
    const voice = osc('sawtooth', C3 / (i % 2 ? 2 : 1), cents, 0);
    const vibrato = osc('sine', 4.3 + i * 0.27, 0, 0);
    const depth = ctx.createGain();
    depth.gain.value = 7;
    vibrato.connect(depth).connect(voice.detune);
    const level = ctx.createGain();
    level.gain.value = i % 2 ? 0.1 : 0.12;
    voice.connect(level).connect(throat);
    return { voice, octave: i % 2 ? 0.5 : 1, lag: i * 0.022 };
  });

  /* “嗡”：根音与五度的长音，缓慢起伏 */
  const hum = ctx.createBiquadFilter();
  hum.type = 'lowpass';
  hum.frequency.value = 620;
  hum.Q.value = 1.2;
  const humGain = ctx.createGain();
  humGain.gain.value = 0.055;
  hum.connect(humGain).connect(ambience);
  for (const [freq, cents, level] of [[C3 / 2, -4, 0.3], [C3 / 2, 5, 0.3], [semis(-5), 0, 0.2], [C3, 3, 0.16]]) {
    const gain = ctx.createGain();
    gain.gain.value = level;
    osc('sawtooth', freq, cents, 0).connect(gain).connect(hum);
  }
  const swell = ctx.createGain();
  swell.gain.value = 0.018;
  osc('sine', 1 / 14, 0, 0).connect(swell).connect(humGain.gain);

  /** 颂钵：非整数倍泛音，低音衰减最久，成对失谐产生拍频 */
  function strikeBowl(at = ctx.currentTime, strength = 1) {
    const base = 216;
    [[1, 0.2, 9], [1.004, 0.14, 9], [2.71, 0.11, 6], [2.722, 0.07, 6], [5.15, 0.045, 3.2], [8.2, 0.02, 1.6]].forEach(([ratio, level, decay]) => {
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      tone.frequency.value = base * ratio;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(level * strength, at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
      tone.connect(gain);
      gain.connect(out);
      gain.connect(hall);
      tone.start(at);
      tone.stop(at + decay + 0.1);
    });
  }

  let nextPhraseAt = 0;
  let phraseIndex = 0;

  /** 把 until 之前开始的乐句排进时间轴 */
  function schedule(until) {
    while (nextPhraseAt < until) {
      let t = nextPhraseAt;
      if (phraseIndex % 3 === 0) strikeBowl(t, 0.34);
      t += 0.7;
      const phrase = PHRASES[phraseIndex % PHRASES.length];
      phrase.forEach(([note, vowel, beats], n) => {
        const len = beats * BEAT;
        for (const s of singers) s.voice.frequency.setTargetAtTime(semis(note) * s.octave, t + s.lag, 0.075);
        VOWELS[vowel].forEach(([freq, level], i) => {
          formants[i].filter.frequency.setTargetAtTime(freq, t, 0.09);
          formants[i].gain.gain.setTargetAtTime(level * FORMANT_GAIN, t, 0.09);
        });
        // 每个字起音轻收再放开，字与字之间连而不断
        throat.gain.setTargetAtTime(1, t, 0.16);
        if (n < phrase.length - 1) throat.gain.setTargetAtTime(0.42, t + len - 0.22, 0.09);
        else throat.gain.setTargetAtTime(0, t + len - 0.5, 0.42); // 句末收声换气
        t += len;
      });
      nextPhraseAt = t + REST;
      phraseIndex += 1;
    }
  }

  let timer = 0;
  return {
    strikeBowl,
    schedule,

    start(fadeSeconds = 5) {
      if (timer) return;
      nextPhraseAt = Math.max(nextPhraseAt, ctx.currentTime + 1.2);
      schedule(ctx.currentTime + 4);
      timer = setInterval(() => schedule(ctx.currentTime + 4), 1000);
      ambience.gain.cancelScheduledValues(ctx.currentTime);
      ambience.gain.setTargetAtTime(1, ctx.currentTime, fadeSeconds / 3);
    },

    stop() {
      clearInterval(timer);
      timer = 0;
      ambience.gain.cancelScheduledValues(ctx.currentTime);
      ambience.gain.setTargetAtTime(0, ctx.currentTime, 0.35);
    },
  };
}
