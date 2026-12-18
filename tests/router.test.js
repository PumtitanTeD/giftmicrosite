import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Href, createRouter, parseHash } from '../src/ui/router.js';

describe('parseHash', () => {
  it('หน้ารายการ', () => {
    for (const hash of ['', '#', '#/', null, undefined]) {
      assert.deepEqual(parseHash(hash), { name: 'home', params: {} }, String(hash));
    }
  });

  it('หน้าสร้าง', () => {
    assert.deepEqual(parseHash('#/create'), { name: 'create', params: {} });
  });

  it('หน้าผู้รับ พร้อม id', () => {
    assert.deepEqual(parseHash('#/view/abc-123'), { name: 'view', params: { id: 'abc-123' } });
    assert.deepEqual(parseHash('#/view/a/b'), { name: 'view', params: { id: 'a/b' } });
  });

  it('ถอดรหัส %-encoding ของ id', () => {
    assert.deepEqual(parseHash('#/view/gift-1%3Aasset'), { name: 'view', params: { id: 'gift-1:asset' } });
    assert.deepEqual(parseHash('#/view/%E0%B8%81'), { name: 'view', params: { id: 'ก' } });
  });

  it('%-encoding ที่ผิด → not found', () => {
    for (const hash of ['#/view/%', '#/view/%E0%A4%A', '#/view/abc%ZZ']) {
      assert.deepEqual(parseHash(hash), { name: 'notFound', params: {} }, hash);
    }
  });

  it('เส้นทางที่ไม่รู้จัก และ #/view/ ที่ไม่มี id → หน้ารายการ', () => {
    for (const hash of ['#/view/', '#/view', '#/unknown', '#create', '#/create/extra']) {
      assert.deepEqual(parseHash(hash), { name: 'home', params: {} }, hash);
    }
  });

  it('S15 หน้าสร้างพร้อม query (เลือกดอกไว้แล้ว) / เส้นทางอื่นไม่สนใจ query', () => {
    assert.deepEqual(parseHash('#/create?product=rose-red'), { name: 'create', params: { product: 'rose-red' } });
    assert.deepEqual(parseHash('#/create?stem=tulip-red&x=1'), { name: 'create', params: { stem: 'tulip-red', x: '1' } });
    assert.deepEqual(parseHash('#/create?stem=a&stem=b'), { name: 'create', params: { stem: 'a' } }, 'key ซ้ำใช้ตัวแรก');
    assert.deepEqual(parseHash('#/create?product=%E0%B8%81%'), { name: 'create', params: { product: 'ก%' } }, '%-encoding ผิดไม่ throw');
    assert.deepEqual(parseHash('#/create?'), { name: 'create', params: {} });
    assert.deepEqual(parseHash('#/?x=1'), { name: 'home', params: {} });
    assert.deepEqual(parseHash('#/view/abc?x=1'), { name: 'view', params: { id: 'abc' } });
  });

  it('S15 หน้าภาษาดอกไม้', () => {
    assert.deepEqual(parseHash('#/flowers'), { name: 'flowers', params: {} });
    assert.deepEqual(parseHash('#/flowers?x=1'), { name: 'flowers', params: {} });
    assert.deepEqual(parseHash(Href.flowers), { name: 'flowers', params: {} });
  });

  it('S15 Href.createWith → parseHash อ่านกลับได้ค่าเดิม', () => {
    for (const query of [{ product: 'rose-red' }, { stem: 'tulip-pink' }, { product: 'a b&c' }]) {
      assert.deepEqual(parseHash(Href.createWith(query)), { name: 'create', params: query });
    }
  });

  it('Href.view เข้ารหัสแล้ว parseHash อ่านกลับได้ id เดิม', () => {
    for (const id of ['abc', 'gift-1:asset:photo', 'a b/c?d#e', 'ก ข', '100%']) {
      assert.deepEqual(parseHash(Href.view(id)), { name: 'view', params: { id } }, id);
    }
    assert.deepEqual(parseHash(Href.home).name, 'home');
    assert.deepEqual(parseHash(Href.create).name, 'create');
  });
});

