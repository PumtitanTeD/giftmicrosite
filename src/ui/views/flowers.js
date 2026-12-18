/* views/flowers.js — หน้าภาษาดอกไม้ #/flowers (S15) — เนื้อหาจาก flower-guide.js (ใช้ร่วมกับ dialog ในหน้าสร้าง) */
import { t } from '../../i18n/th.js';
import { buildFlowerGuide } from '../components/flower-guide.js';
import { createScope, el } from '../dom.js';
import { Href } from '../router.js';

/** @returns {import('../router.js').View} */
export function createFlowersView() {
  let scope = null;
  return {
    mount(container) {
      scope = createScope();
      const guide = buildFlowerGuide({ scope, idPrefix: 'flowers', heading: 'h2' });
      container.appendChild(el('section', { class: 'flowers-page' }, [
        el('div', { class: 'page-head' }, [
          el('div', null, [
            el('a', { href: Href.home, class: 'back', text: t('common.back') }),
            el('h1', { text: t('flowers.title') })
          ])
        ]),
        guide.root
      ]));
    },
    unmount() {
      if (scope) scope.dispose();
      scope = null;
    }
  };
}
