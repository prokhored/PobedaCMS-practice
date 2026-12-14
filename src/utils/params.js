const { ApiError } = require('../utils/api-error');

// Slug приходит из URL: разрешаем только латиницу в нижнем регистре, цифры и дефис,
// чтобы не гонять в БД произвольные строки.
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function parseSlug(value, label = 'Идентификатор') {
  const slug = String(value ?? '').trim().toLowerCase();
  if (!slug || slug.length > 120 || !SLUG_PATTERN.test(slug)) {
    throw ApiError.badRequest(`${label} указан неверно`);
  }
  return slug;
}

function parseId(value, label = 'Идентификатор') {
  const text = String(value ?? '').trim();
  // Только цифры: parseInt принял бы «1.5x» за 1, а такой id в URL — ошибка клиента.
  if (!/^\d+$/.test(text)) throw ApiError.badRequest(`${label} указан неверно`);

  const id = Number.parseInt(text, 10);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw ApiError.badRequest(`${label} указан неверно`);
  }
  return id;
}

module.exports = { parseSlug, parseId, SLUG_PATTERN };
