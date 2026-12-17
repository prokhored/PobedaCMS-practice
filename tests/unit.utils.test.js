// Модульные проверки утилит: они не ходят в базу и покрывают края,
// которые через HTTP проверить неудобно.
const test = require('node:test');
const assert = require('node:assert/strict');

const v = require('../src/utils/validate');
const { parsePagination, paginationMeta } = require('../src/utils/pagination');
const { parseSlug, parseId } = require('../src/utils/params');
const { createLimiter } = require('../src/utils/rate-limit');
const { slugify, translit } = require('../src/utils/slug');
const { nowDateTime } = require('../src/utils/datetime');
const { ApiError } = require('../src/utils/api-error');

test('requiredString: пустое значение, границы и обрезка', () => {
  const errors = v.collect();
  assert.equal(v.requiredString('   ', { label: 'Имя', min: 2 }, errors, 'name'), '');
  assert.equal(errors.fields.name, 'Имя: поле обязательно');

  const short = v.collect();
  v.requiredString('a', { label: 'Имя', min: 2 }, short, 'name');
  assert.match(short.fields.name, /минимум 2 символов/);

  const long = v.collect();
  assert.equal(v.requiredString('abcdef', { label: 'Имя', max: 4 }, long, 'name'), 'abcd');
  assert.match(long.fields.name, /не больше 4 символов/);

  const ok = v.collect();
  assert.equal(v.requiredString('  Иван  ', { label: 'Имя', min: 2 }, ok, 'name'), 'Иван');
  assert.deepEqual(ok.fields, {});
});

test('optionalString: пустая строка превращается в null', () => {
  const errors = v.collect();
  assert.equal(v.optionalString('', { label: 'Адрес' }, errors, 'address'), null);
  assert.equal(v.optionalString('   ', { label: 'Адрес' }, errors, 'address'), null);
  assert.equal(v.optionalString('ул. Мира', { label: 'Адрес', max: 5 }, errors, 'address'), 'ул. М');
  assert.match(errors.fields.address, /не больше 5 символов/);
});

test('oneOf: допустимое значение, значение по умолчанию и ошибка', () => {
  const errors = v.collect();
  assert.equal(v.oneOf('new', ['new', 'done'], {}, errors, 'status'), 'new');
  assert.equal(v.oneOf('', ['new', 'done'], {}, errors, 'status', 'new'), 'new');
  assert.equal(v.oneOf('flying', ['new', 'done'], { label: 'Статус' }, errors, 'status', 'done'), 'done');
  assert.equal(errors.fields.status, 'Статус: недопустимое значение');
});

test('integerOrNull: пустые значения, отрицательные и мусор', () => {
  const errors = v.collect();
  assert.equal(v.integerOrNull('', {}, errors, 'id'), null);
  assert.equal(v.integerOrNull(null, {}, errors, 'id'), null);
  assert.equal(v.integerOrNull('7', {}, errors, 'id'), 7);
  assert.equal(v.integerOrNull('-1', { min: 1 }, errors, 'id'), null);
  assert.equal(v.integerOrNull('abc', {}, errors, 'id'), null);
  assert.match(errors.fields.id, /нужно целое число/);
});

test('dateTimeOrNull: принимает T и пробел, проверяет существование даты', () => {
  const errors = v.collect();
  assert.equal(v.dateTimeOrNull('2026-12-14T09:30', {}, errors, 'at'), '2026-12-14 09:30:00');
  assert.equal(v.dateTimeOrNull('2026-12-14 09:30:15', {}, errors, 'at'), '2026-12-14 09:30:15');
  assert.equal(v.dateTimeOrNull('', {}, errors, 'at'), null);
  assert.equal(v.dateTimeOrNull('2026-02-31', {}, errors, 'at'), null);
  assert.match(errors.fields.at, /такой даты не существует/);
});

