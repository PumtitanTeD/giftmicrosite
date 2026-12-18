/* main.js — bootstrap: สร้าง services → ตั้งค่า motion CSS vars → migrate ข้อมูลเก่า → บัญชี (D3) → router → mount
 *
 * บัญชี (D3 — FEATURES.cloud + hostname ตรงกับ environment ที่ตั้งค่าแล้ว):
 * - โหมดในเครื่อง (ยังไม่เข้าสู่ระบบ) = เหมือนเดิมทุกอย่าง: ไม่โหลด vendor/supabase ไม่มี network ออกนอกเครื่อง
 * - โหลดโมดูลของ cloud (dynamic import) เมื่อ: กลับจาก Google (?code= / ?error=) / เครื่องนี้เข้าสู่ระบบค้างไว้ (preference hint) / แตะ "เข้าสู่ระบบ"
 * - เข้าสู่ระบบแล้ว: ทุกหน้าใช้ cloud adapter (storage ของ view ใหม่ทุกตัว) + ตรวจ version.json ครั้งแรก / ออก = กลับไปใช้ IndexedDB
 * - ทางเข้าของ e2e (window.giftmicrositeDev.signIn — email + password) มีเฉพาะ dev บน localhost / 127.0.0.1 (core/account.js devSignInAllowed)
 *
 * โหมดผู้รับ (D4 — เปิดหน้าด้วย #/g/<token>): แอปเล็กที่มีแค่หน้าผู้รับ (views/receive.js)
 * - ไม่เปิด IndexedDB ไม่ย้ายข้อมูล v1 ไม่อ่าน/เขียนบัญชี ไม่โหลด supabase-js — เรียก Edge Function ด้วย fetch (services/cloud/receiver.js)
 * - ค่าเปิดเสียงจำในหน่วยความจำเท่านั้น (ผู้รับไม่มีอะไรถูกเก็บในเครื่อง)
 * - ไปหน้าอื่น (เช่น "สร้างของขวัญ" / "ไปหน้าแรก") = โหลดหน้าใหม่เป็นแอปเต็ม / กลับกัน แอปเต็มเจอ #/g/ = โหลดหน้าใหม่เป็นโหมดผู้รับ
 */
import { CLOUD, FEATURES, MOTION, STORAGE } from './config.js';
import { devSignInAllowed, parseAuthReturn, stripAuthParams } from './core/account.js';
import { cloudTarget } from './core/environment.js';
import { AppError, ErrorCode, isAppError } from './core/errors.js';
import { shareLink } from './core/share.js';
import { createImportMarks } from './services/import-marks.js';
import { createPendingShare, createShareLinks } from './services/share-links.js';
import { createMemoryStore, readPreference, writePreference } from './services/storage/preferences.js';
import { compressImage, measureImage } from './services/image.js';
import { runLegacyMigration } from './services/migrate-legacy.js';
import { createAudioService } from './services/audio.js';
import { createStorage } from './services/storage/index.js';
import { createLegacyStore } from './services/storage/legacy-localstorage.js';
import { t } from './i18n/th.js';
import { createToast } from './ui/dom.js';
import { createRouter, parseHash } from './ui/router.js';
import { createCreateView, createEditView } from './ui/views/create.js';
import { createFlowersView } from './ui/views/flowers.js';
import { createHomeView } from './ui/views/home.js';
import { createNotFoundView } from './ui/views/not-found.js';
import { createGiftView } from './ui/views/view.js';

