/* services/audio.js — เสียงของหน้าผู้รับ (S23) — Web Audio ล้วน ไม่แตะ DOM
 *
 * - ค่าเริ่มต้น "ปิดเสียง" / จำค่าต่อผู้ดูใน localStorage ผ่าน storage/preferences.js (อ่านไม่ได้ = ปิด)
 * - AudioContext สร้างเมื่อ unlock() เท่านั้น — UI เรียกจากตัวจัดการการแตะ/กดปุ่ม (user gesture) จึงไม่มีเสียงก่อนแตะครั้งแรก
 * - เส้นทางเสียง: เสียงประกอบ (gain sfxVolume) / เพลง (gain musicVolume) → master gain → DynamicsCompressor → ลำโพง
 * - เสียงประกอบสังเคราะห์ 9 แบบ (SOUND_NAMES) แต่ละเสียง ≤ AUDIO.maxSoundMs — ไม่มีไฟล์
 * - เพลงวน (ไม่บังคับ): fetch + decodeAudioData ไฟล์ใน assets/audio/ (same-origin) → fade-in / fade-out
 * - stopAll(): หยุดเสียงประกอบทุกเสียงทันที + เพลง fade-out + ยกเลิก timer — view เรียกตอน unmount
 */
import { AUDIO, STORAGE } from '../config.js';
import { readPreference, writePreference } from './storage/preferences.js';

/** @typedef {'box-open' | 'paper' | 'sparkle' | 'blow' | 'party' | 'pop' | 'page' | 'hug' | 'knock'} SoundName */

/**
 * โน้ต/เสียงแต่ละแบบ: (ctx, out, t0, noise) → ความยาว (วินาที) — สร้าง node แล้ว start/stop ตามเวลาของ ctx
 * env(gainNode, t, peak, attack, decay): เปิดเร็ว แล้วลดแบบ exponential
 */
function env(gain, t, peak, attack, decay) {
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(peak, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone(ctx, out, { type = 'sine', freq, to, at, peak, attack = 0.005, decay }) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + attack + decay);
  env(gain, at, peak, attack, decay);
  osc.connect(gain);
  gain.connect(out);
  osc.start(at);
  osc.stop(at + attack + decay + 0.02);
  return osc;
}

function burst(ctx, out, noise, { at, peak, attack = 0.005, decay, filter = 'bandpass', freq = 1000, to, q = 1 }) {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const biquad = ctx.createBiquadFilter();
  biquad.type = filter;
  biquad.frequency.setValueAtTime(freq, at);
  if (to) biquad.frequency.exponentialRampToValueAtTime(to, at + attack + decay);
  biquad.Q.value = q;
  const gain = ctx.createGain();
  env(gain, at, peak, attack, decay);
  src.connect(biquad);
  biquad.connect(gain);
  gain.connect(out);
  src.start(at, Math.random() * 0.5);
  src.stop(at + attack + decay + 0.02);
  return src;
}

