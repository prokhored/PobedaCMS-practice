const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

// page и limit приходят строками из query — приводим к целым и зажимаем в разумные рамки,
// чтобы клиент не мог запросить 10 000 строк одним запросом.
function parsePagination(query = {}, { defaultLimit = DEFAULT_LIMIT, maxLimit = MAX_LIMIT } = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

function paginationMeta({ page, limit }, total) {
  return { page, limit, total, pages: Math.ceil(total / limit) };
}

module.exports = { parsePagination, paginationMeta };
