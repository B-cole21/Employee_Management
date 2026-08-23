/** Profile photo rules for HR employee registration (mirrors server). */

export const PROFILE_PHOTO = {
  MAX_BYTES: 2 * 1024 * 1024,
  MIN_WIDTH: 200,
  MIN_HEIGHT: 200,
  MAX_WIDTH: 1024,
  MAX_HEIGHT: 1024,
  ACCEPTED_TYPES: ['image/jpeg', 'image/png', 'image/webp'],
  ACCEPT_ATTR: 'image/jpeg,image/png,image/webp',
  FORMATS_LABEL: 'JPEG, PNG, or WebP',
};

export function validateProfilePhotoFile(file) {
  if (!file) {
    return 'Profile photo is required';
  }
  if (!PROFILE_PHOTO.ACCEPTED_TYPES.includes(file.type)) {
    return `Photo must be ${PROFILE_PHOTO.FORMATS_LABEL} format`;
  }
  if (file.size > PROFILE_PHOTO.MAX_BYTES) {
    return `Photo must be 2 MB or smaller (current: ${(file.size / (1024 * 1024)).toFixed(1)} MB)`;
  }
  return null;
}

/** Validates image pixel dimensions after the file is selected. */
export function validateProfilePhotoDimensions(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const { width, height } = img;
      const { MIN_WIDTH, MIN_HEIGHT, MAX_WIDTH, MAX_HEIGHT } = PROFILE_PHOTO;
      if (width < MIN_WIDTH || height < MIN_HEIGHT) {
        resolve(`Photo must be at least ${MIN_WIDTH}×${MIN_HEIGHT} pixels (yours: ${width}×${height})`);
        return;
      }
      if (width > MAX_WIDTH || height > MAX_HEIGHT) {
        resolve(`Photo must be at most ${MAX_WIDTH}×${MAX_HEIGHT} pixels (yours: ${width}×${height})`);
        return;
      }
      resolve(null);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve('Could not read image. Use a valid JPEG, PNG, or WebP file.');
    };
    img.src = url;
  });
}

export async function validateProfilePhotoComplete(file) {
  const basic = validateProfilePhotoFile(file);
  if (basic) return basic;
  return validateProfilePhotoDimensions(file);
}