test('dateOrNull: формат и существование даты', () => {
  const errors = v.collect();
  assert.equal(v.dateOrNull('2026-12-31', {}, errors, 'day'), '2026-12-31');
  // 2028 год високосный: 29 февраля существует, в 2026 — нет.
  assert.equal(v.dateOrNull('2028-02-29', {}, errors, 'day'), '2028-02-29');
  assert.equal(v.dateOrNull('', {}, errors, 'day'), null);
  assert.equal(v.dateOrNull('2026-02-29', {}, errors, 'day'), null);
  assert.match(errors.fields.day, /такой даты не существует/);

  const format = v.collect();
  assert.equal(v.dateOrNull('31.12.2026', {}, format, 'day'), null);
  assert.match(format.fields.day, /формате ГГГГ-ММ-ДД/);
});

test('boolean: значения формы и JSON', () => {
  for (const value of [true, 'true', 'on', 1, '1']) assert.equal(v.boolean(value), true);
  for (const value of [false, 'false', 0, '0', undefined, null, '']) assert.equal(v.boolean(value), false);
});

test('collect: сохраняет первую ошибку поля и бросает ApiError', () => {
  const errors = v.collect();
  errors.add('title', 'первая');
  errors.add('title', 'вторая');
  assert.equal(errors.fields.title, 'первая');
  assert.throws(
    () => errors.throwIfAny('Проверьте поля'),
    (error) => error instanceof ApiError
      && error.status === 400
      && error.code === 'validation_error'
      && error.message === 'Проверьте поля',
  );
});

test('parsePagination: значения по умолчанию и ограничения', () => {
  assert.deepEqual(parsePagination({}), { page: 1, limit: 10, offset: 0 });
  assert.deepEqual(parsePagination({ page: '3', limit: '5' }), { page: 3, limit: 5, offset: 10 });
  // Отрицательная страница и слишком большой limit зажимаются.
  assert.deepEqual(parsePagination({ page: '-2', limit: '1000' }), { page: 1, limit: 50, offset: 0 });
  assert.deepEqual(parsePagination({ limit: 'abc' }, { defaultLimit: 20 }), { page: 1, limit: 20, offset: 0 });
  assert.deepEqual(paginationMeta({ page: 2, limit: 10 }, 21), { page: 2, limit: 10, total: 21, pages: 3 });
});

test('parseSlug и parseId: отсекают мусор из URL', () => {
  assert.equal(parseSlug(' Testovaya-1 '), 'testovaya-1');
  for (const bad of ['', 'Дом', '../etc', 'a--b', '-a', 'a_1']) {
    assert.throws(() => parseSlug(bad), ApiError);
  }
  assert.equal(parseId('42'), 42);
  for (const bad of ['0', '-1', '1.5x', 'abc', '']) {
    assert.throws(() => parseId(bad), ApiError);
  }
});

test('createLimiter: считает попытки, сбрасывается и сообщает retryAfter', () => {
  const limiter = createLimiter({ windowMs: 60_000, max: 2 });
  const key = 'test:limiter';

  assert.equal(limiter.remaining(key), 2);
  limiter.hit(key);
  assert.equal(limiter.remaining(key), 1);
  limiter.hit(key);
  assert.equal(limiter.remaining(key), 0);
  // Попытка сверх лимита не увеличивает счётчик бесконечно.
  limiter.hit(key);
  assert.equal(limiter.remaining(key), 0);
  assert.ok(limiter.retryAfter(key) > 0 && limiter.retryAfter(key) <= 60);

  limiter.reset(key);
  assert.equal(limiter.remaining(key), 2);
  assert.equal(limiter.retryAfter(key), 0);
});

test('slugify: кириллица в латиницу, мусор в дефисы', () => {
  assert.equal(translit('Победа Ёж'), 'pobeda yozh');
  assert.equal(slugify('Отключение горячей воды'), 'otklyuchenie-goryachey-vody');
  assert.equal(slugify('  ---  '), 'zapis');
  assert.equal(slugify('a'.repeat(80), 10), 'a'.repeat(10));
  // Обрезка не должна оставлять дефис в конце.
  assert.equal(slugify('абвгд еёжз', 6), 'abvgd');
});

test('nowDateTime: формат DATETIME и локальные компоненты даты', () => {
  const value = nowDateTime();
  assert.match(value, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  const now = new Date();
  assert.equal(value.slice(0, 7), `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
});
