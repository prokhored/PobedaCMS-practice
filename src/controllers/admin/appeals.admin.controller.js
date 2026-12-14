const appealsRepo = require('../../repositories/appeals.repository');
const housesService = require('../../services/houses.service');
const { parsePagination, paginationMeta } = require('../../utils/pagination');
const { parseId } = require('../../utils/params');
const { ApiError } = require('../../utils/api-error');
const { nowDateTime } = require('../../utils/datetime');
const v = require('../../utils/validate');

const STATUSES = ['new', 'in_progress', 'done', 'rejected'];
const CATEGORIES = ['plumbing', 'electric', 'roof', 'cleaning', 'other'];

function adminView(row) {
  return {
    id: row.id,
    public_id: row.public_id,
    full_name: row.full_name,
    phone: row.phone,
    house_id: row.house_id,
    house_title: row.house_id
      ? housesService.title({
          kind: row.house_kind,
          name: row.house_name,
          city: row.house_city,
          street: row.house_street,
          house_number: row.house_house_number,
        })
      : null,
    address_text: row.address_text,
    category: row.category,
    message: row.message,
    consent: Boolean(row.consent),
    status: row.status,
    processed_at: row.processed_at,
    processed_by: row.processed_by
      ? { id: row.processed_by, login: row.processed_login }
      : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function historyView(row) {
  return {
    id: row.id,
    status: row.status,
    comment: row.comment,
    changed_at: row.changed_at,
    changed_by: row.changed_login || null,
  };
}

async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 });
  const errors = v.collect();
  const status = v.oneOf(req.query.status, STATUSES, { label: 'Статус' }, errors, 'status') || null;
  const category = v.oneOf(req.query.category, CATEGORIES, { label: 'Категория' }, errors, 'category') || null;
  errors.throwIfAny('Проверьте параметры фильтра');
  const q = String(req.query.q ?? '').trim().slice(0, 100) || null;
  const houseId = req.query.house_id ? parseId(req.query.house_id, 'Дом') : null;

  const filters = { status, category, q, houseId };
  const [rows, total, counters] = await Promise.all([
    appealsRepo.findAdmin({ limit, offset, ...filters }),
    appealsRepo.countAdmin(filters),
    appealsRepo.countByStatus(),
  ]);

  res.json({
    data: rows.map(adminView),
    meta: { ...paginationMeta({ page, limit }, total), counters },
  });
}

async function detail(req, res) {
  const id = parseId(req.params.id, 'Идентификатор заявки');
  const row = await appealsRepo.findById(id);
  if (!row) throw ApiError.notFound('Заявка не найдена');

  const history = await appealsRepo.findHistory(id);
  res.json({ data: { ...adminView(row), history: history.map(historyView) } });
}

async function changeStatus(req, res) {
  const id = parseId(req.params.id, 'Идентификатор заявки');
  const current = await appealsRepo.findById(id);
  if (!current) throw ApiError.notFound('Заявка не найдена');

  const errors = v.collect();
  const status = v.oneOf(req.body.status, STATUSES, { label: 'Статус' }, errors, 'status');
  if (!status) errors.add('status', 'Статус: поле обязательно');
  const comment = v.optionalString(req.body.comment, { label: 'Комментарий', max: 500 }, errors, 'comment');
  errors.throwIfAny();

  if (status === current.status && !comment) {
    throw ApiError.conflict('Статус уже такой. Добавьте комментарий, если нужно отметить изменение.');
  }

  // Возврат в «Новую» снимает отметку обработки: заявка снова в очереди.
  const processedAt = status === 'new' ? null : nowDateTime();
  await appealsRepo.updateStatus(id, {
    status,
    processedBy: req.user.id,
    processedAt,
  });

  await appealsRepo.addHistory({
    appealId: id,
    status,
    comment,
    changedBy: req.user.id,
  });

  const row = await appealsRepo.findById(id);
  const history = await appealsRepo.findHistory(id);
  res.json({ data: { ...adminView(row), history: history.map(historyView) } });
}

module.exports = { list, detail, changeStatus, STATUSES, CATEGORIES };
