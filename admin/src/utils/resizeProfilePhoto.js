import { PROFILE_PHOTO } from './profilePhotoValidation';

/**
 * Resize/compress a profile photo in the browser before upload (max 1024px, JPEG).
 * @param {File} file
 * @returns {Promise<File>}
 */
export function resizeProfilePhotoForUpload(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const { MAX_WIDTH, MAX_HEIGHT } = PROFILE_PHOTO;
      let { width, height } = img;
      const scale = Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height);
      width = Math.max(1, Math.round(width * scale));
      height = Math.max(1, Math.round(height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Could not compress photo'));
            return;
          }
          const base = file.name.replace(/\.[^.]+$/, '') || 'avatar';
          resolve(new File([blob], `${base}.jpg`, { type: 'image/jpeg', lastModified: Date.now() }));
        },
        'image/jpeg',
        0.82
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read image'));
    };
    img.src = url;
  });
}
