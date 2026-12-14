const documentsRepo = require('../../repositories/documents.repository');
const documentsService = require('../../services/documents.service');
const housesRepo = require('../../repositories/houses.repository');
const housesService = require('../../services/houses.service');
const uploadService = require('../../services/upload.service');
const { parsePagination, paginationMeta } = require('../../utils/pagination');
const { parseId } = require('../../utils/params');
const { ApiError } = require('../../utils/api-error');
const v = require('../../utils/validate');

function adminView(row) {
  return {
    ...documentsService.toPublic(row),
    file_path: row.file_path,
    house_title: row.house_id
      ? housesService.title({
          kind: row.house_kind,
          name: row.house_name,
          city: row.house_city,
          street: row.house_street,
          house_number: row.house_house_number,
        })
      : null,
    sort_order: row.sort_order,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function readPayload(body, current = null) {
  const errors = v.collect();

  const title = v.requiredString(body.title, { label: 'Название документа', min: 3, max: 255 }, errors, 'title');
  const docDate = v.dateOrNull(body.doc_date, { label: 'Дата документа' }, errors, 'doc_date');
  const sortOrder = v.integerOrNull(body.sort_order, { label: 'Порядок сортировки', min: 0, max: 32000 }, errors, 'sort_order') ?? 0;

  const categoryId = v.integerOrNull(body.category_id, { label: 'Раздел', min: 1 }, errors, 'category_id');
  const houseId = v.integerOrNull(body.house_id, { label: 'Дом', min: 1 }, errors, 'house_id');

  // У документа ровно один «владелец»: либо раздел отчётности, либо конкретный дом.
  if (categoryId && houseId) {
    errors.add('house_id', 'Выберите либо раздел, либо дом — не оба сразу');
  } else if (!categoryId && !houseId) {
    errors.add('category_id', 'Укажите раздел или дом');
  }

  errors.throwIfAny();
  return { title, doc_date: docDate, sort_order: sortOrder, category_id: categoryId, house_id: houseId };
}

// Связанные сущности проверяем отдельно: ошибка в них — это 400, а не «упало всё».
async function assertRelations(data) {
  if (data.category_id) {
    const category = await documentsRepo.findCategoryById(data.category_id);
    if (!category) throw ApiError.badRequest('Раздел не найден', { category_id: 'Раздел не найден' });
  }
  if (data.house_id) {
    const house = await housesRepo.findById(data.house_id);
    if (!house) throw ApiError.badRequest('Дом не найден', { house_id: 'Дом не найден' });
  }
}

async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query, { defaultLimit: 50, maxLimit: 200 });
  const q = String(req.query.q ?? '').trim().slice(0, 100) || null;
  const categoryId = req.query.category_id ? parseId(req.query.category_id, 'Раздел') : null;
  const houseId = req.query.house_id ? parseId(req.query.house_id, 'Дом') : null;

  const filters = { q, categoryId, houseId };
  const rows = await documentsRepo.findAdmin({ limit, offset, ...filters });
  const total = await documentsRepo.countAdmin(filters);

  res.json({
    data: rows.map(adminView),
    meta: paginationMeta({ page, limit }, total),
  });
}

async function detail(req, res) {
  const id = parseId(req.params.id, 'Идентификатор документа');
  const row = await documentsRepo.findById(id);
  if (!row) throw ApiError.notFound('Документ не найден');
  res.json({ data: adminView(row) });
}

async function categories(req, res) {
  const rows = await documentsRepo.listCategories();
  res.json({ data: rows });
}

async function create(req, res) {
  const data = readPayload(req.body);
  await assertRelations(data);

  if (req.file) {
    Object.assign(data, uploadService.saveUpload(req.file, 'document', 'documents'));
  } else {
    data.file_path = null;
    data.file_name = null;
    data.mime_type = null;
    data.file_size = null;
  }

  const id = await documentsRepo.create(data);
  const row = await documentsRepo.findById(id);
  res.status(201).json({ data: adminView(row) });
}

async function update(req, res) {
  const id = parseId(req.params.id, 'Идентификатор документа');
  const current = await documentsRepo.findById(id);
  if (!current) throw ApiError.notFound('Документ не найден');

  const data = readPayload(req.body, current);
  await assertRelations(data);

  // Файл не приложили — оставляем прежний. remove_file=1 убирает его совсем.
  data.file_path = current.file_path;
  data.file_name = current.file_name;
  data.mime_type = current.mime_type;
  data.file_size = current.file_size;

  if (req.file) {
    const saved = uploadService.saveUpload(req.file, 'document', 'documents');
    Object.assign(data, saved);
    uploadService.removeUpload(current.file_path);
  } else if (v.boolean(req.body.remove_file)) {
    data.file_path = null;
    data.file_name = null;
    data.mime_type = null;
    data.file_size = null;
    uploadService.removeUpload(current.file_path);
  }

  await documentsRepo.update(id, data);

  const row = await documentsRepo.findById(id);
  res.json({ data: adminView(row) });
}

async function remove(req, res) {
  const id = parseId(req.params.id, 'Идентификатор документа');
  const row = await documentsRepo.findById(id);
  if (!row) throw ApiError.notFound('Документ не найден');

  await documentsRepo.remove(id);
  uploadService.removeUpload(row.file_path);
  res.json({ data: { id } });
}

module.exports = { list, detail, categories, create, update, remove };
