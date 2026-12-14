const newsRepo = require('../../repositories/news.repository');
const { parsePagination, paginationMeta } = require('../../utils/pagination');
const { parseId } = require('../../utils/params');
const { ApiError } = require('../../utils/api-error');
const { slugify } = require('../../utils/slug');
const { nowDateTime } = require('../../utils/datetime');
const v = require('../../utils/validate');

const STATUSES = ['draft', 'published'];

function adminView(row, tags = []) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    content: row.content,
    source_url: row.source_url,
    status: row.status,
    published_at: row.published_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    tags: tags.map((tag) => ({ id: tag.id, name: tag.name, slug: tag.slug })),
  };
}

// Slug должен быть уникальным: при совпадении добавляем -2, -3 и так далее.
async function uniqueSlug(base, exceptId = 0) {
  const root = slugify(base, 80) || 'novost';
  let candidate = root;
  let counter = 1;
  while (await newsRepo.slugExists(candidate, exceptId)) {
    counter += 1;
    candidate = `${root}-${counter}`.slice(0, 191);
    if (counter > 100) throw ApiError.conflict('Не удалось подобрать уникальный slug');
  }
  return candidate;
}

async function uniqueTagSlug(base) {
  const root = slugify(base, 60) || 'tag';
  let candidate = root;
  let counter = 1;
  while (await newsRepo.tagSlugExists(candidate)) {
    counter += 1;
    candidate = `${root}-${counter}`.slice(0, 64);
    if (counter > 100) throw ApiError.conflict('Не удалось подобрать уникальный slug тега');
  }
  return candidate;
}

// Теги приходят названиями. Существующие находим по имени, новые создаём.
async function resolveTags(input) {
  if (input === undefined) return null;
  if (!Array.isArray(input)) throw ApiError.badRequest('Теги должны быть массивом строк');

  const names = [...new Set(input.map((tag) => String(tag ?? '').trim()).filter(Boolean))]
    .filter((name) => name.length <= 64)
    .slice(0, 10);

  const ids = [];
  for (const name of names) {
    const existing = await newsRepo.findTagByName(name);
    if (existing) {
      ids.push(existing.id);
    } else {
      ids.push(await newsRepo.createTag({ name, slug: await uniqueTagSlug(name) }));
    }
  }
  return ids;
}

function readPayload(body, current = null) {
  const errors = v.collect();

  const title = v.requiredString(body.title, { label: 'Заголовок', min: 3, max: 255 }, errors, 'title');
  const excerpt = v.optionalString(body.excerpt, { label: 'Краткое описание', max: 500 }, errors, 'excerpt');
  const content = v.requiredString(body.content, { label: 'Текст новости', min: 1, max: 200000 }, errors, 'content');
  const sourceUrl = v.optionalString(body.source_url, { label: 'Ссылка на источник', max: 500 }, errors, 'source_url');
  if (sourceUrl && !/^https?:\/\//.test(sourceUrl)) {
    errors.add('source_url', 'Ссылка на источник: начните с http:// или https://');
  }
  const status = v.oneOf(body.status, STATUSES, { label: 'Статус' }, errors, 'status', 'draft');
  let publishedAt = v.dateTimeOrNull(body.published_at, { label: 'Дата публикации' }, errors, 'published_at');

  // Опубликованная новость без даты получает текущий момент, черновик — null.
  if (status === 'published' && !publishedAt) {
    publishedAt = current?.published_at || nowDateTime();
  }
  if (status === 'draft') publishedAt = current?.published_at || null;

  errors.throwIfAny();

  return { title, excerpt, content, source_url: sourceUrl, status, published_at: publishedAt };
}

async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 });
  const status = v.oneOf(req.query.status, STATUSES, { label: 'Статус' }, v.collect(), 'status', null);
  const q = String(req.query.q ?? '').trim().slice(0, 100) || null;

  const filters = { status, q };
  const rows = await newsRepo.findAdmin({ limit, offset, ...filters });
  const total = await newsRepo.countAdmin(filters);
  const tagsMap = await newsRepo.tagsByNewsIds(rows.map((row) => row.id));

  res.json({
    data: rows.map((row) => adminView(row, tagsMap.get(row.id) || [])),
    meta: paginationMeta({ page, limit }, total),
  });
}

async function detail(req, res) {
  const id = parseId(req.params.id, 'Идентификатор новости');
  const row = await newsRepo.findById(id);
  if (!row) throw ApiError.notFound('Новость не найдена');
  const tagsMap = await newsRepo.tagsByNewsIds([id]);
  res.json({ data: adminView(row, tagsMap.get(id) || []) });
}

async function create(req, res) {
  const data = readPayload(req.body);
  const tagIds = await resolveTags(req.body.tags);
  data.slug = await uniqueSlug(req.body.slug || data.title);

  const id = await newsRepo.create(data);
  if (tagIds) await newsRepo.setTags(id, tagIds);

  const row = await newsRepo.findById(id);
  const tagsMap = await newsRepo.tagsByNewsIds([id]);
  res.status(201).json({ data: adminView(row, tagsMap.get(id) || []) });
}

async function update(req, res) {
  const id = parseId(req.params.id, 'Идентификатор новости');
  const current = await newsRepo.findById(id);
  if (!current) throw ApiError.notFound('Новость не найдена');

  const data = readPayload(req.body, current);
  // Пустой body.slug означает «оставить прежний адрес».
  data.slug = req.body.slug
    ? await uniqueSlug(req.body.slug, id)
    : current.slug;

  await newsRepo.update(id, data);

  const tagIds = await resolveTags(req.body.tags);
  if (tagIds) await newsRepo.setTags(id, tagIds);

  const row = await newsRepo.findById(id);
  const tagsMap = await newsRepo.tagsByNewsIds([id]);
  res.json({ data: adminView(row, tagsMap.get(id) || []) });
}

async function remove(req, res) {
  const id = parseId(req.params.id, 'Идентификатор новости');
  const row = await newsRepo.findById(id);
  if (!row) throw ApiError.notFound('Новость не найдена');
  await newsRepo.remove(id);
  res.json({ data: { id } });
}

// «Опубликовать» — отдельная кнопка в списке: дата ставится, только если её нет.
async function publish(req, res) {
  const id = parseId(req.params.id, 'Идентификатор новости');
  const row = await newsRepo.findById(id);
  if (!row) throw ApiError.notFound('Новость не найдена');

  const publishedAt = row.published_at || nowDateTime();
  await newsRepo.update(id, {
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    content: row.content,
    status: 'published',
    published_at: publishedAt,
  });

  const updated = await newsRepo.findById(id);
  const tagsMap = await newsRepo.tagsByNewsIds([id]);
  res.json({ data: adminView(updated, tagsMap.get(id) || []) });
}

module.exports = { list, detail, create, update, remove, publish };