/** config.MOTION → CSS custom properties: CSS ใช้ var(--motion-*) เท่านั้น ไม่มีตัวเลขเวลาซ้ำ */
const MOTION_CSS_VARS = {
  '--motion-shake': MOTION.shakeMs,
  '--motion-lid': MOTION.lidMs,
  '--motion-box-out': MOTION.boxOutMs,
  '--motion-bouquet-rise': MOTION.bouquetRiseMs,
  '--motion-bouquet-sway': MOTION.bouquetSwayMs,
  '--motion-reveal': MOTION.revealMs,
  '--motion-bob': MOTION.bobMs,
  '--motion-hover': MOTION.hoverMs,
  '--motion-confetti': MOTION.confettiMs,
  '--motion-petals': MOTION.petalsMs,
  '--motion-page-turn': MOTION.pageTurnMs,
  '--motion-photo-swap': MOTION.photoSwapMs,
  '--motion-snow': MOTION.snowMs,
  '--motion-fireworks': MOTION.fireworksMs,
  '--motion-hearts': MOTION.heartsMs,
  '--motion-flame-flicker': MOTION.flameFlickerMs,
  '--motion-candle-step': MOTION.candleStepMs,
  '--motion-candle-out': MOTION.candleOutMs,
  '--motion-smoke': MOTION.smokeMs,
  '--motion-wish-pop': MOTION.wishPopMs,
  '--motion-gift-tap': MOTION.giftTapMs,
  '--motion-balloon-lag': MOTION.balloonLagMs,
  '--motion-balloon-sway': MOTION.balloonSwayMs,
  '--motion-balloon-release': MOTION.balloonReleaseMs,
  '--motion-balloon-step': MOTION.balloonReleaseStepMs,
  '--motion-sparkle': MOTION.sparkleMs,
  '--motion-sticker-pop': MOTION.stickerPopMs,
  '--motion-sticker-step': MOTION.stickerStepMs,
  '--motion-signature': MOTION.signatureMs,
  '--motion-locked-shake': MOTION.lockedShakeMs,
  '--motion-seal-pop': MOTION.sealPopMs,
  '--motion-flap-open': MOTION.flapOpenMs,
  '--motion-letter-slide': MOTION.letterSlideMs,
  '--motion-letter-settle': MOTION.letterSettleMs,
  '--motion-loading-pulse': MOTION.loadingPulseMs
};

/** ชื่อหน้าต่อ route — ลิงก์เสียของหน้าผู้รับ (notFound) ใช้ชื่อเดียวกับหน้าผู้รับ */
const PAGE_TITLE_KEYS = {
  home: 'title.home',
  create: 'title.create',
  flowers: 'title.flowers',
  view: 'title.view',
  edit: 'title.edit',
  receive: 'title.view', // D4: หน้าผู้รับจากลิงก์ลับ — ทุกสถานะ (รอ / ล็อก / แกะแล้ว / ลิงก์เปิดไม่ได้)
  notFound: 'title.view'
};

/** รอ promise ไม่เกิน ms — เกินแล้วไปต่อ (resolve undefined) แต่ promise เดิมยังทำงานต่อ */
const within = (promise, ms) => Promise.race([promise, new Promise((resolve) => setTimeout(resolve, ms))]);

/**
 * สถานะบัญชี (D3) — storage ที่ view ใช้ตามสถานะ / โหลดโมดูลของ cloud ครั้งเดียวเมื่อจำเป็น
 * @param {{ local: import('./services/storage/index.js').StorageService, target: { name: string } | null, toast: { show(message: string): void }, onChange: () => void }} deps
 */
