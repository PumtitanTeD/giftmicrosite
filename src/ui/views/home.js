/* views/home.js — หน้ารายการของขวัญ
 * - ยังไม่มีของขวัญ → หน้าแนะนำผู้ใช้ใหม่แทนรายการ
 * - ตั้งเวลาเปิด (S22): ป้าย "รอเวลาเปิด" + meta "· เปิดได้ {วันที่}" จนถึงเวลา (ถึงเวลาระหว่างเปิดหน้าอยู่ = หายเอง)
 * - ท้ายหน้า: ของขวัญที่อ่านไม่ได้ (ข้อมูลเสีย / schema ใหม่กว่า) พร้อมปุ่มลบทีละชิ้น — ไม่แสดงถ้าไม่มี
 * - บัญชี (D3 — components/account.js): แถบบัญชีบนสุด / เข้าสู่ระบบแล้ว = รายการจากบัญชี + แถบนำของในเครื่องขึ้นบัญชี
 *   + ลิงก์ลบสำเนาในเครื่องที่นำขึ้นแล้ว / ยังไม่เข้าสู่ระบบ = รายการในเครื่อง (ชิ้นที่นำขึ้นแล้วมีป้าย "นำขึ้นแล้ว")
 *   storage ที่ได้รับ = ของบัญชีหรือของเครื่อง ตามสถานะตอนสร้าง view (main.js สร้าง view ใหม่เมื่อเข้า/ออกจากระบบ)
 * - ลิงก์ลับ (D4 — components/share-sheet.js): ปุ่ม "ส่งลิงก์ให้ผู้รับ" ในการ์ดทุกใบ (มีระบบบัญชี) / เข้าสู่ระบบแล้ว: ป้าย "ส่งลิงก์แล้ว"
 *   หรือ "ผู้รับเปิดแล้ว" + "💌 {n}" เมื่อมีคำตอบ (แตะ = แผ่นรายการคำตอบ) — อ่านจาก storage.shares.overview() (พลาด = ไม่มีป้าย ไม่ขวางรายการ)
 *   กดส่งลิงก์ตอนยังไม่เข้าสู่ระบบ → เข้าสู่ระบบ → main.js นำชิ้นนั้นขึ้นบัญชี → หน้านี้เปิดแผ่นส่งลิงก์ต่อทันที (sharing.takePending)
 */
import { getPart } from '../../core/parts.js';
import { getProduct, selectableProducts } from '../../core/products.js';
import { buildBalloonThumb } from '../components/balloons.js';
import { buildStemHead, renderCustomBouquet } from '../components/bouquet-composer.js';
import { renderCake } from '../components/cake-composer.js';
import { t } from '../../i18n/th.js';
import { buildAccountBar, buildImportBanner, buildRemoveCopies, buildSignInSheet } from '../components/account.js';
import { buildLoadError } from '../components/panels.js';
import { openReplies, openShare } from '../components/share-sheet.js';
import { shareBadges } from '../../core/share.js';
import { createScope, el } from '../dom.js';
import { cakeName, envelopeName, errorText, formatDate, productName, stemName, themeName } from '../format.js';
import { Href } from '../router.js';

/**
 * @param {Object} deps
 * @param {import('../../services/storage/index.js').StorageService} deps.storage
 * @param {{ show(message: string): void }} deps.toast
 * @param {(message: string) => boolean} [deps.confirm]
 * @param {import('../components/account.js').AccountUi} [deps.account] ไม่ส่ง = ไม่มีระบบบัญชี (แอปในเครื่องล้วน)
 * @param {() => void} [deps.onAccountChange] เข้า/ออกจากระบบ หรือนำของขึ้นแล้ว → main.js สร้างหน้านี้ใหม่ด้วย storage ที่ถูกต้อง
 * @param {import('../components/share-sheet.js').SharingUi | null} [deps.sharing] (D4) ไม่ส่ง = ไม่มีปุ่มส่งลิงก์
 * @returns {import('../router.js').View}
 */
