'use strict';

const {
  employeeAvatarUrl,
  rowHasAvatar,
  avatarToDataUrl,
  sendAvatarImage,
} = require('../modules/core/avatarHelpers');

module.exports = function registerMediaRoutes(app, d) {
  const { pool, authMiddleware, roleGuard, MGMT, ALL_STAFF } = d;

  /** Authenticated avatar image (use in <img src="/api/employees/:id/avatar">). */
  app.get('/api/employees/:id/avatar', authMiddleware, async (req, res) => {
    try {
      const empId = Number(req.params.id);
      const wantsJson = req.query.format === 'json' || req.query.json === '1';

      const [rows] = await pool.execute(
        'SELECT emp_id, username, avatar, avatar_mime, LENGTH(avatar) AS avatar_version FROM employees WHERE emp_id = ? LIMIT 1',
        [empId]
      );
      if (!rows[0] || !rowHasAvatar(rows[0])) {
        return res.status(404).json({ success: false, message: 'Avatar not found' });
      }

      const row = rows[0];
      const isSelf = Number(req.user.id) === empId;
      const isMgmt = MGMT.includes(req.user.role);
      if (!isSelf && !isMgmt) {
        return res.status(403).json({ success: false, message: 'Forbidden' });
      }

      if (wantsJson) {
        return res.json({
          success: true,
          data: {
            avatar: avatarToDataUrl(row.avatar, row.avatar_mime),
            avatarUrl: employeeAvatarUrl(empId, row.avatar_version),
          },
        });
      }

      return sendAvatarImage(res, row.avatar, row.avatar_mime);
    } catch (err) {
      d.logger?.error('avatar', 'GET /api/employees/:id/avatar', { err: err.message });
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  });

  /** Own avatar by username (face enrollment fallback — self only). */
  app.get('/api/employee/avatar/:username', authMiddleware, async (req, res) => {
    try {
      const username = String(req.params.username || '').trim();
      const wantsJson = req.query.format !== 'raw';

      const [rows] = await pool.execute(
        'SELECT emp_id, username, avatar, avatar_mime, LENGTH(avatar) AS avatar_version FROM employees WHERE username = ? AND is_active = 1 LIMIT 1',
        [username]
      );
      if (!rows[0] || !rowHasAvatar(rows[0])) {
        return wantsJson
          ? res.json({ success: true, data: { avatar: null, avatarUrl: null } })
          : res.status(404).json({ success: false, message: 'Avatar not found' });
      }

      if (rows[0].username !== req.user.username && Number(rows[0].emp_id) !== Number(req.user.id)) {
        return res.status(403).json({ success: false, message: 'Forbidden' });
      }

      if (wantsJson) {
        return res.json({
          success: true,
          data: {
            avatar: avatarToDataUrl(rows[0].avatar, rows[0].avatar_mime),
            avatarUrl: employeeAvatarUrl(rows[0].emp_id, rows[0].avatar_version),
          },
        });
      }

      return sendAvatarImage(res, rows[0].avatar, rows[0].avatar_mime);
    } catch (err) {
      d.logger?.error('avatar', 'GET /api/employee/avatar/:username', { err: err.message });
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  });
};
