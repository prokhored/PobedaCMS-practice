// Заявки жильцов: приём с сайта и разбор в админке.
const test = require('node:test');
const assert = require('node:assert/strict');

const { resetToFixtures } = require('./support/db');
const { startApp, createClient, resetLimiters } = require('./support/client');
const database = require('../src/config/database');

const PUBLIC_ID = /^PB-\d{8}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/;

let app;
let guest;
let admin;

test.before(async () => {
  await resetToFixtures();
  app = await startApp();
  guest = createClient(app.baseUrl);
  admin = createClient(app.baseUrl);
  await admin.login();
});

test.after(async () => {
  await app.close();
});

test.beforeEach(() => {
  resetLimiters();
});

function validPayload(overrides = {}) {
  return {
    full_name: 'Тестов Тест Тестович',
    phone: '+7 900 111-22-33',
    house_id: 1,
    category: 'plumbing',
    message: 'Протекает кран на кухне, вода капает на пол.',
    consent: true,
    ...overrides,
  };
}

async function removeAppeal(publicId) {
  await database.query('DELETE FROM appeals WHERE public_id = ?', [publicId]);
}

test('заявка с домом из списка: номер обращения и запись в базе', async () => {
  const { status, body } = await guest.post('/api/appeals', { json: validPayload() });
  assert.equal(status, 201);
  assert.match(body.data.public_id, PUBLIC_ID);
  assert.equal(body.data.status, 'new');
  assert.ok(body.data.created_at);

  const row = await database.queryOne('SELECT * FROM appeals WHERE public_id = ?', [body.data.public_id]);
  assert.equal(row.full_name, 'Тестов Тест Тестович');
  assert.equal(row.house_id, 1);
  assert.equal(row.address_text, null);
  assert.equal(row.category, 'plumbing');
  assert.equal(row.status, 'new');
  // Согласие проверяется и сохраняется — это основание обработки данных.
  assert.equal(row.consent, 1);
  // IP хранится в бинарном виде и читается через INET6_NTOA.
  const ip = await database.queryOne(
    'SELECT INET6_NTOA(source_ip) AS ip, user_agent FROM appeals WHERE id = ?',
    [row.id],
  );
  assert.ok(ip.ip);
  assert.ok(ip.user_agent);

  const history = await database.query(
    'SELECT status, comment, changed_by FROM appeal_status_history WHERE appeal_id = ?',
    [row.id],
  );
  assert.deepEqual(history, [{
    status: 'new',
    comment: 'Заявка получена через форму на сайте',
    changed_by: null,
  }]);

  await removeAppeal(body.data.public_id);
});

test('заявка со свободным адресом вместо дома', async () => {
  const { status, body } = await guest.post('/api/appeals', {
    json: validPayload({ house_id: null, address_text: 'г. Пермь, ул. Чужая, д. 7, кв. 3' }),
  });
  assert.equal(status, 201);

  const row = await database.queryOne('SELECT house_id, address_text FROM appeals WHERE public_id = ?', [body.data.public_id]);
  assert.equal(row.house_id, null);
  assert.equal(row.address_text, 'г. Пермь, ул. Чужая, д. 7, кв. 3');

  await removeAppeal(body.data.public_id);
});

test('заявка из обычной формы: consent приходит строкой "on"', async () => {
  const { status, body } = await guest.post('/api/appeals', {
    form: new URLSearchParams({
      full_name: 'Иванова Мария',
      phone: '89001112233',
      house_id: '2',
      category: 'roof',
      message: 'Течёт крыша над квартирой, нужна проверка.',
      consent: 'on',
      company: '',
    }),
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
  });
  assert.equal(status, 201);

  const row = await database.queryOne('SELECT consent, house_id FROM appeals WHERE public_id = ?', [body.data.public_id]);
  assert.equal(row.consent, 1);
  assert.equal(row.house_id, 2);

  await removeAppeal(body.data.public_id);
});

test('публичный API не отдаёт список заявок', async () => {
  const { status, body } = await guest.get('/api/appeals');
  assert.equal(status, 404);
  assert.equal(body.error.code, 'not_found');
});

