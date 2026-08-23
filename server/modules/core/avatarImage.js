'use strict';

const { createCanvas, loadImage } = require('canvas');
const { ValidationError } = require('./AppError');
const { PROFILE_PHOTO } = require('./profilePhoto');

const MAX_DIM = 1024;
const JPEG_QUALITY = 0.82;
/** Keep BLOB small so UPDATE queries stay under typical max_allowed_packet (1–4 MB). */
const TARGET_MAX_BYTES = 512 * 1024;

/**
 * Resize and compress an uploaded profile photo before storing in MySQL.
 * @param {{ buffer: Buffer, mimetype?: string } | null | undefined} file - multer file
 * @returns {Promise<{ buffer: Buffer, mime: string } | null>}
 */
async function normalizeAvatarFromMulterFile(file) {
  if (!file?.buffer?.length) return null;

  try {
    const img = await loadImage(file.buffer);
    let w = img.width;
    let h = img.height;
    if (w < 1 || h < 1) {
      throw new ValidationError('Invalid profile photo dimensions');
    }

    const scale = Math.min(1, MAX_DIM / Math.max(w, h));
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));

    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);

    let quality = JPEG_QUALITY;
    let buffer = canvas.toBuffer('image/jpeg', { quality });
    while (buffer.length > TARGET_MAX_BYTES && quality > 0.45) {
      quality -= 0.08;
      buffer = canvas.toBuffer('image/jpeg', { quality });
    }

    if (buffer.length > PROFILE_PHOTO.MAX_BYTES) {
      throw new ValidationError(
        'Profile photo is too large. Use a smaller image (max 2 MB, recommended under 1 MB).'
      );
    }

    return { buffer, mime: 'image/jpeg' };
  } catch (err) {
    if (err instanceof ValidationError) throw err;
    throw new ValidationError(
      'Could not process profile photo. Use a valid JPEG, PNG, or WebP image.'
    );
  }
}

module.exports = { normalizeAvatarFromMulterFile };
