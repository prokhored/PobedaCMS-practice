const housesRepo = require('../../repositories/houses.repository');
const housesService = require('../../services/houses.service');
const uploadService = require('../../services/upload.service');
const { parsePagination, paginationMeta } = require('../../utils/pagination');
const { parseId } = require('../../utils/params');
const { ApiError } = require('../../utils/api-error');
const { slugify } = require('../../utils/slug');
const v = require('../../utils/validate');

const KINDS = ['mkd', 'building'];

function adminView(row) {
  return {
    ...housesService.toPublic(row),
    // photo_path нужен форме редактирования, чтобы не загружать фото заново.
    photo_path: row.photo_path,
    is_active: Boolean(row.is_active),
    sort_order: row.sort_order,
    created_at: row.created_at,
    updated_at: row.updated_at,
    documents_count: row.documents_count ?? undefined,
  };
}

async function uniqueSlug(base, exceptId = 0) {
  const root = slugify(base, 110) || 'dom';
  let candidate = root;
  let counter = 1;
  while (await housesRepo.slugExists(candidate, exceptId)) {
    counter += 1;
    candidate = `${root}-${counter}`.slice(0, 120);
    if (counter > 100) throw ApiError.conflict('Не удалось подобрать уникальный slug');
  }
  return candidate;
}

function readPayload(body, current = null) {
  const errors = v.collect();

  const kind = v.oneOf(body.kind, KINDS, { label: 'Тип объекта' }, errors, 'kind', 'mkd');
  const street = v.requiredString(body.street, { label: 'Улица', min: 2, max: 120 }, errors, 'street');
  const houseNumber = v.requiredString(body.house_number, { label: 'Номер дома', min: 1, max: 20 }, errors, 'house_number');
  const city = v.optionalString(body.city, { label: 'Город', max: 64 }, errors, 'city') || 'г. Пермь';

  // Название нужно только бизнес-центру: у обычного МКД заголовок собирается из адреса.
  let name = v.optionalString(body.name, { label: 'Название', max: 120 }, errors, 'name');
  if (kind === 'building' && !name) {
    errors.add('name', 'Название: укажите название здания');
  }
  if (kind === 'mkd') name = null;

  const yearBuilt = v.integerOrNull(body.year_built, { label: 'Год постройки', min: 1800, max: 2100 }, errors, 'year_built');

  // Этажность — строка: в данных встречается диапазон «7-11».
  const floorsText = String(body.floors ?? '').trim();
  let floors = null;
  if (floorsText) {
    if (!/^\d{1,2}(?:-\d{1,2})?$/.test(floorsText) || floorsText.length > 16) {
      errors.add('floors', 'Этажность: укажите число или диапазон, например 7-11');
    } else {
      floors = floorsText;
    }
  }

  const totalArea = v.decimalOrNull(body.total_area, { label: 'Общая площадь' }, errors, 'total_area');
  const cadastralNumber = v.optionalString(body.cadastral_number, { label: 'Кадастровый номер', max: 64 }, errors, 'cadastral_number');
  const sortOrder = v.integerOrNull(body.sort_order, { label: 'Порядок сортировки', min: 0, max: 32000 }, errors, 'sort_order') ?? 0;

  // Чекбокс в форме: при обновлении без флага дом прячется с сайта.
  const isActive = body.is_active === undefined
    ? (current ? Boolean(current.is_active) : true)
    : v.boolean(body.is_active);

  errors.throwIfAny();

  return {
    kind,
    name,
    city,
    street,
    house_number: houseNumber,
    year_built: yearBuilt,
    floors,
    total_area: totalArea,
    cadastral_number: cadastralNumber,
    is_active: isActive ? 1 : 0,
    sort_order: sortOrder,
  };
}

async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query, { defaultLimit: 50, maxLimit: 200 });
  const q = String(req.query.q ?? '').trim().slice(0, 100) || null;
  const activeOnly = req.query.active === '1';

  const filters = { q, activeOnly };
  const rows = await housesRepo.findAdmin({ limit, offset, ...filters });
  const total = await housesRepo.countAdmin(filters);

  res.json({
    data: rows.map(adminView),
    meta: paginationMeta({ page, limit }, total),
  });
}

async function detail(req, res) {
  const id = parseId(req.params.id, 'Идентификатор дома');
  const row = await housesRepo.findById(id);
  if (!row) throw ApiError.notFound('Дом не найден');
  row.documents_count = await housesRepo.countDocuments(id);
  res.json({ data: adminView(row) });
}

async function create(req, res) {
  const data = readPayload(req.body);

  // Фото приходит multipart-полем photo; без файла дом создаётся без фото.
  if (req.file) {
    const saved = uploadService.saveUpload(req.file, 'photo', 'houses');
    data.photo_path = saved.file_path;
  } else {
    data.photo_path = null;
  }

  data.slug = await uniqueSlug(req.body.slug || `${data.street}-${data.house_number}`);
  const id = await housesRepo.create(data);

  const row = await housesRepo.findById(id);
  res.status(201).json({ data: adminView(row) });
}

async function update(req, res) {
  const id = parseId(req.params.id, 'Идентификатор дома');
  const current = await housesRepo.findById(id);
  if (!current) throw ApiError.notFound('Дом не найден');

  const data = readPayload(req.body, current);

  data.slug = req.body.slug ? await uniqueSlug(req.body.slug, id) : current.slug;

  // Новое фото заменяет старое; remove_photo=1 удаляет текущее.
  data.photo_path = current.photo_path;
  if (req.file) {
    const saved = uploadService.saveUpload(req.file, 'photo', 'houses');
    data.photo_path = saved.file_path;
    uploadService.removeUpload(current.photo_path);
  } else if (v.boolean(req.body.remove_photo)) {
    data.photo_path = null;
    uploadService.removeUpload(current.photo_path);
  }

  await housesRepo.update(id, data);

  const row = await housesRepo.findById(id);
  res.json({ data: adminView(row) });
}

async function remove(req, res) {
  const id = parseId(req.params.id, 'Идентификатор дома');
  const row = await housesRepo.findById(id);
  if (!row) throw ApiError.notFound('Дом не найден');

  const documents = await housesRepo.countDocuments(id);
  if (documents > 0) {
    throw ApiError.conflict(
      `У дома ${documents} документ(ов). Сначала удалите или перенесите их.`,
    );
  }

  await housesRepo.remove(id);
  uploadService.removeUpload(row.photo_path);
  res.json({ data: { id } });
}

module.exports = { list, detail, create, update, remove };
