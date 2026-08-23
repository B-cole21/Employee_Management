'use strict';

const { employeeDisplayName } = require('../modules/core/employeeName');
const { setAuthCookie, clearAuthCookie } = require('../modules/middleware/authCookies');

function finalizeLoginResponse(res, loginPayload) {
  const { token, ...rest } = loginPayload;
  if (token) setAuthCookie(res, token);
  return rest;
}

function registerAuthRoutes(app, d) {
  const {
    pool,
    authMiddleware,
    EMPLOYEE_LIST_SQL,
    formatEmployeeApiRow,
  } = d;

  app.get('/api/auth/me', authMiddleware, async (req, res) => {
    try {
      const [rows] = await pool.execute(
        `${EMPLOYEE_LIST_SQL} WHERE emp_id = ? AND is_active = 1 LIMIT 1`,
        [req.user.id]
      );
      if (!rows[0]) {
        clearAuthCookie(res);
        return res.status(401).json({ success: false, message: 'Session invalid' });
      }
      const user = {
        id: rows[0].emp_id,
        role: rows[0].role,
        actor: rows[0].role,
        username: rows[0].username,
        name: employeeDisplayName(rows[0]),
        email: rows[0].email || null,
        salary_policy: rows[0].salary_policy,
      };
      return res.json({
        success: true,
        data: {
          user,
          profile: formatEmployeeApiRow(rows[0], { includeBanking: true }),
        },
      });
    } catch (err) {
      console.error('[GET /api/auth/me]', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  });

  app.post('/api/logout', (_req, res) => {
    clearAuthCookie(res);
    return res.json({ success: true });
  });
}

module.exports = registerAuthRoutes;
module.exports.finalizeLoginResponse = finalizeLoginResponse;
