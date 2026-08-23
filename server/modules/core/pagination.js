'use strict';

/**
 * Parse ?page=&limit= from query. When omitted, paginate=false (caller returns full list).
 */
function parsePagination(query = {}, options = {}) {
  const maxLimit = options.maxLimit ?? 200;
  const defaultLimit = options.defaultLimit ?? 50;
  const paginate = query.page !== undefined || query.limit !== undefined;

  if (!paginate) {
    return { paginate: false, page: 1, limit: 0, offset: 0 };
  }

  const page = Math.max(1, parseInt(String(query.page), 10) || 1);
  const limit = Math.min(
    maxLimit,
    Math.max(1, parseInt(String(query.limit), 10) || defaultLimit)
  );
  const offset = (page - 1) * limit;

  return { paginate: true, page, limit, offset };
}

function paginationMeta(total, page, limit) {
  const pages = limit > 0 ? Math.max(1, Math.ceil(total / limit)) : 1;
  return { total, page, limit, pages };
}

module.exports = { parsePagination, paginationMeta };
