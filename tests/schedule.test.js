/* S22 ตั้งเวลาเปิด + แก้จาก S21 (สติกเกอร์ที่ระบบไม่รู้จักไม่หาย)
 * - gift.schedule (additive): validate (≥ 5 นาที / ≤ 365 วัน / ค่าเดิมที่ไม่ได้แก้เก็บต่อได้) / normalize / create / edit
 * - นับถอยหลัง: countdown (pure) + createCountdown ด้วยนาฬิกาจำลอง (ข้ามวัน / ไม่ถึง 1 วัน / ถึงพอดี / แท็บพัก)
 * หน้าจอจริง (ล็อก แตะ ปลดล็อก ข้ามเวลา ไม่มีเนื้อหาใน DOM) ตรวจใน e2e
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MOTION, SCHEDULE } from '../src/config.js';
import { FESTIVALS } from '../src/content/festivals.js';
import { createGift, editGift, giftToInput, normalizeGift, summarizeGift, validateGift } from '../src/core/gift.js';
import { countdown, isLocked, isOffsetIso, isTimeZone, nextAnnual, openAtOf, scheduleIssue, toOffsetIso, tomorrowAt } from '../src/core/schedule.js';
import { t } from '../src/i18n/th.js';
import { createCountdown } from '../src/ui/components/countdown.js';
import { countdownSpeech, countdownText } from '../src/ui/components/locked-gift.js';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const BASE = { recipientName: 'มายด์', senderName: 'ปั๊ม', messagePages: ['สุขสันต์วันเกิด'] };
const fields = (issues) => issues.map((issue) => `${issue.code}:${issue.field}`);
const NOW = Date.parse('2026-11-15T03:00:00.000Z');
const env = (ms) => ({ now: () => new Date(ms), newId: (() => { let n = 0; return () => 'id-' + (++n); })() });
const at = (ms) => ({ openAt: new Date(ms).toISOString().replace('Z', '+00:00'), tz: 'Asia/Bangkok' });

describe('ข้อความตรงบรีฟ', () => {
  it('ฟอร์ม / หน้าผู้รับ / หน้ารายการ / แถบตัวอย่าง', () => {
    assert.deepEqual(['create.schedule', 'create.scheduleHint', 'create.scheduleToggle', 'create.scheduleTomorrowMidnight', 'create.scheduleTomorrowMorning', 'create.scheduleCustom'].map((k) => t(k)),
      ['ตั้งเวลาเปิด', 'ผู้รับจะแกะได้เมื่อถึงเวลาที่ตั้งไว้', 'ตั้งเวลา', 'พรุ่งนี้ 00:00', 'พรุ่งนี้ 08:00', 'กำหนดเอง']);
    assert.equal(t('create.scheduleSummary', { date: '25 ธ.ค. 2569', time: '00:00' }), 'เปิดได้ 25 ธ.ค. 2569 เวลา 00:00 น. (เวลาตามเครื่องของคุณ)');
    assert.equal(t('create.scheduleFestival', { date: '25 ธ.ค.' }), '25 ธ.ค. 00:00');
    assert.deepEqual([t('create.scheduleTooSoon'), t('create.scheduleTooLate')], ['เวลาต้องอยู่ในอนาคตอย่างน้อย 5 นาที', 'ตั้งล่วงหน้าได้ไม่เกิน 1 ปี']);
    assert.deepEqual([t('gift.lockedIn'), t('gift.lockedTap'), t('gift.unlocked'), t('preview.skipTime'), t('home.scheduled')],
      ['เปิดได้ในอีก', 'ยังไม่ถึงเวลา รออีกนิดนะ', 'ถึงเวลาแล้ว แตะเพื่อแกะ', 'ข้ามเวลา', 'รอเวลาเปิด']);
    assert.equal(t('gift.lockedAt', { date: '25 ธ.ค. 2569', time: '08:00' }), 'เปิดได้ 25 ธ.ค. 2569 เวลา 08:00 น.');
    assert.equal(t('home.metaOpenAt', { date: '25 ธ.ค. 2569' }), 'เปิดได้ 25 ธ.ค. 2569');
  });

  it('นับถอยหลังบนจอ: "{d} วัน {hh}:{mm}:{ss}" / ไม่ถึง 1 วันไม่แสดงวัน / screen reader: วัน ชั่วโมง นาที', () => {
    assert.equal(countdownText(countdown(NOW + 2 * DAY + 3 * HOUR + 4 * MIN + 5000, NOW)), '2 วัน 03:04:05');
    assert.equal(countdownText(countdown(NOW + 23 * HOUR + 59 * MIN + 59000, NOW)), '23:59:59');
    assert.equal(countdownText(countdown(NOW + 1000, NOW)), '00:00:01');
    assert.equal(countdownSpeech(countdown(NOW + 2 * DAY + 3 * HOUR + 4 * MIN + 5000, NOW)), 'เปิดได้ในอีก 2 วัน 3 ชั่วโมง 5 นาที');
    assert.equal(countdownSpeech(countdown(NOW + 30 * 1000, NOW)), 'เปิดได้ในอีก 1 นาที');
  });
});

describe('core/schedule.js', () => {
  it('ISO 8601 พร้อม offset / timezone IANA / toOffsetIso ได้เวลาเดิม', () => {
    for (const ok of ['2026-12-25T00:00:00+07:00', '2026-12-25T00:00+07:00', '2026-12-24T17:00:00.000Z', '2027-01-01T00:00:00-05:30']) assert.ok(isOffsetIso(ok), ok);
    for (const bad of ['2026-12-25T00:00:00', '2026-12-25', 'พรุ่งนี้', 12, null, '2026-13-45T00:00:00+07:00']) assert.ok(!isOffsetIso(bad), String(bad));
    assert.ok(isTimeZone('Asia/Bangkok') && isTimeZone('UTC') && !isTimeZone('Mars/Base') && !isTimeZone(''));
    const date = new Date(2026, 11, 25, 0, 0, 0);
    const iso = toOffsetIso(date);
    assert.match(iso, /^2026-12-25T00:00:00[+-]\d{2}:\d{2}$/);
    assert.equal(Date.parse(iso), date.getTime());
  });

  it('scheduleIssue: อนาคต ≥ 5 นาที / ≤ 365 วัน / รูปร่างผิด', () => {
    assert.deepEqual([SCHEDULE.minLeadMinutes, SCHEDULE.maxAheadDays], [5, 365]);
    assert.equal(scheduleIssue(at(NOW + 5 * MIN), NOW), null);
    assert.equal(scheduleIssue(at(NOW + 365 * DAY), NOW), null);
    assert.deepEqual(scheduleIssue(at(NOW + 5 * MIN - 1000), NOW), { code: 'tooSoon', field: 'schedule.openAt' });
    assert.deepEqual(scheduleIssue(at(NOW - DAY), NOW), { code: 'tooSoon', field: 'schedule.openAt' });
    assert.deepEqual(scheduleIssue(at(NOW + 365 * DAY + 1000), NOW), { code: 'tooLate', field: 'schedule.openAt' });
    assert.deepEqual(scheduleIssue({ openAt: '', tz: 'UTC' }, NOW), { code: 'invalid', field: 'schedule.openAt' });
    assert.deepEqual(scheduleIssue({ ...at(NOW + DAY), tz: 'Nowhere/City' }, NOW), { code: 'invalid', field: 'schedule.tz' });
    assert.deepEqual(scheduleIssue('x', NOW), { code: 'invalid', field: 'schedule' });
  });

  it('countdown: ข้ามวัน / ไม่ถึง 1 วัน / ถึงเวลาพอดี / เลยเวลา / ปัดวินาทีขึ้น', () => {
    assert.deepEqual(countdown(NOW + DAY + 2 * HOUR + 3 * MIN + 4000, NOW), { done: false, days: 1, hours: 2, minutes: 3, seconds: 4, totalSeconds: 93784, totalMinutes: 1564 });
    assert.deepEqual(countdown(NOW + DAY, NOW).days, 1);
    assert.deepEqual(countdown(NOW + DAY - 1, NOW), { done: false, days: 1, hours: 0, minutes: 0, seconds: 0, totalSeconds: 86400, totalMinutes: 1440 });
    assert.deepEqual(countdown(NOW + DAY - 1000, NOW), { done: false, days: 0, hours: 23, minutes: 59, seconds: 59, totalSeconds: 86399, totalMinutes: 1440 });
    assert.equal(countdown(NOW + 200, NOW).seconds, 1, 'เหลือ 0.2 วิ = 00:00:01');
    assert.equal(countdown(NOW, NOW).done, true, 'ถึงเวลาพอดี');
    assert.equal(countdown(NOW - 1, NOW).done, true);
  });

  it('พรุ่งนี้ 00:00 / 08:00 และวันเทศกาลถัดไป (เวลาท้องถิ่น) / ชุดเทศกาลมีวันของตัวเอง', () => {
    const now = new Date(2026, 11, 31, 23, 58);
    assert.equal(tomorrowAt(now, 0).getTime(), new Date(2027, 0, 1, 0, 0).getTime());
    assert.equal(tomorrowAt(now, 8).getTime(), new Date(2027, 0, 1, 8, 0).getTime());
    assert.equal(nextAnnual(new Date(2026, 10, 15), 12, 25).getTime(), new Date(2026, 11, 25).getTime());
    assert.equal(nextAnnual(new Date(2026, 11, 26), 12, 25).getTime(), new Date(2027, 11, 25).getTime(), 'ผ่านแล้ว = ปีหน้า');
    assert.equal(nextAnnual(new Date(2026, 11, 31, 23, 58), 1, 1).getTime(), new Date(2027, 0, 1).getTime(), 'อีก 2 นาที < 5 นาที แต่วันที่ 1 ม.ค. 2027 ยังไม่ถึง');
    assert.equal(nextAnnual(new Date(2027, 0, 1, 0, 0, 30), 1, 1).getTime(), new Date(2028, 0, 1).getTime(), 'วันนี้ 00:00 เลยมาแล้ว = ปีหน้า');
    assert.equal(nextAnnual(new Date(2026, 1, 13, 23, 57), 2, 14).getTime(), new Date(2027, 1, 14).getTime(), 'เหลือไม่ถึง 5 นาที = ปีหน้า');
    assert.deepEqual(Object.fromEntries(FESTIVALS.map((f) => [f.id, [...f.openOn]])), { christmas: [12, 25], newyear: [1, 1], valentine: [2, 14] });
  });
});

describe('gift.schedule (additive)', () => {
  it('createGift: ไม่ตั้ง = ไม่มี field (เหมือนของขวัญเดิม) / ตั้ง = { openAt, tz } / validate ตามเวลาตอนบันทึก', () => {
    const plain = createGift(BASE, env(NOW)).gift;
    assert.equal('schedule' in plain, false);
    assert.deepEqual(createGift({ ...BASE, schedule: null }, env(NOW)).gift, createGift(BASE, env(NOW)).gift);
    const { gift } = createGift({ ...BASE, schedule: at(NOW + DAY) }, env(NOW));
    assert.deepEqual(gift.schedule, at(NOW + DAY));
    assert.deepEqual(validateGift(gift, { now: NOW }), []);
    assert.deepEqual(fields(validateGift(gift, { now: NOW + DAY })), ['tooSoon:schedule.openAt']);
    assert.deepEqual(fields(validateGift(createGift({ ...BASE, schedule: at(NOW + 400 * DAY) }, env(NOW)).gift, { now: NOW })), ['tooLate:schedule.openAt']);
    assert.equal(openAtOf(gift), NOW + DAY);
    assert.ok(isLocked(gift, NOW) && !isLocked(gift, NOW + DAY) && !isLocked(plain, NOW));
    assert.equal(summarizeGift(gift).openAt, gift.schedule.openAt);
    assert.equal(summarizeGift(plain).openAt, null);
  });

  it('normalize: อ่านไม่ได้ → ไม่มี field (เปิดได้ทันที) / field ที่ไม่รู้จักคงไว้', () => {
    const { gift } = createGift(BASE, env(NOW));
    assert.equal('schedule' in normalizeGift({ ...gift, schedule: { openAt: 'พรุ่งนี้' } }), false);
    assert.equal('schedule' in normalizeGift({ ...gift, schedule: 7 }), false);
    assert.deepEqual(normalizeGift({ ...gift, schedule: { ...at(NOW + DAY), note: 'x' } }).schedule, { ...at(NOW + DAY), note: 'x' });
  });

  it('แก้ไข: ไม่แตะ = ค่าเดิมทุกตัวอักษร (แม้เวลาผ่านไปแล้ว) / เปลี่ยน = ตรวจใหม่ / ปิดการตั้งเวลา = ไม่มี field', () => {
    const created = createGift({ ...BASE, schedule: { ...at(NOW + DAY), tz: 'Asia/Bangkok' } }, env(NOW)).gift;
    const stored = { ...created, schedule: { ...created.schedule, note: 'future' } };
    const later = NOW + 3 * DAY; // เวลาเปิดผ่านไปแล้ว
    const input = giftToInput(stored);
    assert.deepEqual(input.schedule, { openAt: stored.schedule.openAt, tz: 'Asia/Bangkok' });
    const kept = editGift(stored, input, env(later)).gift;
    assert.deepEqual(kept.schedule, stored.schedule, 'คงทั้งก้อน รวม field ที่ไม่รู้จัก');
    assert.deepEqual(fields(validateGift(kept, { now: later })), ['tooSoon:schedule.openAt'], 'ตรวจแบบเข้มงวดไม่ผ่าน');
    assert.deepEqual(validateGift(kept, { now: later, previous: stored }), [], 'แต่ค่าเดิมที่ไม่ได้แก้เก็บต่อได้');
    const moved = editGift(stored, { ...input, schedule: at(later + 2 * DAY) }, env(later)).gift;
    assert.deepEqual(moved.schedule, { ...at(later + 2 * DAY), note: 'future' });
    assert.deepEqual(validateGift(moved, { now: later, previous: stored }), []);
    const tooSoon = editGift(stored, { ...input, schedule: at(later + MIN) }, env(later)).gift;
    assert.deepEqual(fields(validateGift(tooSoon, { now: later, previous: stored })), ['tooSoon:schedule.openAt'], 'ค่าใหม่ยังตรวจเข้มงวด');
    const off = editGift(stored, { ...input, schedule: null }, env(later)).gift;
    assert.equal('schedule' in off, false);
    assert.deepEqual(validateGift(off, { now: later, previous: stored }), []);
  });
});

describe('นับถอยหลังด้วยนาฬิกาจำลอง (createCountdown)', () => {
  /** นาฬิกา + timer จำลอง: advance(ms) เดินเวลาแล้วยิง timer ที่ถึงกำหนด / sleep(ms) = แท็บพัก (เวลาเดินแต่ timer ไม่ยิง) */
  function fakeClock(start) {
    let time = start;
    let timers = [];
    return {
      now: () => time,
      setTimer(fn, ms) {
        const timer = { at: time + ms, fn };
        timers.push(timer);
        return () => { timers = timers.filter((x) => x !== timer); };
      },
      advance(ms) {
        const end = time + ms;
        for (;;) {
          timers.sort((a, b) => a.at - b.at);
          const next = timers[0];
          if (!next || next.at > end) break;
          timers.shift();
          time = next.at;
          next.fn();
        }
        time = end;
      },
      sleep(ms) { time += ms; },
      fireDue() { const due = timers.filter((x) => x.at <= time); timers = timers.filter((x) => x.at > time); due.forEach((x) => x.fn()); },
      get pending() { return timers.length; }
    };
  }
  function run(openAt, clock) {
    const log = { ticks: [], minutes: [], done: 0 };
    const c = createCountdown({ openAt, now: clock.now, setTimer: clock.setTimer, onTick: (s) => log.ticks.push(countdownText(s)), onMinute: (s) => log.minutes.push(s.totalMinutes), onDone: () => { log.done++; } });
    return { c, log };
  }

  it('ข้ามวัน: 1 วัน 00:00:02 → 23:59:59 / ตัวเลขเปลี่ยนทุก 1 วินาที', () => {
    const clock = fakeClock(NOW + 300);
    const { c, log } = run(NOW + DAY + 2000, clock);
    c.start();
    clock.advance(3000);
    assert.deepEqual(log.ticks, ['1 วัน 00:00:02', '1 วัน 00:00:01', '1 วัน 00:00:00', '23:59:59']);
  });

  it('ไม่ถึง 1 วัน → ถึงเวลาพอดี: onDone ครั้งเดียว ตรงเวลา และหยุด timer', () => {
    const clock = fakeClock(NOW);
    const { c, log } = run(NOW + 3500, clock);
    c.start();
    clock.advance(3499);
    assert.equal(log.done, 0);
    assert.deepEqual(log.ticks, ['00:00:04', '00:00:03', '00:00:02', '00:00:01']);
    clock.advance(1);
    assert.equal(log.done, 1);
    assert.equal(clock.now(), NOW + 3500);
    clock.advance(10000);
    assert.equal(log.done, 1);
    assert.equal(clock.pending, 0);
    assert.equal(c.running, false);
  });

  it('แท็บพัก 3 ชั่วโมง (timer ไม่ยิง) แล้วกลับมา: ตัวเลขถูกทันที ไม่สะสม / พักจนเลยเวลา = เปิดได้ทันที', () => {
    const clock = fakeClock(NOW);
    const { c, log } = run(NOW + 5 * HOUR, clock);
    c.start();
    clock.sleep(3 * HOUR + 1500);
    c.refresh(); // visibilitychange
    assert.equal(log.ticks.at(-1), '01:59:59');
    clock.advance(1000);
    assert.equal(log.ticks.at(-1), '01:59:58');
    clock.sleep(10 * HOUR);
    clock.fireDue(); // timer ที่ค้างยิงช้า
    assert.equal(log.done, 1);
  });

  it('live region: เรียกเมื่อจำนวนนาทีที่เหลือเปลี่ยนเท่านั้น (ไม่ใช่ทุกวินาที)', () => {
    const clock = fakeClock(NOW);
    const { c, log } = run(NOW + 3 * MIN + 30000, clock);
    c.start();
    clock.advance(2 * MIN);
    assert.deepEqual(log.minutes, [3, 2]);
    assert.ok(log.ticks.length >= 120);
    c.stop();
    clock.advance(5 * MIN);
    assert.equal(log.done, 0, 'stop (unmount) แล้วไม่ทำอะไรต่อ');
    assert.equal(clock.pending, 0);
  });

  it('เวลาใน config', () => {
    assert.equal(SCHEDULE.tickMs, 1000);
    assert.equal(SCHEDULE.liveEveryMs, 60000);
    assert.ok(MOTION.lockedShakeMs > 0);
  });
});