describe('S16 หน้าแก้ไข', () => {
  it('parseHash #/edit/<id> + Href.edit อ่านกลับได้ id เดิม', () => {
    assert.deepEqual(parseHash('#/edit/abc-123'), { name: 'edit', params: { id: 'abc-123' } });
    assert.deepEqual(parseHash('#/edit/abc?x=1'), { name: 'edit', params: { id: 'abc' } });
    assert.deepEqual(parseHash('#/edit/%'), { name: 'notFound', params: {} });
    assert.deepEqual(parseHash('#/edit/'), { name: 'home', params: {} });
    for (const id of ['abc', 'gift-1:asset:photo', 'a b/c?d#e', 'ก ข', '100%']) {
      assert.deepEqual(parseHash(Href.edit(id)), { name: 'edit', params: { id } }, id);
    }
  });
});

describe('ถามก่อนออกจากหน้า (canLeave) — S16 + history ไม่ซ้ำ (S17)', () => {
  /**
   * browser จำลอง: session history เป็นรายการ { hash, state } + ตำแหน่งปัจจุบัน
   * - click(hash): รายการใหม่ (ตัดรายการข้างหน้าทิ้ง) state = null แล้วยิง hashchange
   * - go(n): เดินในรายการเดิม ยิง hashchange ถ้า hash เปลี่ยน / replaceState: แก้ state ของรายการปัจจุบัน (ไม่ยิง)
   */
  function fakeBrowser(hash) {
    const listeners = new Set();
    const entries = [{ hash, state: null }];
    let at = 0;
    const fire = () => listeners.forEach((fn) => fn());
    const win = {
      location: {},
      document: { title: '' },
      history: {
        get state() { return entries[at].state; },
        get length() { return entries.length; },
        replaceState(state) { entries[at].state = state; },
        go(n) {
          const before = entries[at].hash;
          at = Math.max(0, Math.min(entries.length - 1, at + n));
          if (entries[at].hash !== before) fire();
        }
      },
      addEventListener(type, fn) { if (type === 'hashchange') listeners.add(fn); },
      removeEventListener(type, fn) { listeners.delete(fn); },
      scrollTo() {},
      click(next) {
        entries.splice(at + 1);
        entries.push({ hash: next, state: null });
        at++;
        fire();
      },
      back() { win.history.go(-1); },
      forward() { win.history.go(1); },
      entries: () => entries.map((entry) => entry.hash),
      at: () => at
    };
    Object.defineProperty(win.location, 'hash', {
      get: () => entries[at].hash,
      set: (value) => { if (value !== entries[at].hash) win.click(value); }
    });
    return win;
  }

  function setup(answers, start = '#/') {
    const log = [];
    const asked = [];
    let dirty = true;
    const form = (name) => () => ({
      mount() { log.push('mount ' + name); },
      unmount() { log.push('unmount ' + name); },
      canLeave() { asked.push(dirty); return !dirty || answers.shift(); }
    });
    const plain = (name) => () => ({ mount() { log.push('mount ' + name); }, unmount() { log.push('unmount ' + name); } });
    const win = fakeBrowser(start);
    const router = createRouter({ container: { textContent: '' }, routes: { home: plain('home'), create: form('create'), edit: form('edit'), view: plain('view') }, win });
    router.start();
    return { win, router, log, asked, setDirty: (value) => { dirty = value; } };
  }

  it('คลิกลิงก์ออก + "ยกเลิก" → อยู่หน้าเดิม ไม่ unmount / ไม่มีรายการซ้ำใน history', () => {
    const { win, log, asked } = setup([false]);
    win.click('#/edit/g1');
    win.click('#/');
    assert.deepEqual(log, ['mount home', 'unmount home', 'mount edit']);
    assert.deepEqual(asked, [true]);
    assert.equal(win.location.hash, '#/edit/g1');
    assert.equal(win.entries().filter((hash) => hash === '#/edit/g1').length, 1);
  });

  it('ปุ่มย้อนของ browser + "ยกเลิก" → อยู่หน้าเดิม / ย้อนอีกครั้ง + "ตกลง" → ออกได้ในครั้งเดียว', () => {
    const { win, log } = setup([false, true]);
    win.click('#/edit/g1');
    win.back();
    assert.equal(win.location.hash, '#/edit/g1', 'ยกเลิกแล้วกลับมาที่รายการเดิม');
    assert.deepEqual(win.entries(), ['#/', '#/edit/g1'], 'history ไม่มีรายการซ้ำ');
    assert.equal(log.at(-1), 'mount edit');
    win.back();
    assert.equal(win.location.hash, '#/');
    assert.equal(win.at(), 0, 'ย้อนครั้งเดียวถึงหน้าก่อนหน้า');
    assert.deepEqual(log.slice(-2), ['unmount edit', 'mount home']);
  });

  it('ย้อนข้ามหลายรายการ / ไปข้างหน้า + "ยกเลิก" → กลับรายการเดิม', () => {
    const { win, setDirty } = setup([false, false]);
    setDirty(false);
    win.click('#/view/a');
    win.click('#/');
    win.click('#/edit/g1');
    setDirty(true);
    win.history.go(-3);
    assert.equal(win.location.hash, '#/edit/g1');
    assert.equal(win.at(), 3);
    // ไปข้างหน้า: จากหน้าผู้รับ (ไม่ถาม) ย้อนไป #/view/a แล้วเปิดหน้าสร้าง → ย้อนกลับ (ถาม → ยกเลิก)
    setDirty(false);
    win.history.go(-2);
    assert.equal(win.location.hash, '#/view/a');
    setDirty(true);
    win.click('#/create');
    win.back();
    assert.equal(win.location.hash, '#/create');
    assert.deepEqual(win.entries(), ['#/', '#/view/a', '#/create'], 'ไม่มีรายการซ้ำ');
  });

  it('ปุ่มไปข้างหน้า + "ยกเลิก" → กลับรายการเดิม (รายการข้างหน้ายังอยู่)', () => {
    const { win, setDirty } = setup([false]);
    setDirty(false);
    win.click('#/edit/g1');
    win.click('#/view/a');
    win.back(); // หน้าผู้รับไม่ถาม → กลับมาหน้าแก้ไข (mount ใหม่)
    setDirty(true);
    win.forward();
    assert.equal(win.location.hash, '#/edit/g1');
    assert.equal(win.at(), 1);
    assert.deepEqual(win.entries(), ['#/', '#/edit/g1', '#/view/a']);
  });

  it('ตอบ "ตกลง" → ออกได้', () => {
    const { win, log } = setup([true]);
    win.click('#/edit/g1');
    win.click('#/');
    assert.deepEqual(log.slice(-2), ['unmount edit', 'mount home']);
  });

  it('ไม่มีอะไรต้องบันทึก (บันทึกแล้ว) → ไม่ถาม ไปหน้าผู้รับได้เลย', () => {
    const { win, router, log, asked, setDirty } = setup([]);
    win.click('#/edit/g1');
    setDirty(false);
    router.navigate(Href.view('g1'));
    assert.deepEqual(asked, [false]);
    assert.equal(log.at(-1), 'mount view');
  });

  it('view ที่ไม่มี canLeave ไม่ถูกถาม / state อื่นใน history ไม่หาย', () => {
    const { win, log } = setup([]);
    win.history.replaceState({ other: 1, routerIndex: 0 });
    win.click('#/view/g1');
    assert.deepEqual(log.slice(-2), ['unmount home', 'mount view']);
    win.back();
    assert.deepEqual(win.history.state, { other: 1, routerIndex: 0 });
  });
});