test('валидация: обязательные поля и согласие', async () => {
  const cases = [
    [{ consent: false }, 'consent'],
    [{ full_name: '   ' }, 'full_name'],
    [{ full_name: '12345' }, 'full_name'],
    [{ phone: '' }, 'phone'],
    [{ phone: 'abc' }, 'phone'],
    [{ phone: '+7 900' }, 'phone'],
    [{ message: 'коротко' }, 'message'],
    [{ category: 'нет-такой' }, 'category'],
  ];

  for (const [override, field] of cases) {
    const { status, body } = await guest.post('/api/appeals', { json: validPayload(override) });
    assert.equal(status, 400, `ожидали 400 для ${JSON.stringify(override)}`);
    assert.ok(body.error.fields[field], `ожидали ошибку поля ${field}`);
  }

  // Пустая категория — не ошибка: заявка принимается как «Другое».
  const withoutCategory = await guest.post('/api/appeals', {
    json: validPayload({ category: '' }),
  });
  assert.equal(withoutCategory.status, 201);
  const row = await database.queryOne(
    'SELECT category FROM appeals WHERE public_id = ?',
    [withoutCategory.body.data.public_id],
  );
  assert.equal(row.category, 'other');
  await removeAppeal(withoutCategory.body.data.public_id);
});

test('валидация: адрес нужен хотя бы в одном виде', async () => {
  const { status, body } = await guest.post('/api/appeals', {
    json: validPayload({ house_id: null, address_text: '  ' }),
  });
  assert.equal(status, 400);
  assert.equal(body.error.fields.address_text, 'Укажите дом из списка или адрес');
});

test('дом должен существовать и быть активным', async () => {
  const unknown = await guest.post('/api/appeals', { json: validPayload({ house_id: 9999 }) });
  assert.equal(unknown.status, 400);
  assert.match(unknown.body.error.fields.house_id, /Дом не найден/);

  // Дом 3 есть в базе, но снят с публикации.
  const inactive = await guest.post('/api/appeals', { json: validPayload({ house_id: 3 }) });
  assert.equal(inactive.status, 400);
  assert.match(inactive.body.error.fields.house_id, /Дом не найден/);
});

test('honeypot: заполненное скрытое поле — отказ без подробностей', async () => {
  const before = await database.queryOne('SELECT COUNT(*) AS total FROM appeals');

  const { status, body } = await guest.post('/api/appeals', {
    json: validPayload({ company: 'ООО «Робот»' }),
  });
  assert.equal(status, 400);
  assert.equal(body.error.code, 'bad_request');
  assert.equal(body.error.fields, undefined);
  assert.equal(body.error.message, 'Не удалось отправить заявку. Обновите страницу и попробуйте снова.');

  const after = await database.queryOne('SELECT COUNT(*) AS total FROM appeals');
  assert.equal(after.total, before.total, 'заявка с ловушкой не должна сохраняться');
});

test('лимит: три заявки за окно, четвёртая — 429 с Retry-After', async () => {
  const created = [];
  for (let index = 0; index < 3; index += 1) {
    const { status, body } = await guest.post('/api/appeals', { json: validPayload() });
    assert.equal(status, 201, `заявка ${index + 1}`);
    created.push(body.data.public_id);
  }

  const blocked = await guest.post('/api/appeals', { json: validPayload() });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.error.code, 'too_many_requests');
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);

  for (const publicId of created) await removeAppeal(publicId);
});

test('лимит не расходуется неудачными попытками', async () => {
  for (let index = 0; index < 4; index += 1) {
    const { status } = await guest.post('/api/appeals', { json: validPayload({ consent: false }) });
    assert.equal(status, 400);
  }

  const { status, body } = await guest.post('/api/appeals', { json: validPayload() });
  assert.equal(status, 201);
  await removeAppeal(body.data.public_id);
});

test('номера обращений не повторяются', async () => {
  const numbers = new Set();
  for (let index = 0; index < 3; index += 1) {
    const { status, body } = await guest.post('/api/appeals', { json: validPayload() });
    assert.equal(status, 201);
    numbers.add(body.data.public_id);
    await removeAppeal(body.data.public_id);
  }
  assert.equal(numbers.size, 3);
});

test('админский список: сессия, счётчики и фильтры', async () => {
  assert.equal((await guest.get('/api/admin/appeals')).status, 401);

  const { status, body } = await admin.get('/api/admin/appeals?limit=2');
  assert.equal(status, 200);
  assert.equal(body.meta.total, 3);
  assert.equal(body.meta.pages, 2);
  assert.equal(body.data.length, 2);
  assert.deepEqual(body.meta.counters, { all: 3, new: 1, in_progress: 1, done: 1, rejected: 0 });

  const byStatus = await admin.get('/api/admin/appeals?status=in_progress');
  assert.deepEqual(byStatus.body.data.map((row) => row.public_id), ['PB-20261202-BBBB']);

  const byCategory = await admin.get('/api/admin/appeals?category=cleaning');
  assert.deepEqual(byCategory.body.data.map((row) => row.public_id), ['PB-20261203-CCCC']);

  const byNumber = await admin.get('/api/admin/appeals?q=CCCC');
  assert.equal(byNumber.body.meta.total, 1);
  const byName = await admin.get('/api/admin/appeals?q=Петрова');
  assert.equal(byName.body.meta.total, 1);
  const byPhone = await admin.get('/api/admin/appeals?q=111-11-11');
  assert.equal(byPhone.body.meta.total, 1);

  const badFilter = await admin.get('/api/admin/appeals?status=flying');
  assert.equal(badFilter.status, 400);
  assert.match(badFilter.body.error.fields.status, /недопустимое значение/);
});