describe('แก้จาก S21: สติกเกอร์ที่ระบบไม่รู้จักไม่หาย (กลไก S17)', () => {
  const T0 = Date.parse('2026-11-15T03:00:00.000Z');
  const make = () => {
    const { gift } = createGift({ ...BASE, stickers: ['cat', 'duck'] }, env(T0));
    return { ...gift, blocks: gift.blocks.map((b) => (b.type === 'stickers' ? { ...b, items: [{ id: 'cat' }, { id: 'unicorn', glow: 1 }, { id: 'duck' }] } : b)) };
  };

  it('giftToInput: keepStickers + ชิ้นที่รู้จักแสดงไว้ / editGift ไม่แตะส่วนนี้ = block เดิมทุกตัวอักษร และบันทึกได้', () => {
    const stored = make();
    const input = giftToInput(stored);
    assert.equal(input.keepStickers, true);
    assert.deepEqual(input.stickers, ['cat', 'duck']);
    const edited = editGift(stored, { ...input, recipientName: 'แม่' }, env(T0 + DAY)).gift;
    assert.deepEqual(edited.blocks.find((b) => b.type === 'stickers'), stored.blocks.find((b) => b.type === 'stickers'));
    assert.deepEqual(fields(validateGift(edited)), ['invalid:stickers.items'], 'เข้มงวดไม่ผ่าน');
    assert.deepEqual(validateGift(edited, { previous: stored }), [], 'ค่าเดิมทุกตัวอักษรผ่าน (เหมือน storage)');
  });

  it('ผู้ใช้แก้ส่วนสติกเกอร์ (keepStickers = false) → แทนด้วยที่เลือกใหม่ / ค่าที่ถูกแก้ยังตรวจเข้มงวด', () => {
    const stored = make();
    const changed = editGift(stored, { ...giftToInput(stored), keepStickers: false, stickers: ['duck'] }, env(T0 + DAY)).gift;
    assert.deepEqual(changed.blocks.find((b) => b.type === 'stickers').items, [{ id: 'duck' }]);
    assert.deepEqual(validateGift(changed, { previous: stored }), []);
    const tampered = { ...stored, blocks: stored.blocks.map((b) => (b.type === 'stickers' ? { ...b, items: [{ id: 'unicorn' }, { id: 'dragon' }] } : b)) };
    assert.deepEqual(fields(validateGift(tampered, { previous: stored })), ['invalid:stickers.items']);
  });

  it('สติกเกอร์ที่รู้จักทั้งหมด = ไม่ keep', () => {
    const { gift } = createGift({ ...BASE, stickers: ['cat'] }, env(T0));
    assert.equal(giftToInput(gift).keepStickers, false);
    assert.equal(giftToInput(createGift(BASE, env(T0)).gift).keepStickers, false);
  });
});