export function createHomeView({ storage, toast, confirm = (message) => window.confirm(message), account = null, onAccountChange = () => {}, sharing = null }) {
  let scope = null;
  let container = null;
  let generation = 0;      // กันผลของการโหลดรอบเก่ามาทับรอบใหม่
  /** @type {string[]} */
  let thumbUrls = [];
  /** @type {ReturnType<typeof shareBadges>} */
  let badges = new Map();

  const stale = (gen) => !scope || scope.disposed || gen !== generation;

  const UNREADABLE_REASON_KEYS = {
    newer: 'home.unreadableReasonNewer',
    damaged: 'home.unreadableReasonDamaged'
  };

  function revokeThumbs() {
    thumbUrls.forEach((url) => URL.revokeObjectURL(url));
    thumbUrls = [];
  }

  function show(node) {
    container.textContent = '';
    container.appendChild(node);
    window.scrollTo(0, 0);
  }

  /** แผ่นเข้าสู่ระบบสำหรับปุ่มใน panel error (session หมดอายุ) */
  function openSignIn(opener) {
    buildSignInSheet({ scope, account, opener: () => opener }).open();
  }

  async function refresh() {
    const gen = ++generation;
    let gifts;
    let unreadable;
    let plan = { pending: [], imported: [] };
    let overview = null;
    try {
      [gifts, unreadable, plan, overview] = await Promise.all([
        storage.gifts.list(),
        storage.gifts.listUnreadable().catch(() => []), // ส่วนเสริม: อ่านไม่ได้ก็ไม่ขวางรายการหลัก
        account && account.importer ? account.importer.plan().catch(() => plan) : plan, // ส่วนเสริมเช่นกัน
        storage.shares ? storage.shares.overview().catch(() => null) : null // D4 ป้ายลิงก์ / คำตอบ — ส่วนเสริม
      ]);
    } catch (err) {
      if (stale(gen)) return;
      const bar = account ? buildAccountBar({ scope, account, toast }) : null;
      const panel = buildLoadError(err, {
        scope,
        onRetry: () => refresh(),
        onSignIn: account && account.available ? () => openSignIn(document.activeElement) : undefined
      });
      show(el('section', null, [bar, panel]));
      return;
    }
    if (stale(gen)) return;

    revokeThumbs();
    badges = overview ? shareBadges(overview.shares, overview.replies, Date.now()) : new Map();
    const hasGifts = gifts.length > 0;
    const head = el('div', { class: 'page-head' }, [
      el('div', null, [
        el('h1', { text: t('home.title') }),
        el('p', { class: 'muted', text: hasGifts ? t('home.count', { count: gifts.length }) : t('home.countEmpty') })
      ]),
      el('div', { class: 'page-actions' }, [
        el('a', { href: Href.flowers, class: 'btn btn-secondary', text: t('home.flowersLink') }),
        // ยังไม่มีของขวัญ: ปุ่มหลักอยู่ในหน้าแนะนำแล้ว ไม่ซ้ำที่หัวหน้า
        hasGifts ? el('a', { href: Href.create, class: 'btn btn-primary', text: t('home.new') }) : null
      ])
    ]);
    const body = hasGifts
      ? el('ul', { class: 'gift-list' }, gifts.map((gift) => giftCard(gift, gen)))
      : buildOnboarding();
    const signedIn = !!(account && account.profile);
    show(el('section', null, [
      account ? buildAccountBar({ scope, account, toast }) : null,
      head,
      signedIn ? buildImportBanner({ scope, account, pending: plan.pending, toast, onChanged: onAccountChange }) : null,
      body,
      signedIn ? buildRemoveCopies({ scope, account, count: plan.imported.length, toast, confirm, onChanged: onAccountChange }) : null,
      unreadable.length ? buildUnreadable(unreadable, gen) : null
    ]));
  }

  /** ลบแล้วโหลดรายการใหม่ — ใช้ร่วมกันทั้งการ์ดปกติและรายการที่อ่านไม่ได้ */
  async function removeAndRefresh(id, confirmText, gen) {
    if (!confirm(confirmText)) return;
    try {
      await storage.gifts.remove(id);
      if (stale(gen)) return;
      toast.show(t('home.deleted'));
      await refresh();
    } catch (err) {
      toast.show(errorText(err));
    }
  }

  /** @param {import('../../core/gift.js').UnreadableGift[]} items */
  function buildUnreadable(items, gen) {
    const titleId = 'unreadable-title';
    return el('section', { class: 'unreadable', 'aria-labelledby': titleId }, [
      el('h2', { id: titleId, class: 'unreadable-title', text: t('home.unreadableTitle', { count: items.length }) }),
      el('p', { class: 'muted small', text: t('home.unreadableText') }),
      el('ul', { class: 'unreadable-list' }, items.map((item) => {
        const name = item.recipientName ? t('home.unreadableNamed', { to: item.recipientName }) : t('home.unreadableUnnamed');
        const del = el('button', {
          type: 'button',
          class: 'btn btn-ghost btn-sm',
          'aria-label': t('home.unreadableDeleteLabel', { name }),
          text: t('home.delete')
        });
        scope.on(del, 'click', () => removeAndRefresh(item.id, t('home.confirmDeleteUnreadable'), gen));
        return el('li', { class: 'unreadable-item' }, [
          el('div', { class: 'unreadable-meta' }, [
            el('p', { class: 'unreadable-name', text: name }),
            el('p', { class: 'muted small', text: t(UNREADABLE_REASON_KEYS[item.reason] || UNREADABLE_REASON_KEYS.damaged) })
          ]),
          del
        ]);
      }))
    ]);
  }

  /** หน้าแนะนำ: title → lead → 3 ขั้นตอน → ปุ่มเริ่ม → note — ภาพช่อดอกไม้ชิ้นแรกในแคตตาล็อกเป็นภาพประกอบเล็กๆ */
  function buildOnboarding() {
    const [art] = selectableProducts('flower');
    return el('div', { class: 'onboard' }, [
      art ? el('img', { class: 'onboard-art', src: art.thumb, alt: '', width: art.thumbWidth, height: art.thumbHeight }) : null,
      el('h2', { class: 'onboard-title', text: t('onboard.title') }),
      el('p', { class: 'onboard-lead', text: t('onboard.lead') }),
      el('ol', { class: 'onboard-steps' }, ['onboard.step1', 'onboard.step2', 'onboard.step3'].map((key) => el('li', { text: t(key) }))),
      el('a', { href: Href.create, class: 'btn btn-primary', text: t('home.emptyAction') }),
      // "เก็บไว้ในเครื่องนี้" ไม่จริงเมื่อเข้าสู่ระบบแล้ว (เก็บในบัญชี)
      account && account.profile ? null : el('p', { class: 'onboard-note', text: t('onboard.note') })
    ]);
  }

  /** ไม่มีรูป: พื้นของกรอบใช้สีตามธีมของของขวัญ */
  function emptyThumb(theme) {
    return el('div', { class: 'thumb thumb-empty', 'data-theme': theme, 'aria-hidden': 'true', text: '💌' });
  }

  /** ไม่มีรูปของผู้ใช้: ใช้ภาพดอกไม้ (บนพื้นตามธีม) ถ้ามี ไม่เช่นนั้นเป็นพื้นตามธีม
   *  ช่อจัดเอง = ภาพจัดช่อขนาดเล็ก (โหลดแบบ lazy) / ดอกเดียว = หัวดอกครอป / เค้ก = cake-composer ขนาดเล็ก (S19)
   *  ไม่มีของขวัญหลักแต่มีลูกโป่ง = กลุ่มลูกโป่งขนาดเล็ก (S21 — component เดียวกับหน้าผู้รับ) */
  function fallbackThumb(gift) {
    const flower = gift.hero;
    if (flower && flower.type === 'cake' && getPart('cake', flower.productId)) {
      return el('div', { class: 'thumb thumb-composer', 'data-theme': gift.theme, 'aria-hidden': 'true' }, [renderCake(flower, { lazy: true }).root]);
    }
    if (flower && flower.type === 'bouquet-custom' && flower.stems.some((item) => getPart('stem', item.productId))) {
      return el('div', { class: 'thumb thumb-composer', 'data-theme': gift.theme, 'aria-hidden': 'true' }, [renderCustomBouquet(flower, { lazy: true }).root]);
    }
    if (flower && flower.type === 'stem' && getPart('stem', flower.productId)) {
      return el('div', { class: 'thumb thumb-composer', 'data-theme': gift.theme, 'aria-hidden': 'true' }, [buildStemHead(getPart('stem', flower.productId)).root]);
    }
    const product = getProduct(gift.productId);
    if (!product && !flower && gift.balloonColors && gift.balloonColors.length) {
      const balloons = buildBalloonThumb(gift.balloonColors);
      if (balloons) return el('div', { class: 'thumb thumb-composer thumb-balloons', 'data-theme': gift.theme, 'aria-hidden': 'true' }, [balloons.root]);
    }
    if (!product) return emptyThumb(gift.theme);
    return el('img', {
      class: 'thumb thumb-product', 'data-theme': gift.theme, src: product.thumb, alt: '',
      width: 72, height: 72, loading: 'lazy', decoding: 'async'
    });
  }

  /** asset รูปย่อ (ตั้งแต่ S9) — ของขวัญเดิมที่ไม่มีรูปย่อ หรือรูปย่อหาย ใช้รูปเต็มแทน */
  async function loadThumbAsset(gift) {
    if (gift.thumbAssetId) {
      const thumb = await storage.assets.get(gift.thumbAssetId).catch(() => null);
      if (thumb) return thumb;
    }
    return storage.assets.get(gift.photoAssetId);
  }

  /** รูปย่อ เลือกตามลำดับ: รูปที่ผู้ใช้ใส่ > ภาพช่อดอกไม้ > พื้นตามธีม
   *  รูปของผู้ใช้: วางกรอบไว้ก่อน แล้วใส่รูปเมื่อโหลด asset เสร็จ (ไม่บล็อกการแสดงรายการ)
   *  width/height = ขนาดกรอบ (CSS กำหนดขนาดจริง) กัน layout กระโดดตอนรูปมา
   */
  function thumbFor(gift, gen) {
    if (!gift.photoAssetId) return fallbackThumb(gift);
    const img = el('img', { class: 'thumb', alt: '', width: 72, height: 72, decoding: 'async' });
    loadThumbAsset(gift).then((asset) => {
      if (stale(gen)) return;
      if (!asset) { img.replaceWith(fallbackThumb(gift)); return; }
      const url = URL.createObjectURL(asset.blob);
      thumbUrls.push(url);
      img.src = url;
    }).catch(() => {
      if (!stale(gen)) img.replaceWith(fallbackThumb(gift));
    });
    return img;
  }

  /** ของขวัญหลักในบรรทัด meta: ชื่อช่อสำเร็จ / "ช่อจัดเอง" / ชื่อดอกเดียว / ชื่อเค้ก (S19) ('' = ไม่มีหรือไม่รู้จัก) */
  function flowerMeta(gift) {
    const flower = gift.hero;
    if (flower && flower.type === 'cake') return getPart('cake', flower.productId) ? cakeName(flower.productId) : '';
    if (flower && flower.type === 'bouquet-custom') return t('home.metaCustom');
    if (flower && flower.type === 'stem') return getPart('stem', flower.productId) ? stemName(flower.productId) : '';
    const product = getProduct(gift.productId);
    return product ? productName(product.id) : '';
  }

  /** @param {import('../../core/gift.js').GiftSummary} gift */
  function giftCard(gift, gen) {
    const date = formatDate(gift.createdAt);
    const openAt = gift.openAt ? Date.parse(gift.openAt) : NaN;
    const waiting = openAt > Date.now();
    const metaParts = (withSchedule) => [
      t('home.metaFrom', { from: gift.senderName }),
      date,
      t('home.metaTheme', { theme: themeName(gift.theme) }),
      flowerMeta(gift),
      gift.balloonCount ? t('home.metaBalloons', { n: gift.balloonCount }) : '', // S20
      gift.envelopeId ? t('home.metaEnvelope', { name: envelopeName(gift.envelopeId) }) : '',
      withSchedule ? t('home.metaOpenAt', { date: formatDate(gift.openAt) }) : ''
    ].filter(Boolean).join(t('home.metaSeparator'));
    const metaLine = el('p', { class: 'muted small', text: metaParts(waiting) });
    const badge = waiting ? el('span', { class: 'gift-scheduled', text: t('home.scheduled') }) : null;
    // D3: สำเนาในเครื่องที่นำขึ้นบัญชีแล้ว (เห็นตอนยังไม่เข้าสู่ระบบ)
    const imported = account && !account.profile && account.importedIds.has(gift.id)
      ? el('span', { class: 'gift-imported', text: t('import.badge') }) : null;
    // D4: สถานะลิงก์ + คำตอบ (เฉพาะของในบัญชี)
    const status = badges.get(gift.id);
    const shared = status && (status.opened || status.sent)
      ? el('span', { class: status.opened ? 'gift-opened' : 'gift-shared', text: t(status.opened ? 'home.shareOpened' : 'home.shareSent') }) : null;
    let repliesButton = null;
    if (status && status.replies.length) {
      repliesButton = el('button', {
        type: 'button', class: 'gift-replies',
        'aria-label': t('home.repliesLabel', { n: status.replies.length, to: gift.recipientName }),
        text: t('home.replies', { n: status.replies.length })
      });
      scope.on(repliesButton, 'click', () => openReplies({ scope, recipientName: gift.recipientName, replies: status.replies, opener: repliesButton }));
    }
    let shareButton = null;
    if (sharing) {
      shareButton = el('button', {
        type: 'button', class: 'btn btn-primary btn-sm gift-share',
        'aria-label': t('home.shareLabel', { to: gift.recipientName }), text: t('share.open')
      });
      scope.on(shareButton, 'click', () => openShare({ scope, sharing, giftId: gift.id, opener: shareButton, toast, confirm }));
    }
    // ถึงเวลาระหว่างเปิดหน้าอยู่: ป้ายและ "เปิดได้ …" หายเอง (setTimeout รอได้ไม่เกิน ~24.8 วัน — ไกลกว่านั้นจะอัปเดตเมื่อโหลดหน้าใหม่)
    if (waiting && openAt - Date.now() < 2 ** 31 - 1) {
      scope.timeout(() => {
        if (stale(gen)) return;
        badge.remove();
        metaLine.textContent = metaParts(false);
      }, openAt - Date.now());
    }
    const del = el('button', {
      type: 'button',
      class: 'btn btn-ghost btn-sm',
      'aria-label': t('home.deleteLabel', { to: gift.recipientName }),
      text: t('home.delete')
    });
    scope.on(del, 'click', () => removeAndRefresh(gift.id, t('home.confirmDelete', { to: gift.recipientName }), gen));

    // หลายรูป (S17): รูปย่อ = รูปแรก + ป้าย "{n} รูป" (screen reader อ่านป้ายนี้ด้วย — รูปย่อเองเป็น alt ว่าง)
    const thumb = gift.photoCount > 1
      ? el('div', { class: 'thumb-wrap' }, [thumbFor(gift, gen), el('span', { class: 'thumb-badge', text: t('home.photoCount', { n: gift.photoCount }) })])
      : thumbFor(gift, gen);
    return el('li', { class: 'gift-card' }, [
      thumb,
      el('div', { class: 'gift-meta' }, [
        el('p', { class: 'gift-to' }, [t('home.cardTo'), el('strong', { text: gift.recipientName }), badge, imported, shared, repliesButton]),
        metaLine,
        el('p', { class: 'gift-snippet', text: gift.messageText })
      ]),
      el('div', { class: 'gift-actions' }, [
        shareButton,
        el('a', { href: Href.view(gift.id), class: 'btn btn-secondary btn-sm', text: t('home.view') }),
        // S16 — ของขวัญที่เปิดไม่ได้อยู่ในรายการแยก (buildUnreadable) จึงไม่มีปุ่มนี้
        el('a', { href: Href.edit(gift.id), class: 'btn btn-secondary btn-sm', 'aria-label': t('home.editLabel', { to: gift.recipientName }), text: t('home.edit') }),
        del
      ])
    ]);
  }

  /** D4: กดส่งลิงก์ก่อนเข้าสู่ระบบ → main.js นำชิ้นนั้นขึ้นบัญชีแล้ว → โหลดรายการใหม่ (มีชิ้นนั้นแล้ว) แล้วเปิดแผ่นส่งลิงก์ */
  async function continuePendingShare() {
    const pending = sharing && sharing.signedIn() ? sharing.takePending() : null;
    if (!pending) return;
    const own = scope;
    let cloudId = null;
    try {
      cloudId = await pending;
    } catch (err) {
      if (!own.disposed) toast.show(errorText(err));
      return;
    }
    if (own.disposed || !cloudId) return;
    await refresh();
    if (own.disposed) return;
    openShare({ scope: own, sharing, giftId: cloudId, opener: null, toast, confirm });
  }

  return {
    mount(target) {
      scope = createScope();
      container = target;
      scope.onDispose(revokeThumbs);
      refresh();
      continuePendingShare();
    },
    unmount() {
      if (scope) scope.dispose();
    }
  };
}
