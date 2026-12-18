/* core/audio.js — เลือกเพลงตามของขวัญ (S23) — pure logic
 * มีเค้ก → birthday / ธีม xmas → xmas / warm, valentine → warm / elegant, newyear → elegant / playful → playful
 * คืน id ที่มีไฟล์จริงใน MUSIC_TRACKS เท่านั้น (ไม่มี = null → ไม่มีเพลง)
 */
import { MUSIC_TRACKS } from '../content/audio.js';
import { heroOf } from './gift.js';

const BY_THEME = Object.freeze({ xmas: 'xmas', warm: 'warm', valentine: 'warm', elegant: 'elegant', newyear: 'elegant', playful: 'playful' });

/**
 * @param {{ theme: string, blocks: unknown[] }} gift
 * @param {Readonly<Record<string, { src: string }>>} [tracks]
 * @returns {string | null}
 */
export function musicTrackFor(gift, tracks = MUSIC_TRACKS) {
  const hero = heroOf(/** @type {any} */ (gift));
  const id = hero && hero.type === 'cake' ? 'birthday' : (BY_THEME[gift.theme] || null);
  return id && Object.prototype.hasOwnProperty.call(tracks, id) ? id : null;
}
