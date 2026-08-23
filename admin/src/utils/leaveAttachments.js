/** Client helpers for leave photo attachments — keep in sync with server leaveAttachments.js */

export const MAX_LEAVE_PHOTOS = 6;
export const ALLOWED_PHOTO_ACCEPT = 'image/jpeg,image/jpg,image/png,image/webp,image/gif';
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function parseAttachmentPaths(stored) {
  if (!stored) return [];
  if (Array.isArray(stored)) return stored.filter(Boolean);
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

export function validateLeavePhotos(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return { valid: true, files: [], error: null };
  if (files.length > MAX_LEAVE_PHOTOS) {
    return { valid: false, files: [], error: `You can attach up to ${MAX_LEAVE_PHOTOS} photos.` };
  }
  const allowed = ALLOWED_PHOTO_ACCEPT.split(',');
  for (const file of files) {
    if (file.size > MAX_PHOTO_BYTES) {
      return { valid: false, files: [], error: 'Each photo must be 5 MB or smaller.' };
    }
    const ok = allowed.some((t) => file.type === t) || /^image\//i.test(file.type);
    if (!ok) {
      return { valid: false, files: [], error: 'Only photo files are allowed (JPG, PNG, WebP, GIF).' };
    }
  }
  return { valid: true, files, error: null };
}

export function appendLeavePhotosToFormData(formData, files) {
  const list = Array.from(files || []);
  list.forEach((file) => formData.append('attachments', file));
}
