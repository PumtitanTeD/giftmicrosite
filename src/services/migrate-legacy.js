/* migrate-legacy.js — ย้ายข้อมูล v1 (localStorage) เข้า storage ปัจจุบัน ตอนเริ่มแอป
 *
 * - ทำเมื่อมี key เดิม และยังไม่มี flag เท่านั้น
 * - รายการเสียถูกข้ามและนับ แอปไม่พัง
 * - idempotent: id สร้างแบบตายตัวจาก id เดิม และข้ามของขวัญที่มีอยู่แล้ว
 * - ตั้ง flag ต่อเมื่อตรวจแล้วว่าทุกรายการที่แปลงได้ อยู่ใน storage ครบ
 * - ไม่ลบ key เดิม
 */
import { migrateLegacyList } from '../core/migrate.js';
import { BlockType } from '../core/gift.js';

/**
 * @param {Object} deps
 * @param {import('./storage/index.js').StorageService} deps.storage
 * @param {ReturnType<import('./storage/legacy-localstorage.js').createLegacyStore>} deps.legacy
 * @param {(blob: Blob) => Promise<{ width: number, height: number }>} deps.measureImage
 * @param {{ warn: (...args: unknown[]) => void }} [deps.logger]
 * @returns {Promise<{ status: 'already' | 'none' | 'unavailable' | 'corrupt' | 'done' | 'incomplete',
 *   migrated: number, existing: number, skipped: number, photosDropped: number }>}
 */
export async function runLegacyMigration({ storage, legacy, measureImage, logger = console }) {
  const report = { status: 'done', migrated: 0, existing: 0, skipped: 0, photosDropped: 0 };

  if (legacy.isMigrated()) return { ...report, status: 'already' };

  const source = legacy.read();
  if (source.status === 'none' || source.status === 'unavailable') return { ...report, status: source.status };
  if (source.status === 'corrupt') {
    logger.warn('[migrate] ข้อมูล v1 เดิมอ่านไม่ได้ (JSON เสีย) — ข้ามการย้ายข้อมูล');
    legacy.markMigrated({ migrated: 0, skipped: 0, corrupt: true });
    return { ...report, status: 'corrupt' };
  }

  const { converted, skipped } = migrateLegacyList(source.items);
  report.skipped = skipped;

  for (const { gift, assets } of converted) {
    try {
      if (await storage.gifts.get(gift.id)) {
        report.existing++;
        continue;
      }
      // วัดขนาดรูปจริง — รูปที่เปิดไม่ได้ถูกตัดออก ของขวัญที่เหลือยังย้ายได้
      const usable = [];
      for (const asset of assets) {
        try {
          const size = await measureImage(asset.blob);
          usable.push({ ...asset, width: size.width, height: size.height });
        } catch {
          report.photosDropped++;
        }
      }
      const usableIds = new Set(usable.map((a) => a.id));
      const cleaned = {
        ...gift,
        blocks: gift.blocks.filter((b) => b.type !== BlockType.Photo || usableIds.has(b.assetId))
      };
      await storage.gifts.save(cleaned, usable);
      report.migrated++;
    } catch (err) {
      logger.warn('[migrate] ย้ายของขวัญไม่สำเร็จ จะลองใหม่ครั้งหน้า', gift.id, err && err.code);
      return { ...report, status: 'incomplete' };
    }
  }

  // ตรวจจำนวน: ทุกรายการที่แปลงได้ต้องอยู่ใน storage ก่อนตั้ง flag
  let verified = 0;
  try {
    for (const { gift } of converted) {
      if (await storage.gifts.get(gift.id)) verified++;
    }
  } catch {
    return { ...report, status: 'incomplete' };
  }
  if (verified !== converted.length) {
    logger.warn('[migrate] จำนวนหลังย้ายไม่ครบ จะลองใหม่ครั้งหน้า', { expected: converted.length, verified });
    return { ...report, status: 'incomplete' };
  }

  if (report.skipped > 0 || report.photosDropped > 0) {
    logger.warn('[migrate] ย้ายข้อมูล v1 แล้ว แต่มีรายการที่ข้าม', {
      migrated: report.migrated, skipped: report.skipped, photosDropped: report.photosDropped
    });
  }
  legacy.markMigrated({
    migrated: report.migrated, existing: report.existing, skipped: report.skipped, photosDropped: report.photosDropped
  });
  return report;
}