test('карточка заявки: адрес дома и история с автором', async () => {
  const { status, body } = await admin.get('/api/admin/appeals/2');
  assert.equal(status, 200);
  assert.equal(body.data.public_id, 'PB-20261202-BBBB');
  assert.equal(body.data.house_id, null);
  assert.equal(body.data.address_text, 'г. Пермь, ул. Чужая, д. 5');
  assert.equal(body.data.consent, true);
  assert.equal(body.data.processed_by.login, 'admin');

  assert.deepEqual(body.data.history.map((entry) => entry.status), ['new', 'in_progress']);
  assert.equal(body.data.history[1].comment, 'Передано подрядчику');
  assert.equal(body.data.history[1].changed_by, 'admin');
  assert.equal(body.data.history[0].changed_by, null);

  // Заявка с домом получает собранный заголовок адреса.
  const withHouse = await admin.get('/api/admin/appeals/1');
  assert.equal(withHouse.body.data.house_title, 'МКД г. Пермь, ул. Тестовая, д. 1');

  assert.equal((await admin.get('/api/admin/appeals/9999')).status, 404);
  assert.equal((await admin.get('/api/admin/appeals/abc')).status, 400);
});

test('смена статуса: отметка обработки и запись в историю', async () => {
  const before = await database.queryOne('SELECT COUNT(*) AS total FROM appeal_status_history');

  const { status, body } = await admin.patch('/api/admin/appeals/1/status', {
    json: { status: 'in_progress', comment: 'Передано слесарю' },
    headers: admin.withCsrf(),
  });
  assert.equal(status, 200);
  assert.equal(body.data.status, 'in_progress');
  assert.deepEqual(body.data.processed_by, { id: 1, login: 'admin' });
  assert.ok(body.data.processed_at);
  assert.equal(body.data.history.at(-1).comment, 'Передано слесарю');
  assert.equal(body.data.history.at(-1).changed_by, 'admin');

  const count = await database.queryOne('SELECT COUNT(*) AS total FROM appeal_status_history');
  assert.equal(count.total, before.total + 1);
});

test('смена статуса: конфликты и проверки', async () => {
  // Тот же статус без комментария — нечего записывать.
  const same = await admin.patch('/api/admin/appeals/1/status', {
    json: { status: 'in_progress' },
    headers: admin.withCsrf(),
  });
  assert.equal(same.status, 409);
  assert.equal(same.body.error.code, 'conflict');

  // С комментарием — можно: это отметка «работа продолжается».
  const withComment = await admin.patch('/api/admin/appeals/1/status', {
    json: { status: 'in_progress', comment: 'Ждём деталь' },
    headers: admin.withCsrf(),
  });
  assert.equal(withComment.status, 200);

  const invalid = await admin.patch('/api/admin/appeals/1/status', {
    json: { status: 'flying' },
    headers: admin.withCsrf(),
  });
  assert.equal(invalid.status, 400);
  assert.match(invalid.body.error.fields.status, /недопустимое значение/);

  const longComment = await admin.patch('/api/admin/appeals/1/status', {
    json: { status: 'done', comment: 'я'.repeat(501) },
    headers: admin.withCsrf(),
  });
  assert.equal(longComment.status, 400);
  assert.match(longComment.body.error.fields.comment, /не больше 500 символов/);

  assert.equal((await admin.patch('/api/admin/appeals/9999/status', {
    json: { status: 'done' },
    headers: admin.withCsrf(),
  })).status, 404);
});

test('смена статуса: возврат в «Новую» снимает отметку обработки', async () => {
  const { status, body } = await admin.patch('/api/admin/appeals/3/status', {
    json: { status: 'new', comment: 'Вернули в очередь' },
    headers: admin.withCsrf(),
  });
  assert.equal(status, 200);
  assert.equal(body.data.status, 'new');
  assert.equal(body.data.processed_at, null);
  assert.equal(body.data.history.at(-1).comment, 'Вернули в очередь');
});

test('смена статуса: нужны сессия и CSRF-токен', async () => {
  const anonymous = await guest.patch('/api/admin/appeals/1/status', {
    json: { status: 'done' },
  });
  assert.equal(anonymous.status, 401);

  const noCsrf = await admin.patch('/api/admin/appeals/1/status', {
    json: { status: 'done' },
  });
  assert.equal(noCsrf.status, 403);
  assert.equal(noCsrf.body.error.code, 'forbidden');
});