function createSession({ local, target, toast, onChange }) {
  const marks = createImportMarks();
  const links = createShareLinks();
  const pending = createPendingShare();
  const state = { profile: null, storage: local, importer: null, error: null, importDismissed: false, pendingShare: null };
  let cloudPromise = null;

  function loadCloud() {
    if (!cloudPromise) {
      cloudPromise = (async () => {
        const [{ createCloudClient }, { createAccount }, { createCloudStorage }, { createImporter }, { checkVersion, createWriteGate }] = await Promise.all([
          import('./services/cloud/client.js'),
          import('./services/cloud/account.js'),
          import('./services/storage/cloud.js'),
          import('./services/cloud/import.js'),
          import('./services/version-check.js')
        ]);
        const created = await createCloudClient(window.location.hostname);
        if (!created) throw new AppError(ErrorCode.CloudFailed);
        const writeGate = createWriteGate();
        const cloud = createCloudStorage({ client: created.client, writeGate });
        const account = createAccount({ client: created.client, redirectTo: window.location.origin + window.location.pathname });
        let versionChecked = false;
        account.subscribe((profile) => {
          state.profile = profile;
          state.storage = profile ? cloud : local;
          state.importer = profile ? createImporter({ local, cloud, marks, accountId: profile.id }) : null;
          state.importDismissed = false;
          // D4: กด "ส่งลิงก์ให้ผู้รับ" ก่อนเข้าสู่ระบบ → นำชิ้นนั้นขึ้นบัญชีทันที (หน้ารายการรอผลแล้วเปิดแผ่นส่งลิงก์)
          const giftId = profile ? pending.take() : null;
          state.pendingShare = giftId ? state.importer.importGift(giftId) : null;
          if (state.pendingShare) state.pendingShare.catch(() => {}); // หน้ารายการแสดง error เอง
          writePreference(STORAGE.accountHintKey, profile ? '1' : '');
          if (profile && !versionChecked) {
            versionChecked = true;
            checkVersion().then(async (result) => {
              writeGate.apply(result);
              if (!result.outdated) return;
              const { buildUpdateBanner } = await import('./ui/components/update-banner.js');
              document.body.prepend(buildUpdateBanner({ onReload: () => window.location.reload() }));
            });
          }
          onChange();
        });
        return account;
      })();
      cloudPromise.catch(() => { cloudPromise = null; }); // โหลดไม่ได้ (ออฟไลน์) → ครั้งหน้าลองใหม่
    }
    return cloudPromise;
  }

  return {
    get storage() { return state.storage; },
    get profile() { return state.profile; },

    /** ตอนเปิดหน้า: กลับจาก Google / เคยเข้าสู่ระบบค้างไว้ → อ่าน session (รอไม่เกิน CLOUD.sessionWaitMs — ช้ากว่านั้นหน้าเว็บมาก่อน แล้วสลับเมื่อพร้อม) */
    async start() {
      const back = parseAuthReturn(window.location.search);
      if (back.error) state.error = new AppError(back.error);
      if (back.code || readPreference(STORAGE.accountHintKey, '') === '1') {
        try {
          const account = await loadCloud();
          await within(account.init(), CLOUD.sessionWaitMs);
        } catch (err) {
          if (back.code) state.error = isAppError(err) ? err : new AppError(ErrorCode.AuthFailed);
        }
      }
      // ล้าง ?code= / ?error= ออกจาก URL หลัง supabase-js อ่านแล้ว (reload ซ้ำต้องไม่แลก code เดิมอีก) — คง state ของ router
      if (back.isReturn) {
        const url = window.location.pathname + stripAuthParams(window.location.search) + window.location.hash;
        window.history.replaceState(window.history.state, '', url);
      }
    },

    /**
     * @param {boolean} [consumeError] false = ไม่นับว่าแสดง error แล้ว (แผ่นเข้าสู่ระบบของปุ่มส่งลิงก์ — D4)
     * @returns {import('./ui/components/account.js').AccountUi}
     */
    ui(consumeError = true) {
      const error = consumeError ? state.error : null;
      if (consumeError) state.error = null; // แสดงครั้งเดียว
      return {
        available: !!target,
        profile: state.profile,
        error,
        importedIds: marks.importedIds(),
        importer: state.importer,
        importDismissed: state.importDismissed,
        dismissImport: () => { state.importDismissed = true; },
        signIn: async () => { await (await loadCloud()).signInWithGoogle(); },
        signOut: async () => {
          await (await loadCloud()).signOut();
          toast.show(t('account.signedOut'));
        }
      };
    },

    /**
     * ลิงก์ลับของผู้ส่ง (D4) — components/share-sheet.js SharingUi
     * @returns {import('./ui/components/share-sheet.js').SharingUi}
     */
    sharing() {
      const accountId = () => (state.profile ? state.profile.id : '');
      return {
        signedIn: () => !!state.profile,
        get shares() { return state.profile && state.storage.shares ? state.storage.shares : null; },
        remembered: (giftId) => links.get(accountId(), giftId),
        remember: (giftId, shareId, token) => links.remember(accountId(), giftId, shareId, token),
        forget: (giftId) => links.forget(accountId(), giftId),
        linkFor: (token) => shareLink(window.location.origin + window.location.pathname, token),
        setPending: (giftId) => pending.set(giftId),
        clearPending: () => pending.clear(),
        takePending: () => {
          const promise = state.pendingShare;
          state.pendingShare = null;
          return promise;
        },
        account: this.ui(false)
      };
    },

    /** e2e (dev + localhost เท่านั้น — ผู้เรียกตรวจ devSignInAllowed แล้ว) */
    async devSignIn(email, password) {
      await (await loadCloud()).signInWithPassword(email, password);
    }
  };
}

function applyMotionVars(root) {
  for (const [name, ms] of Object.entries(MOTION_CSS_VARS)) {
    root.style.setProperty(name, ms + 'ms');
  }
}

