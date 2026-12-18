/* countdown.js — นาฬิกานับถอยหลังของของขวัญที่ตั้งเวลาเปิด (S22)
 * - ทุก tick คำนวณใหม่จาก now() (Date.now) — ไม่สะสมเวลา: แท็บพัก / timer ถูกหน่วง แล้วกลับมาก็ยังถูก
 * - tick ถัดไปตั้งให้ตรงจังหวะที่ตัวเลขวินาทีเปลี่ยน (ไม่ใช่ทุก 1000ms นับจากตอนเริ่ม) / refresh() = คำนวณทันที (กลับมาที่แท็บ)
 * - onMinute เรียกเมื่อจำนวนนาทีที่เหลือเปลี่ยน (live region ประกาศทุก 1 นาที ไม่ใช่ทุกวินาที)
 * - ถึงเวลา (เหลือ ≤ 0) → onDone ครั้งเดียว แล้วหยุดเอง / stop() ยกเลิก timer (view เรียกตอน unmount ผ่าน scope)
 * ไม่แตะ DOM — test ด้วยนาฬิกาจำลองใน node ได้ (tests/schedule.test.js)
 */
import { SCHEDULE } from '../../config.js';
import { countdown } from '../../core/schedule.js';

const MIN_DELAY = 16;

/**
 * @param {Object} config
 * @param {number} config.openAt ms
 * @param {() => number} [config.now]
 * @param {(fn: () => void, ms: number) => () => void} config.setTimer คืนฟังก์ชันยกเลิก (หน้าผู้รับใช้ scope.timeout)
 * @param {(state: ReturnType<typeof countdown>) => void} config.onTick
 * @param {(state: ReturnType<typeof countdown>) => void} [config.onMinute]
 * @param {() => void} config.onDone
 */
export function createCountdown({ openAt, now = () => Date.now(), setTimer, onTick, onMinute = () => {}, onDone }) {
  let cancel = () => {};
  let running = false;
  let lastMinute = null;

  function tick() {
    cancel();
    if (!running) return;
    const at = now();
    const state = countdown(openAt, at);
    if (state.done) {
      running = false;
      onDone();
      return;
    }
    onTick(state);
    if (lastMinute !== null && state.totalMinutes !== lastMinute) onMinute(state);
    lastMinute = state.totalMinutes;
    // จังหวะถัดไป = ตอนที่วินาทีที่แสดงลดลง (เหลือ 3.4 วิ → อีก 0.4 วิ แสดง 3) — ไม่เกิน tickMs
    const remaining = openAt - at;
    const delay = remaining - (state.totalSeconds - 1) * 1000;
    cancel = setTimer(tick, Math.max(MIN_DELAY, Math.min(SCHEDULE.tickMs, delay)));
  }

  return {
    start() {
      if (running) return;
      running = true;
      tick();
    },
    /** คำนวณใหม่ทันที (เช่น กลับมาที่แท็บ) */
    refresh() {
      if (running) tick();
    },
    stop() {
      running = false;
      cancel();
    },
    get running() { return running; }
  };
}