/** @type {Record<SoundName, (ctx: BaseAudioContext, out: AudioNode, t: number, noise: AudioBuffer) => AudioScheduledSourceNode[]>} */
export const SYNTHS = {
  // ลมเบา (noise ช่วงกลาง) + กระดิ่ง 2 ฮาร์มอนิก
  'box-open': (ctx, out, t, noise) => [
    burst(ctx, out, noise, { at: t, peak: 0.35, attack: 0.12, decay: 0.45, freq: 700, to: 1400, q: 0.7 }),
    tone(ctx, out, { freq: 1318.5, at: t + 0.12, peak: 0.45, decay: 0.9 }),
    tone(ctx, out, { freq: 2637, at: t + 0.12, peak: 0.15, decay: 0.6 })
  ],
  // กระดาษ: noise ความถี่สูงเป็นจังหวะสั้นๆ 3 ครั้ง
  paper: (ctx, out, t, noise) => [0, 0.11, 0.24].map((dt, i) =>
    burst(ctx, out, noise, { at: t + dt, peak: 0.5 - i * 0.1, attack: 0.01, decay: 0.09, filter: 'highpass', freq: 2200, q: 0.5 })),
  // กระดิ่งเสียงสูงไล่โน้ตขึ้น
  sparkle: (ctx, out, t) => [1568, 1976, 2349, 3136].map((freq, i) =>
    tone(ctx, out, { freq, at: t + i * 0.07, peak: 0.3, decay: 0.32 })),
  // ลมเป่า: noise ช่วงต่ำ ค่อยๆ เบาลง
  blow: (ctx, out, t, noise) => [
    burst(ctx, out, noise, { at: t, peak: 0.6, attack: 0.05, decay: 0.85, filter: 'lowpass', freq: 1200, to: 300, q: 0.3 })
  ],
  // แตรปาร์ตี้: sawtooth 2 ตัว detune ไถเสียงขึ้น ผ่าน lowpass
  party: (ctx, out, t) => {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2600;
    filter.connect(out);
    return [0, 7].map((detune) => {
      const osc = tone(ctx, filter, { type: 'sawtooth', freq: 320, to: 760, at: t, peak: 0.16, attack: 0.03, decay: 0.55 });
      osc.detune.value = detune * 10;
      return osc;
    });
  },
  // ป๊อป: คลิกสั้น + เสียงต่ำตกลง
  pop: (ctx, out, t, noise) => [
    burst(ctx, out, noise, { at: t, peak: 0.6, attack: 0.002, decay: 0.03, filter: 'highpass', freq: 1500 }),
    tone(ctx, out, { freq: 190, to: 60, at: t, peak: 0.7, attack: 0.004, decay: 0.16 })
  ],
  // ปัดหน้า: noise กวาดความถี่ขึ้นสั้นๆ
  page: (ctx, out, t, noise) => [
    burst(ctx, out, noise, { at: t, peak: 0.35, attack: 0.04, decay: 0.16, freq: 1100, to: 3200, q: 0.9 })
  ],
  // บู๊บนุ่ม: sine ต่ำลงเล็กน้อย + ฮาร์มอนิกเบาๆ เปิดนุ่ม
  hug: (ctx, out, t) => [
    tone(ctx, out, { freq: 230, to: 170, at: t, peak: 0.6, attack: 0.04, decay: 0.32 }),
    tone(ctx, out, { freq: 460, to: 340, at: t, peak: 0.12, attack: 0.04, decay: 0.22 })
  ],
  // เคาะทึบ 2 ครั้ง
  knock: (ctx, out, t, noise) => [0, 0.14].flatMap((dt) => [
    tone(ctx, out, { freq: 150, to: 90, at: t + dt, peak: 0.6, attack: 0.002, decay: 0.09 }),
    burst(ctx, out, noise, { at: t + dt, peak: 0.25, attack: 0.002, decay: 0.05, filter: 'lowpass', freq: 500 })
  ])
};

/**
 * @param {Object} [deps] ฉีดได้เพื่อ test
 * @param {(new () => BaseAudioContext) | null} [deps.AudioContextClass]
 * @param {{ read(): string, write(value: string): void }} [deps.prefs]
 * @param {(src: string) => Promise<ArrayBuffer>} [deps.load] โหลดไฟล์เพลง (same-origin)
 * @param {(fn: () => void, ms: number) => unknown} [deps.setTimer]
 * @param {(id: unknown) => void} [deps.clearTimer]
 */
