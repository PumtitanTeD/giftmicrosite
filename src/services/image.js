/* image.js — ย่อรูปในเบราว์เซอร์ก่อนเก็บ คืนค่าเป็น Blob
 * เกณฑ์อยู่ใน config.IMAGE: ด้านยาว ≤ maxSide, JPEG, เป้า ≤ targetBytes (ลด quality เป็นขั้น)
 * รูปจากมือถือที่มี EXIF orientation ถูกหมุนให้ตรงตั้งแต่ตอนถอดรหัส
 * ได้รูปย่อ (ด้านยาว ≤ thumbMaxSide) จากรูปที่ถอดรหัสครั้งเดียวกันด้วย — ทำรูปย่อไม่สำเร็จไม่ถือว่าพัง (thumb = null)
 */
import { IMAGE } from '../config.js';
import { AppError, ErrorCode } from '../core/errors.js';

/**
 * ถอดรหัสรูปเป็นสิ่งที่วาดลง canvas ได้ โดยใช้ orientation จาก EXIF
 * @param {Blob} blob
 * @returns {Promise<{ source: CanvasImageSource, width: number, height: number, release: () => void }>}
 */
async function decode(blob) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => { if (typeof bitmap.close === 'function') bitmap.close(); }
      };
    } catch { /* ลองทาง <img> ต่อ */ }
  }

  // ทางสำรอง: <img> (browser ปัจจุบันหมุนตาม EXIF ให้เองอยู่แล้ว)
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new AppError(ErrorCode.ImageDecode));
      el.src = url;
    });
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => {} };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** วาดรูปลง canvas ขนาดใหม่ บนพื้น IMAGE.background */
function draw(decoded, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(decoded.width, decoded.height));
  const width = Math.max(1, Math.round(decoded.width * scale));
  const height = Math.max(1, Math.round(decoded.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new AppError(ErrorCode.ImageEncode);
  ctx.fillStyle = IMAGE.background;
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(decoded.source, 0, 0, width, height);
  return { canvas, width, height };
}

/** รูปย่อ — พลาดได้โดยไม่กระทบรูปหลัก */
async function makeThumb(decoded) {
  try {
    const { canvas, width, height } = draw(decoded, IMAGE.thumbMaxSide);
    const blob = await encode(canvas, IMAGE.outputMime, IMAGE.thumbQuality);
    return { blob, mime: blob.type || IMAGE.outputMime, width, height, bytes: blob.size };
  } catch {
    return null;
  }
}

function encode(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new AppError(ErrorCode.ImageEncode));
    }, mime, quality);
  });
}

/**
 * ขนาดจริงของรูป (หลังหมุนตาม EXIF)
 * @param {Blob} blob
 * @returns {Promise<{ width: number, height: number }>}
 */
export async function measureImage(blob) {
  let decoded;
  try {
    decoded = await decode(blob);
  } catch (cause) {
    throw new AppError(ErrorCode.ImageDecode, { cause });
  }
  const { width, height } = decoded;
  decoded.release();
  if (!width || !height) throw new AppError(ErrorCode.ImageDecode);
  return { width, height };
}

/**
 * @param {File | Blob | null | undefined} file
 * @returns {Promise<{ blob: Blob, mime: string, width: number, height: number, bytes: number, originalBytes: number,
 *   thumb: { blob: Blob, mime: string, width: number, height: number, bytes: number } | null }>}
 * @throws {AppError} image/type | image/size | image/decode | image/encode
 */
export async function compressImage(file) {
  if (!file) throw new AppError(ErrorCode.ImageType);
  if (file.type && !file.type.startsWith('image/')) throw new AppError(ErrorCode.ImageType);
  if (file.size > IMAGE.maxInputBytes) throw new AppError(ErrorCode.ImageSize);

  let decoded;
  try {
    decoded = await decode(file);
  } catch (cause) {
    throw new AppError(ErrorCode.ImageDecode, { cause });
  }

  try {
    if (!decoded.width || !decoded.height) throw new AppError(ErrorCode.ImageDecode);
    const { canvas, width, height } = draw(decoded, IMAGE.maxSide);

    let blob = null;
    for (const quality of IMAGE.qualitySteps) {
      blob = await encode(canvas, IMAGE.outputMime, quality);
      if (blob.size <= IMAGE.targetBytes) break;
    }
    const thumb = await makeThumb(decoded);
    return { blob, mime: blob.type || IMAGE.outputMime, width, height, bytes: blob.size, originalBytes: file.size, thumb };
  } finally {
    decoded.release();
  }
}
