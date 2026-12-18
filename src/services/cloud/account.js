/* account.js — บัญชีผู้ส่งด้วย Supabase Auth (D3) — ใช้ client จาก services/cloud/client.js (PKCE + detectSessionInUrl)
 *
 * - เข้าสู่ระบบด้วย Google: redirect ทั้งหน้าไป Google → กลับมาที่ redirectTo พร้อม ?code= → supabase-js แลก code เป็น session เองตอนสร้าง client
 * - session เก็บโดย supabase-js (localStorage ของ origin นี้ — ในไฟล์ vendor ไม่ใช่โค้ดของแอป)
 * - profile = { id, name } จาก core/account.js — ไม่มีอีเมล
 * - ออกจากระบบ = scope 'local' (เฉพาะเครื่องนี้ — อุปกรณ์อื่นที่เข้าสู่ระบบอยู่ไม่หลุด)
 * - signInWithPassword: ทางเข้าของ e2e เท่านั้น — main.js ต่อเข้ากับหน้าเว็บเมื่อ devSignInAllowed() (dev + localhost/127.0.0.1)
 * error ทุกตัวเป็น AppError (cloud/offline · auth/failed)
 */
import { LIMITS } from '../../config.js';
import { profileFromUser } from '../../core/account.js';
import { AppError, ErrorCode } from '../../core/errors.js';

const isNetwork = (error) => {
  const e = /** @type {any} */ (error) || {};
  return e.name === 'TypeError' || e.name === 'AuthRetryableFetchError' || /fetch|network/i.test(String(e.message || ''));
};
const toAuthError = (error) => new AppError(isNetwork(error) ? ErrorCode.CloudOffline : ErrorCode.AuthFailed, { cause: error });

/**
 * @param {{ client: any, redirectTo: string }} deps
 */
export function createAccount({ client, redirectTo }) {
  /** @type {import('../../core/account.js').Profile | null} */
  let profile = null;
  const listeners = new Set();

  const apply = (user) => {
    const next = profileFromUser(user, LIMITS.senderName);
    const changed = (next ? next.id : null) !== (profile ? profile.id : null) || (next && profile && next.name !== profile.name);
    profile = next;
    if (changed) listeners.forEach((fn) => fn(profile));
  };

  // ห้ามเรียก client.auth อื่นใน callback นี้ (supabase-js ล็อกอยู่) — แค่อัปเดตสถานะ
  client.auth.onAuthStateChange((event, session) => apply(session ? session.user : null));

  return {
    /** รอ supabase-js อ่าน session ที่เก็บไว้ (และแลก ?code= ถ้ากลับจาก Google) → profile ปัจจุบัน */
    async init() {
      const { data, error } = await client.auth.getSession();
      if (error) throw toAuthError(error);
      apply(data && data.session ? data.session.user : null);
      return profile;
    },

    get profile() { return profile; },

    /** @param {(profile: import('../../core/account.js').Profile | null) => void} fn @returns {() => void} */
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    /** ไปหน้า Google (หน้าเว็บถูกแทนที่ — promise ไม่ resolve ในทางปฏิบัติ) */
    async signInWithGoogle() {
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
      if (error) throw toAuthError(error);
    },

    /** e2e เท่านั้น (main.js ต่อให้เฉพาะ dev + localhost) */
    async signInWithPassword(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw toAuthError(error);
      apply(data.user);
      return profile;
    },

    /** supabase-js ล้าง session ในเครื่องแม้ต่อ server ไม่ได้ (ออฟไลน์ — e2e ตรวจ) / ได้ error กลับมา = session ยังอยู่ → ยังเข้าสู่ระบบ ไม่แสดงว่าออกแล้ว */
    async signOut() {
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) throw toAuthError(error);
      apply(null);
    }
  };
}