export function createAudioService({
  AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext || null,
  prefs = { read: () => readPreference(STORAGE.soundPrefKey, 'off'), write: (value) => { writePreference(STORAGE.soundPrefKey, value); } },
  load = (src) => fetch(src).then((response) => { if (!response.ok) throw new Error('audio ' + response.status); return response.arrayBuffer(); }),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id)
} = {}) {
  let enabled = prefs.read() === 'on';
  /** @type {BaseAudioContext | null} */
  let ctx = null;
  let sfx = null;
  let music = null;
  let noise = null;
  /** @type {Set<AudioScheduledSourceNode>} */
  const active = new Set();
  const timers = new Set();
  const listeners = new Set();
  let track = null; // { source, gain }
  let musicToken = 0;

  const later = (fn, ms) => {
    const id = setTimer(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  };

  /** สร้าง AudioContext + เส้นทางเสียง (เรียกจากการแตะเท่านั้น) */
  function unlock() {
    if (!AudioContextClass) return false;
    if (!ctx) {
      try {
        ctx = new AudioContextClass();
      } catch {
        AudioContextClass = null;
        return false;
      }
      const compressor = ctx.createDynamicsCompressor();
      compressor.connect(ctx.destination);
      const master = ctx.createGain();
      master.gain.value = 1;
      master.connect(compressor);
      sfx = ctx.createGain();
      sfx.gain.value = AUDIO.sfxVolume;
      sfx.connect(master);
      music = ctx.createGain();
      music.gain.value = AUDIO.musicVolume;
      music.connect(master);
      const length = Math.floor(ctx.sampleRate);
      noise = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') ctx.resume().catch(() => {});
    return true;
  }

  function notify() {
    for (const fn of listeners) fn(enabled);
  }

  /** @param {SoundName} name */
  function play(name) {
    const synth = SYNTHS[name];
    if (!enabled || !ctx || !synth) return false;
    const sources = synth(ctx, sfx, ctx.currentTime + 0.01, noise);
    for (const source of sources) {
      active.add(source);
      source.onended = () => active.delete(source);
    }
    return true;
  }

  function stopSounds() {
    for (const source of active) {
      try { source.stop(); } catch { /* หยุดไปแล้ว */ }
    }
    active.clear();
  }

  function stopMusic(fadeMs = AUDIO.musicFadeOutMs) {
    musicToken++;
    const current = track;
    track = null;
    if (!current || !ctx) return;
    const t = ctx.currentTime;
    current.gain.gain.cancelScheduledValues(t);
    current.gain.gain.setValueAtTime(current.gain.gain.value, t);
    current.gain.gain.linearRampToValueAtTime(0, t + fadeMs / 1000);
    later(() => { try { current.source.stop(); } catch { /* หยุดไปแล้ว */ } }, fadeMs + 50);
  }

  /** เพลงวน: โหลด → fade-in — ปิดเสียงอยู่ / ไม่มี context / โหลดไม่ได้ = เงียบ (ไม่ error) */
  async function startMusic(src) {
    if (!src || !enabled || !ctx) return false;
    stopMusic(0);
    const token = musicToken;
    try {
      const buffer = await ctx.decodeAudioData(await load(src));
      if (token !== musicToken || !enabled) return false;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = ctx.createGain();
      const t = ctx.currentTime;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(1, t + AUDIO.musicFadeInMs / 1000);
      source.connect(gain);
      gain.connect(music);
      source.start(t);
      track = { source, gain };
      return true;
    } catch {
      return false;
    }
  }

  return {
    get enabled() { return enabled; },
    get context() { return ctx; },
    /** เปิด/ปิดเสียง + จำค่า — เปิด = unlock (ต้องเรียกจากการแตะ) / ปิด = หยุดทุกเสียง */
    setEnabled(on) {
      enabled = !!on;
      prefs.write(enabled ? 'on' : 'off');
      if (enabled) unlock();
      else {
        stopSounds();
        stopMusic();
      }
      notify();
    },
    unlock() {
      return enabled ? unlock() : false;
    },
    play,
    startMusic,
    stopMusic,
    /** หยุดทุกอย่าง (unmount): เสียงประกอบทันที / เพลง fade-out / ยกเลิก timer ที่รออยู่หลัง fade */
    stopAll() {
      stopSounds();
      stopMusic();
    },
    /** ยกเลิก timer ที่ค้าง (test / ปิดแอป) */
    dispose() {
      stopSounds();
      stopMusic(0);
      for (const id of timers) clearTimer(id);
      timers.clear();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    get activeCount() { return active.size; }
  };
}
