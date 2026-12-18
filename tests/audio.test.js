/* S23 เสียง — services/audio.js ด้วย AudioContext จำลอง (ไม่มีเสียงจริงใน node)
 * - ไม่มี AudioContext จนกว่าจะ unlock (การแตะ) / ค่าเริ่มต้นปิดเสียง / จำค่า (preferences — localStorage ตั้งแต่ D1)
 * - เสียงประกอบ 9 แบบ ยาวไม่เกิน 1.2 วินาที / ระดับเสียง / compressor / stopAll หยุดหมด
 * - cue → เสียง (จุดเดียว) / เลือกเพลง / ไม่มีไฟล์เพลง = ไม่มีเพลง
 * จังหวะจริงในหน้าผู้รับ (cue ถูกส่งตอนไหน) ตรวจใน e2e
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { AUDIO, STORAGE } from '../src/config.js';
import { MUSIC_TRACKS, SOUND_CUES, SOUND_NAMES } from '../src/content/audio.js';
import { musicTrackFor } from '../src/core/audio.js';
import { createGift } from '../src/core/gift.js';
import { createAudioService, SYNTHS } from '../src/services/audio.js';
import { createMemoryStore, readPreference, writePreference } from '../src/services/storage/preferences.js';
import { t } from '../src/i18n/th.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** AudioContext จำลอง: บันทึก node ที่สร้าง + เวลา start/stop ของ source */
function fakeAudio() {
  const created = [];
  const param = (value = 0) => {
    const p = { value, events: [] };
    for (const name of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'cancelScheduledValues']) p[name] = (v, at) => { p.events.push([name, v, at]); return p; };
    return p;
  };
  const node = (kind, extra = {}) => {
    const n = { kind, connections: [], connect(to) { n.connections.push(to); return to; }, ...extra };
    created.push(n);
    return n;
  };
  const source = (kind, extra) => node(kind, { started: null, stopped: null, start(at = 0) { this.started = at; }, stop(at) { this.stopped = at === undefined ? 'now' : at; if (this.onended) this.onended(); }, ...extra });
  class Ctx {
    constructor() { Ctx.count++; this.currentTime = 0; this.sampleRate = 8000; this.state = 'suspended'; this.destination = node('destination'); this.resumed = 0; }
    resume() { this.resumed++; this.state = 'running'; return Promise.resolve(); }
    createGain() { return node('gain', { gain: param(1) }); }
    createDynamicsCompressor() { return node('compressor'); }
    createOscillator() { return source('osc', { type: 'sine', frequency: param(440), detune: param(0) }); }
    createBufferSource() { return source('buffer', { buffer: null, loop: false }); }
    createBiquadFilter() { return node('filter', { type: 'lowpass', frequency: param(350), Q: param(1) }); }
    createBuffer(channels, length) { const data = new Float32Array(length); return { length, getChannelData: () => data }; }
    decodeAudioData() { return Promise.resolve({ duration: 30 }); }
  }
  Ctx.count = 0;
  return { Ctx, created };
}

function service(extra = {}) {
  const fake = fakeAudio();
  const store = createMemoryStore();
  const prefs = { read: () => readPreference(STORAGE.soundPrefKey, 'off', store), write: (v) => writePreference(STORAGE.soundPrefKey, v, store) };
  const timers = [];
  const audio = createAudioService({ AudioContextClass: fake.Ctx, prefs, setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimer: () => {}, ...extra });
  return { audio, fake, store, timers, prefs };
}

