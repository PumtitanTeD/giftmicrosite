/* theme-picker.js — ตัวเลือกธีมในหน้าสร้าง
 * ใช้กลุ่มตัวเลือกแบบการ์ดร่วมกับตัวเลือกช่อดอกไม้ (choice-cards.js)
 * ตัวอย่างในการ์ด = พื้น --gift-bg + กล่องของขวัญแบบนิ่ง ในสีของธีมนั้น (data-theme)
 */
import { DEFAULT_THEME } from '../../config.js';
import { THEME_IDS, normalizeTheme } from '../../core/themes.js';
import { t } from '../../i18n/th.js';
import { el } from '../dom.js';
import { themeDescription, themeName } from '../format.js';
import { buildChoiceGroup } from './choice-cards.js';
import { buildGiftBoxArt } from './gift-box.js';

/**
 * @param {{ selected?: string, name?: string }} [options]
 * @returns {{ root: HTMLFieldSetElement, getValue(): string }} getValue คืน id ของธีม
 */
export function buildThemePicker({ selected = DEFAULT_THEME, name = 'theme' } = {}) {
  return buildChoiceGroup({
    name,
    legend: t('create.theme'),
    className: 'theme-picker',
    selected: normalizeTheme(selected),
    options: THEME_IDS.map((id) => ({
      value: id,
      title: themeName(id),
      description: themeDescription(id),
      media: el('span', { class: 'choice-media theme-preview', 'data-theme': id, 'aria-hidden': 'true' }, [
        buildGiftBoxArt({ mini: true }).root
      ])
    }))
  });
}
