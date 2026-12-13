const fs = require('fs');
const path = require('path');

const documentsRepo = require('../repositories/documents.repository');
const housesRepo = require('../repositories/houses.repository');
const documentsService = require('../services/documents.service');
const { parsePagination, paginationMeta } = require('../utils/pagination');
const { parseSlug, parseId } = require('../utils/params');
const { ApiError } = require('../utils/api-error');

const APP_ROOT = path.join(__dirname, '..', '..');
const UPLOADS_ROOT = path.join(APP_ROOT, 'uploads');

async function list(req, res) {
  const pagination = parsePagination(req.query, { defaultLimit: 20 });
  const categorySlug = req.query.category ? parseSlug(req.query.category, 'Категория') : null;

  let houseId = null;
  if (req.query.house) {
    const houseSlug = parseSlug(req.query.house, 'Slug дома');
    const house = await housesRepo.findActiveBySlug(houseSlug);
    if (!house) throw ApiError.notFound('Дом не найден');
    houseId = house.id;
  }

  if (categorySlug) {
    const category = await documentsRepo.findCategoryBySlug(categorySlug);
    if (!category) throw ApiError.notFound('Категория не найдена');
  }

  const filter = { ...pagination, categorySlug, houseId };
  const [rows, total] = await Promise.all([
    documentsRepo.findPage(filter),
    documentsRepo.countPage(filter),
  ]);

  res.json({
    data: rows.map((row) => documentsService.toPublic(row)),
    meta: { ...paginationMeta(pagination, total), category: categorySlug, house: req.query.house || null },
  });
}

async function categories(req, res) {
  const rows = await documentsRepo.listCategories();
  res.json({
    data: rows.map((row) => ({ ...row, documents_count: Number(row.documents_count) })),
  });
}

// Отдача файла: путь берём из БД, но всё равно проверяем, что он указывает
// внутрь каталога uploads, — на случай, если в базе окажется чужой путь.
async function download(req, res) {
  const id = parseId(req.params.id, 'Идентификатор документа');
  const document = await documentsRepo.findById(id);
  if (!document) throw ApiError.notFound('Документ не найден');
  if (!document.file_path) throw ApiError.notFound('Файл этого документа недоступен');

  const absolute = path.resolve(APP_ROOT, document.file_path);
  if (!absolute.startsWith(UPLOADS_ROOT + path.sep)) {
    throw ApiError.notFound('Файл недоступен');
  }

  try {
    await fs.promises.access(absolute, fs.constants.R_OK);
  } catch {
    throw ApiError.notFound('Файл недоступен');
  }

  res.download(absolute, document.file_name || path.basename(absolute));
}

module.exports = { list, categories, download };