describe('เสียง: เปิด/ปิด + ไม่มีเสียงก่อนแตะ', () => {
  it('ค่าเริ่มต้นปิดเสียง / ยังไม่สร้าง AudioContext / play ไม่ทำอะไร', () => {
    const { audio, fake } = service();
    assert.equal(audio.enabled, false);
    assert.equal(audio.play('box-open'), false);
    assert.equal(audio.unlock(), false, 'ปิดเสียงอยู่: แตะแล้วก็ไม่สร้าง');
    assert.equal(fake.Ctx.count, 0);
  });

  it('เปิดเสียง (จากการแตะ) → สร้าง context + resume / จำค่า / ปิด → หยุดเสียงที่ดังอยู่', () => {
    const { audio, fake, store } = service();
    const seen = [];
    audio.subscribe((on) => seen.push(on));
    audio.setEnabled(true);
    assert.equal(fake.Ctx.count, 1);
    assert.equal(audio.context.resumed, 1);
    assert.equal(store.getItem(STORAGE.soundPrefKey), 'on');
    assert.equal(audio.play('party'), true);
    assert.ok(audio.activeCount > 0);
    audio.setEnabled(false);
    assert.equal(audio.activeCount, 0);
    assert.equal(store.getItem(STORAGE.soundPrefKey), 'off');
    assert.deepEqual(seen, [true, false]);
    assert.equal(audio.play('pop'), false);
  });

  it('ค่าที่จำไว้ = เปิด: ยังไม่มี context จนกว่าจะแตะ (unlock) / ไม่มี Web Audio = เงียบ ไม่ error', () => {
    const store = createMemoryStore();
    store.setItem(STORAGE.soundPrefKey, 'on');
    const fake = fakeAudio();
    const audio = createAudioService({ AudioContextClass: fake.Ctx, prefs: { read: () => readPreference(STORAGE.soundPrefKey, 'off', store), write: () => {} } });
    assert.equal(audio.enabled, true);
    assert.equal(fake.Ctx.count, 0);
    assert.equal(audio.play('box-open'), false, 'ก่อนแตะครั้งแรก');
    assert.equal(audio.unlock(), true);
    assert.equal(audio.play('box-open'), true);
    const silent = createAudioService({ AudioContextClass: null, prefs: { read: () => 'on', write: () => {} } });
    assert.equal(silent.unlock(), false);
    assert.equal(silent.play('box-open'), false);
  });

  it('preferences: อ่านไม่ได้ = ค่าเริ่มต้น / เขียนไม่ได้ = ไม่ error', () => {
    const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
    assert.equal(readPreference('k', 'off', broken), 'off');
    assert.equal(writePreference('k', 'on', broken), false);
    assert.equal(readPreference('k', 'off', null), 'off');
  });

  it('preferences (D1): ค่าเริ่มต้นคือ localStorage ของ browser / ไม่มี = ไม่จำ / แตะ localStorage แล้วโยน error = ค่าเริ่มต้น', () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    try {
      const store = createMemoryStore();
      Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true, writable: true });
      assert.equal(writePreference(STORAGE.soundPrefKey, 'on'), true);
      assert.equal(store.getItem(STORAGE.soundPrefKey), 'on');
      assert.equal(readPreference(STORAGE.soundPrefKey, 'off'), 'on');
      Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('SecurityError'); }, configurable: true });
      assert.equal(readPreference(STORAGE.soundPrefKey, 'off'), 'off');
      assert.equal(writePreference(STORAGE.soundPrefKey, 'on'), false);
      Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true, writable: true });
      assert.equal(readPreference(STORAGE.soundPrefKey, 'off'), 'off');
      assert.equal(writePreference(STORAGE.soundPrefKey, 'on'), false);
    } finally {
      if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
      else delete globalThis.localStorage;
    }
  });
});

describe('เสียงประกอบสังเคราะห์ 9 แบบ', () => {
  it('ครบตามบรีฟ และ cue ทุกตัวชี้เสียงที่มีอยู่', () => {
    assert.deepEqual([...SOUND_NAMES].sort(), ['blow', 'box-open', 'hug', 'knock', 'page', 'paper', 'party', 'pop', 'sparkle']);
    assert.deepEqual(Object.keys(SYNTHS).sort(), [...SOUND_NAMES].sort());
    for (const sound of Object.values(SOUND_CUES)) assert.ok(SOUND_NAMES.includes(sound), sound);
    assert.deepEqual(new Set(Object.values(SOUND_CUES)), new Set(SOUND_NAMES), 'ทุกเสียงถูกใช้');
    assert.equal(SOUND_CUES['effect:confetti'], 'party');
    assert.equal(SOUND_CUES['cake-blow'], 'blow');
    assert.equal(SOUND_CUES['locked-tap'], 'knock');
  });

  it('แต่ละเสียงยาวไม่เกิน 1.2 วินาที / ทุก source หยุดเอง / ผ่าน gain ของเสียงประกอบ', () => {
    assert.equal(AUDIO.maxSoundMs, 1200);
    for (const name of SOUND_NAMES) {
      const { audio, fake } = service();
      audio.setEnabled(true);
      const before = fake.created.length;
      audio.play(name);
      const sources = fake.created.slice(before).filter((n) => n.kind === 'osc' || n.kind === 'buffer');
      assert.ok(sources.length > 0, name);
      for (const s of sources) {
        assert.equal(typeof s.stopped, 'number', `${name}: ตั้งเวลาหยุด`);
        assert.ok(s.stopped - 0.01 <= AUDIO.maxSoundMs / 1000, `${name}: ${s.stopped}s`);
        assert.ok(s.started >= 0.01);
      }
    }
  });

  it('ระดับเสียง: เสียงประกอบ 0.5 / เพลง 0.3 / master → compressor → ลำโพง', () => {
    const { audio, fake } = service();
    audio.setEnabled(true);
    const gains = fake.created.filter((n) => n.kind === 'gain');
    const compressor = fake.created.find((n) => n.kind === 'compressor');
    assert.ok(compressor.connections.some((n) => n.kind === 'destination'));
    const master = gains.find((g) => g.connections.includes(compressor));
    assert.ok(master);
    assert.deepEqual(gains.filter((g) => g.connections.includes(master)).map((g) => g.gain.value).sort(), [0.3, 0.5]);
    assert.deepEqual([AUDIO.sfxVolume, AUDIO.musicVolume], [0.5, 0.3]);
  });

  it('stopAll (unmount): หยุดเสียงที่ดังอยู่ทั้งหมดทันที', () => {
    const { audio } = service();
    audio.setEnabled(true);
    for (const name of SOUND_NAMES) audio.play(name);
    assert.ok(audio.activeCount > 10);
    audio.stopAll();
    assert.equal(audio.activeCount, 0);
  });
});