/** view ที่โหลดหน้าใหม่ทันที — สลับระหว่างโหมดผู้รับกับแอปเต็ม (คนละชุด service) */
const reloadView = () => ({ mount() { window.location.reload(); }, unmount() {} });

/** โหมดผู้รับ (D4): ไม่มี storage ไม่มีบัญชี — หน้าเดียวคือ #/g/<token> */
async function bootstrapReceiver() {
  applyMotionVars(document.documentElement);
  const target = FEATURES.cloud ? cloudTarget(window.location.hostname, CLOUD) : null;
  const api = target ? (await import('./services/cloud/receiver.js')).createReceiverApi({ url: target.url }) : null;
  const { createReceiveView } = await import('./ui/views/receive.js'); // แอปเต็มไม่โหลดหน้านี้ (และ share-token.js)
  // ค่าเปิดเสียง: อ่านค่าที่เครื่องนี้เคยตั้งไว้ได้ (ถ้ามี) แต่สิ่งที่ผู้รับกดจำในหน่วยความจำเท่านั้น — ไม่เขียนลงเครื่อง
  const memory = createMemoryStore();
  const audio = createAudioService({
    prefs: {
      read: () => readPreference(STORAGE.soundPrefKey, readPreference(STORAGE.soundPrefKey, 'off'), memory),
      write: (value) => { writePreference(STORAGE.soundPrefKey, value, memory); }
    }
  });
  const router = createRouter({
    container: document.getElementById('app'),
    title: (name) => t(PAGE_TITLE_KEYS[name] || PAGE_TITLE_KEYS.receive),
    routes: {
      receive: () => createReceiveView({ api, audio }),
      home: reloadView // หน้าอื่นทุกหน้า = แอปเต็ม
    }
  });
  router.start();
}

async function bootstrap() {
  if (parseHash(window.location.hash).name === 'receive') {
    await bootstrapReceiver();
    return;
  }
  applyMotionVars(document.documentElement);

  const local = createStorage();
  const audio = createAudioService(); // S23: ไม่สร้าง AudioContext จนกว่าผู้ดูจะแตะในหน้าผู้รับ
  const toast = createToast(document.getElementById('toast'), MOTION.toastMs);
  const images = { compress: compressImage };

  // ย้ายข้อมูล v1 ก่อนแสดงหน้าแรก — พลาดก็ไม่ขวางแอป (ครั้งหน้าลองใหม่)
  try {
    await runLegacyMigration({ storage: local, legacy: createLegacyStore(), measureImage });
  } catch (err) {
    console.warn('[migrate] ย้ายข้อมูลเก่าไม่สำเร็จ', err && err.code);
  }

  const target = FEATURES.cloud ? cloudTarget(window.location.hostname, CLOUD) : null;
  let started = false;
  // เข้า/ออกจากระบบ หรือนำของขึ้นบัญชีแล้ว → หน้ารายการสร้างใหม่ด้วย storage ปัจจุบัน (หน้าอื่นไม่ถูกขัด — ฟอร์มที่กรอกค้างไม่หาย)
  const reloadHome = () => { if (started && parseHash(window.location.hash).name === 'home') router.reload(); };
  const session = createSession({ local, target, toast, onChange: reloadHome });
  if (target) await session.start();
  if (target && devSignInAllowed(target.name, window.location.hostname)) {
    window.giftmicrositeDev = Object.freeze({ signIn: (email, password) => session.devSignIn(email, password) });
  }

  const router = createRouter({
    container: document.getElementById('app'),
    title: (name) => t(PAGE_TITLE_KEYS[name] || PAGE_TITLE_KEYS.home),
    routes: {
      home: () => createHomeView({ storage: session.storage, toast, account: target ? session.ui() : null, onAccountChange: reloadHome, sharing: target ? session.sharing() : null }),
      create: () => createCreateView({ storage: session.storage, images, toast, navigate: (href) => router.navigate(href), defaultSender: session.profile ? session.profile.name : '' }),
      flowers: () => createFlowersView(),
      view: () => createGiftView({ storage: session.storage, audio, toast, sharing: target ? session.sharing() : null }),
      edit: () => createEditView({ storage: session.storage, images, toast, navigate: (href) => router.navigate(href) }),
      receive: reloadView, // ลิงก์ลับ = โหมดผู้รับ (ไม่ใช้ storage ของผู้ส่ง)
      notFound: () => createNotFoundView()
    }
  });
  router.start();
  started = true;
}

bootstrap();
