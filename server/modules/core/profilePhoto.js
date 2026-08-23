'use strict';

const { ValidationError } = require('./AppError');

const PROFILE_PHOTO = {
  MAX_BYTES: 2 * 1024 * 1024,
  ACCEPTED_MIMES: ['image/jpeg', 'image/png', 'image/webp'],
  FORMATS_LABEL: 'JPEG, PNG, or WebP',
};

function assertProfilePhoto(buffer, mime) {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ValidationError('Profile photo is required');
  }
  const m = String(mime || '').toLowerCase();
  if (!PROFILE_PHOTO.ACCEPTED_MIMES.includes(m)) {
    throw new ValidationError(`Profile photo must be ${PROFILE_PHOTO.FORMATS_LABEL} format`);
  }
  if (buffer.length > PROFILE_PHOTO.MAX_BYTES) {
    throw new ValidationError('Profile photo must be 2 MB or smaller');
  }
}

module.exports = {
  PROFILE_PHOTO,
  assertProfilePhoto,
};