describe('เพลงวน (ไม่บังคับ)', () => {
  it('เลือกเพลง: เค้ก → birthday / xmas → xmas / warm, valentine → warm / elegant, newyear → elegant / playful → playful', () => {
    const all = { warm: {}, elegant: {}, playful: {}, xmas: {}, birthday: {} };
    const base = { recipientName: 'a', senderName: 'b', messageText: 'c' };
    const gift = (extra) => createGift({ ...base, ...extra }).gift;
    assert.equal(musicTrackFor(gift({ theme: 'xmas', cake: { productId: 'cake-matcha', candleColor: 'gold', candleCount: 3 } }), all), 'birthday');
    const expect = { xmas: 'xmas', warm: 'warm', valentine: 'warm', elegant: 'elegant', newyear: 'elegant', playful: 'playful' };
    for (const [theme, id] of Object.entries(expect)) assert.equal(musicTrackFor(gift({ theme }), all), id, theme);
    assert.equal(musicTrackFor(gift({ theme: 'warm' }), {}), null, 'ไม่มีไฟล์ = ไม่มีเพลง');
  });

  it('ไฟล์เพลงที่ลงทะเบียนต้องมีจริง ≤ 700KB และมีใน CREDITS (ตอนนี้ไม่มีไฟล์ใน asset-inbox → ไม่มีเพลง)', () => {
    const credits = readFileSync(path.join(ROOT, 'assets/CREDITS.md'), 'utf8');
    for (const [id, track] of Object.entries(MUSIC_TRACKS)) {
      assert.match(track.src, new RegExp(`^assets/audio/music-${id}\\.(mp3|ogg)$`));
      assert.ok(existsSync(path.join(ROOT, track.src)), track.src);
      assert.ok(statSync(path.join(ROOT, track.src)).size <= 700 * 1024, track.src);
      assert.ok(credits.includes(track.src.replace('assets/', '')), track.src);
    }
  });

  it('ไม่มี context / ปิดเสียง / โหลดไม่ได้ = ไม่มีเพลง ไม่ throw / มีไฟล์ → fade-in 1 วินาที แล้ว fade-out ตอนหยุด', async () => {
    const { audio, timers } = service({ load: () => Promise.reject(new Error('404')) });
    assert.equal(await audio.startMusic('assets/audio/music-warm.mp3'), false, 'ยังไม่ unlock');
    audio.setEnabled(true);
    assert.equal(await audio.startMusic('assets/audio/music-warm.mp3'), false, 'โหลดไม่ได้');
    const ok = service({ load: () => Promise.resolve(new ArrayBuffer(8)) });
    ok.audio.setEnabled(true);
    assert.equal(await ok.audio.startMusic('x.mp3'), true);
    const loop = ok.fake.created.find((n) => n.kind === 'buffer' && n.loop);
    assert.ok(loop && loop.started !== null);
    const fade = ok.fake.created.filter((n) => n.kind === 'gain').at(-1);
    assert.deepEqual(fade.gain.events.at(-1), ['linearRampToValueAtTime', 1, AUDIO.musicFadeInMs / 1000]);
    ok.audio.stopAll();
    assert.deepEqual(fade.gain.events.at(-1), ['linearRampToValueAtTime', 0, AUDIO.musicFadeOutMs / 1000]);
    assert.equal(ok.timers.at(-1).ms, AUDIO.musicFadeOutMs + 50);
    ok.timers.at(-1).fn();
    assert.equal(loop.stopped, 'now');
    assert.equal(timers.length, 0);
  });
});

describe('ข้อความ', () => {
  it('ปุ่มเสียง', () => {
    assert.deepEqual([t('sound.on'), t('sound.off')], ['เปิดเสียง', 'ปิดเสียง']);
  });
});
