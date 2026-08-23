'use strict';

const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { ValidationError } = require('./AppError');

const MAX_LEAVE_PHOTOS = 6;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_PHOTO_MIMES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_PHOTO_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];

function parseAttachmentPaths(stored) {
  if (!stored) return [];
  const raw = String(stored).trim();
  if (!raw) return [];
  if (raw.startsWith('[')) {
    try {
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter(Boolean) : [];
    } catch {
      return [];
    }
  }
  return [raw];
}

function serializeAttachmentPaths(paths) {
  if (!paths || !paths.length) return null;
  if (paths.length === 1) return paths[0];
  return JSON.stringify(paths);
}

function validateLeavePhotoFiles(files) {
  const list = Array.isArray(files) ? files.filter(Boolean) : [];
  if (!list.length) return [];
  if (list.length > MAX_LEAVE_PHOTOS) {
    throw new ValidationError(`You can attach up to ${MAX_LEAVE_PHOTOS} photos`);
  }
  for (const file of list) {
    if (file.size > MAX_FILE_SIZE) {
      throw new ValidationError('Each photo must be 5 MB or smaller');
    }
    const mime = String(file.mimetype || '').toLowerCase();
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_PHOTO_MIMES.includes(mime) && !ALLOWED_PHOTO_EXT.includes(ext)) {
      throw new ValidationError('Only photo files are allowed (JPG, PNG, WebP, GIF)');
    }
  }
  return list;
}

function saveLeavePhotos(files, uploadsDir) {
  const saved = validateLeavePhotoFiles(files);
  const paths = [];
  for (const file of saved) {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    const safeExt = ALLOWED_PHOTO_EXT.includes(ext) ? ext : '.jpg';
    const filename = `${uuidv4()}${safeExt}`;
    const abs = path.join(uploadsDir, filename);
    fs.writeFileSync(abs, file.buffer);
    paths.push(`leave_docs/${filename}`);
  }
  return paths;
}

module.exports = {
  MAX_LEAVE_PHOTOS,
  ALLOWED_PHOTO_MIMES,
  parseAttachmentPaths,
  serializeAttachmentPaths,
  validateLeavePhotoFiles,
  saveLeavePhotos,
};
