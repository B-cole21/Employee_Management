'use strict';

/** Build relative API path for employee avatar image (browser sends session cookie).
 *  @param {number} empId
 *  @param {number|string} [version] - cache-busting version (e.g. avatar byte length)
 */
function employeeAvatarUrl(empId, version) {
  const id = Number(empId);
  if (!Number.isFinite(id) || id <= 0) return null;
  const v = Number(version) || 0;
  return `/api/employees/${id}/avatar?v=${v}`;
}

function rowHasAvatar(e) {
  if (!e) return false;
  if (e.has_avatar === 1 || e.has_avatar === true) return true;
  return !!(e.avatar && (Buffer.isBuffer(e.avatar) ? e.avatar.length : e.avatar.byteLength || 1));
}

function avatarToDataUrl(avatar, mime) {
  if (!avatar) return null;
  const buf = Buffer.isBuffer(avatar) ? avatar : Buffer.from(avatar);
  if (!buf.length) return null;
  return `data:${mime || 'image/jpeg'};base64,${buf.toString('base64')}`;
}

/** Send avatar BLOB as HTTP image response. */
function sendAvatarImage(res, avatar, mime) {
  const buf = Buffer.isBuffer(avatar) ? avatar : Buffer.from(avatar);
  res.setHeader('Content-Type', mime || 'image/jpeg');
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.setHeader('Content-Length', buf.length);
  return res.send(buf);
}

module.exports = {
  employeeAvatarUrl,
  rowHasAvatar,
  avatarToDataUrl,
  sendAvatarImage,
};
