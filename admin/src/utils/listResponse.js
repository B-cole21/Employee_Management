/**
 * Normalize API list payloads — plain array or paginated { items, total, page, limit, pages }.
 */
export function normalizeListResponse(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  return [];
}

export function isPaginatedResponse(data) {
  return !!(data && Array.isArray(data.items) && typeof data.total === 'number');
}
