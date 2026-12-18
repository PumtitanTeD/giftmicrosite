/* themes.js — อ่าน theme registry ใน config (pure logic) */
import { DEFAULT_THEME, THEMES, THEME_ALIASES } from '../config.js';

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/** id ของธีมทั้งหมด ตามลำดับที่แสดงในตัวเลือก */
export const THEME_IDS = Object.freeze(THEMES.map((theme) => theme.id));

/**
 * ชื่อธีมใดๆ → id ที่ระบบรู้จัก: alias ก่อน แล้ว id ตรงตัว ถ้าไม่รู้จักใช้ DEFAULT_THEME
 * @param {unknown} theme
 * @returns {string}
 */
export function normalizeTheme(theme) {
  if (typeof theme !== 'string') return DEFAULT_THEME;
  const id = hasOwn(THEME_ALIASES, theme) ? THEME_ALIASES[theme] : theme;
  return THEME_IDS.includes(id) ? id : DEFAULT_THEME;
}

/**
 * @param {unknown} theme
 * @returns {{ id: string, effects: readonly string[], ambient: readonly string[] }} ธีมที่ normalize แล้ว
 */
export function getTheme(theme) {
  const id = normalizeTheme(theme);
  return THEMES.find((entry) => entry.id === id);
}
