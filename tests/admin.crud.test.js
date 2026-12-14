// Админка: доступ, новости, дома и документы вместе с загрузкой файлов.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const { resetToFixtures } = require('./support/db');
const { startApp, createClient } = require('./support/client');

const ROOT = path.join(__dirname, '..');
const PDF_BYTES = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.from('тестовый документ')]);
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

let app;
let admin;
let guest;
// Загруженные тестами файлы: после прогона их нужно убрать с диска.
const createdFiles = [];

test.before(async () => {
  await resetToFixtures();
  app = await startApp();
  admin = createClient(app.baseUrl);
  guest = createClient(app.baseUrl);
  await admin.login();
});

test.after(async () => {
  for (const relative of createdFiles) {
    fs.rmSync(path.join(ROOT, relative), { force: true });
  }
  await app.close();
});

function fileToUpload(bytes, name, type) {
  return { bytes, name, type };
}

function formWith(fields, file) {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => form.append(key, String(value)));
  if (file) {
    form.append('file', new Blob([file.bytes], { type: file.type }), file.name);
  }
  return form;
}

test('админские маршруты требуют сессии', async () => {
  const routes = [
    ['GET', '/api/admin/news'],
    ['GET', '/api/admin/news/1'],
    ['GET', '/api/admin/houses'],
    ['GET', '/api/admin/documents'],
    ['GET', '/api/admin/documents/categories'],
  ];

  for (const [method, url] of routes) {
    const response = await guest.request(method, url);
    assert.equal(response.status, 401, `${method} ${url}`);
    assert.equal(response.body.error.code, 'unauthorized');
  }
});

test('изменяющие запросы без CSRF-токена отклоняются', async () => {
  const response = await admin.post('/api/admin/news', {
    json: { title: 'Новость без токена', content: 'Текст' },
  });
  assert.equal(response.status, 403);
});

test('новость: создание черновика, slug из заголовка', async () => {
  const { status, body } = await admin.post('/api/admin/news', {
    json: { title: 'Проверка формы', content: '<p>Черновик.</p>' },
    headers: admin.withCsrf(),
  });

  assert.equal(status, 201);
  assert.equal(body.data.slug, 'proverka-formy');
  assert.equal(body.data.status, 'draft');
  assert.equal(body.data.published_at, null);
  assert.deepEqual(body.data.tags, []);

  // Черновик виден в админке, но не на сайте.
  assert.equal((await admin.get(`/api/admin/news/${body.data.id}`)).body.data.title, 'Проверка формы');
  assert.equal((await guest.get(`/api/news/${body.data.slug}`)).status, 404);
});

test('новость: публикация сразу и отдельной кнопкой', async () => {
  const published = await admin.post('/api/admin/news', {
    json: {
      title: 'Опубликованная новость',
      content: '<p>Текст.</p>',
      status: 'published',
      published_at: '2026-11-20T08:15',
    },
    headers: admin.withCsrf(),
  });
  assert.equal(published.status, 201);
  assert.equal(published.body.data.status, 'published');
  assert.equal(published.body.data.published_at, '2026-11-20 08:15:00');

  const publicItem = await guest.get(`/api/news/${published.body.data.slug}`);
  assert.equal(publicItem.status, 200);

  const draft = await admin.post('/api/admin/news', {
    json: { title: 'Черновик для публикации', content: '<p>Текст.</p>' },
    headers: admin.withCsrf(),
  });
  const clicked = await admin.post(`/api/admin/news/${draft.body.data.id}/publish`, {
    headers: admin.withCsrf(),
  });
  assert.equal(clicked.status, 200);
  assert.equal(clicked.body.data.status, 'published');
  assert.ok(clicked.body.data.published_at);
});

test('новость: проверка полей и конфликт slug', async () => {
  const shortTitle = await admin.post('/api/admin/news', {
    json: { title: 'ok', content: 'текст' },
    headers: admin.withCsrf(),
  });
  assert.equal(shortTitle.status, 400);
  assert.match(shortTitle.body.error.fields.title, /минимум 3 символов/);

  const noContent = await admin.post('/api/admin/news', {
    json: { title: 'Нормальный заголовок', content: '  ' },
    headers: admin.withCsrf(),
  });
  assert.equal(noContent.status, 400);
  assert.match(noContent.body.error.fields.content, /обязательно/);

  const collision = await admin.post('/api/admin/news', {
    json: { title: 'Дубль адреса', content: 'Текст', slug: 'pervaya-novost' },
    headers: admin.withCsrf(),
  });
  assert.equal(collision.status, 201);
  assert.equal(collision.body.data.slug, 'pervaya-novost-2');
});

test('новость: теги создаются и переиспользуются', async () => {
  const created = await admin.post('/api/admin/news', {
    json: {
      title: 'Новость с новым тегом',
      content: 'Текст',
      tags: ['новый-тег', 'благоустройство'],
    },
    headers: admin.withCsrf(),
  });
  assert.equal(created.status, 201);
  const names = created.body.data.tags.map((tag) => tag.name).sort();
  assert.deepEqual(names, ['благоустройство', 'новый-тег']);

  const reused = await admin.post('/api/admin/news', {
    json: { title: 'Вторая с тем же тегом', content: 'Текст', tags: ['новый-тег'] },
    headers: admin.withCsrf(),
  });
  assert.equal(reused.status, 201);
  assert.equal(reused.body.data.tags.length, 1);

  // Тег существует в единственном экземпляре: список тегов вырос только на один.
  const tags = await guest.get('/api/news/tags');
  assert.equal(tags.body.data.filter((tag) => tag.name === 'новый-тег').length, 1);

  const invalid = await admin.post('/api/admin/news', {
    json: { title: 'Плохие теги', content: 'Текст', tags: 'не массив' },
    headers: admin.withCsrf(),
  });
  assert.equal(invalid.status, 400);
});

test('новость: изменение и удаление', async () => {
  const created = await admin.post('/api/admin/news', {
    json: { title: 'Новость для правки', content: 'Текст' },
    headers: admin.withCsrf(),
  });
  const { id, slug } = created.body.data;

  const updated = await admin.put(`/api/admin/news/${id}`, {
    json: { title: 'Новость после правки', content: 'Новый текст', status: 'published' },
    headers: admin.withCsrf(),
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.title, 'Новость после правки');
  assert.equal(updated.body.data.slug, slug, 'без нового slug адрес не меняется');
  assert.equal(updated.body.data.status, 'published');

  const removed = await admin.del(`/api/admin/news/${id}`, { headers: admin.withCsrf() });
  assert.equal(removed.status, 200);
  assert.deepEqual(removed.body.data, { id });
  assert.equal((await admin.get(`/api/admin/news/${id}`)).status, 404);

  assert.equal((await admin.put('/api/admin/news/9999', {
    json: { title: 'Нет такой', content: 'Текст' },
    headers: admin.withCsrf(),
  })).status, 404);
});

test('дом: создание с фотографией', async () => {
  const form = new FormData();
  form.append('street', 'ул. Новая');
  form.append('house_number', '9');
  form.append('year_built', '1987');
  form.append('floors', '7-11');
  form.append('total_area', '3210,5');
  form.append('is_active', '1');
  form.append('photo', new Blob([PNG_BYTES], { type: 'image/png' }), 'дом.png');

  const { status, body } = await admin.post('/api/admin/houses', {
    form,
    headers: admin.withCsrf(),
  });

  assert.equal(status, 201);
  assert.equal(body.data.slug, 'ul-novaya-9');
  assert.equal(body.data.kind, 'mkd');
  assert.equal(body.data.floors, '7-11');
  assert.equal(body.data.total_area, 3210.5);
  assert.equal(body.data.title, 'МКД г. Пермь, ул. Новая, д. 9');
  assert.match(body.data.photo_path, /^uploads\/houses\/[\w-]+\.png$/);
  assert.equal(body.data.photo_url, `/${body.data.photo_path}`);

  createdFiles.push(body.data.photo_path);
  assert.equal(fs.existsSync(path.join(ROOT, body.data.photo_path)), true);
  // Загруженное фото раздаётся статикой.
  assert.equal((await guest.raw('GET', body.data.photo_url)).status, 200);
});

test('дом: бизнес-центру нужно название, этажность проверяется', async () => {
  const withoutName = await admin.post('/api/admin/houses', {
    json: { kind: 'building', street: 'ул. Новая', house_number: '10' },
    headers: admin.withCsrf(),
  });
  assert.equal(withoutName.status, 400);
  assert.match(withoutName.body.error.fields.name, /укажите название/);

  const badFloors = await admin.post('/api/admin/houses', {
    json: { street: 'ул. Новая', house_number: '11', floors: 'много' },
    headers: admin.withCsrf(),
  });
  assert.equal(badFloors.status, 400);
  assert.match(badFloors.body.error.fields.floors, /число или диапазон/);

  const building = await admin.post('/api/admin/houses', {
    json: { kind: 'building', name: 'БЦ «Новый»', street: 'ул. Новая', house_number: '12' },
    headers: admin.withCsrf(),
  });
  assert.equal(building.status, 201);
  assert.equal(building.body.data.title, 'БЦ «Новый» г. Пермь, ул. Новая, д. 12');

  // У обычного МКД название не сохраняется: заголовок собирается из адреса.
  const mkd = await admin.post('/api/admin/houses', {
    json: { kind: 'mkd', name: 'Лишнее название', street: 'ул. Новая', house_number: '13' },
    headers: admin.withCsrf(),
  });
  assert.equal(mkd.body.data.name, null);
});

test('очистка фото при удалении дома', async () => {
  const form = new FormData();
  form.append('street', 'ул. Временная');
  form.append('house_number', '1');
  form.append('photo', new Blob([PNG_BYTES], { type: 'image/png' }), 'temp.png');

  const created = await admin.post('/api/admin/houses', { form, headers: admin.withCsrf() });
  assert.equal(created.status, 201);
  const photoPath = created.body.data.photo_path;
  assert.equal(fs.existsSync(path.join(ROOT, photoPath)), true);

  const removed = await admin.del(`/api/admin/houses/${created.body.data.id}`, {
    headers: admin.withCsrf(),
  });
  assert.equal(removed.status, 200);
  assert.equal(fs.existsSync(path.join(ROOT, photoPath)), false);
});

test('дом: скрытие с сайта, конфликт slug и удаление', async () => {
  const hidden = await admin.put('/api/admin/houses/2', {
    json: {
      kind: 'building',
      name: 'БЦ «Тест»',
      street: 'ул. Тестовая',
      house_number: '2',
      is_active: false,
    },
    headers: admin.withCsrf(),
  });
  assert.equal(hidden.status, 200);
  assert.equal(hidden.body.data.is_active, false);

  // Дома, созданные предыдущими тестами, тоже видны — проверяем именно этот.
  const publicList = await guest.get('/api/houses?limit=50');
  const publicSlugs = publicList.body.data.map((row) => row.slug);
  assert.ok(publicSlugs.includes('testovaya-1'));
  assert.ok(!publicSlugs.includes('testovaya-2'), 'скрытый дом не должен попадать на сайт');
  assert.equal((await admin.get('/api/admin/houses/2')).status, 200);

  // Первый дом с таким адресом получает свободный slug, второй — суффикс.
  const first = await admin.post('/api/admin/houses', {
    json: { street: 'ул. Тестовая', house_number: '1' },
    headers: admin.withCsrf(),
  });
  assert.equal(first.status, 201);
  assert.equal(first.body.data.slug, 'ul-testovaya-1');

  const collision = await admin.post('/api/admin/houses', {
    json: { street: 'ул. Тестовая', house_number: '1' },
    headers: admin.withCsrf(),
  });
  assert.equal(collision.status, 201);
  assert.equal(collision.body.data.slug, 'ul-testovaya-1-2');

  // У дома 1 есть документы: удалять его нельзя.
  const withDocuments = await admin.del('/api/admin/houses/1', { headers: admin.withCsrf() });
  assert.equal(withDocuments.status, 409);
  assert.match(withDocuments.body.error.message, /документ/);
});

test('документ: раздел или дом — ровно одно', async () => {
  const both = await admin.post('/api/admin/documents', {
    json: { title: 'Документ двух владельцев', category_id: 1, house_id: 1 },
    headers: admin.withCsrf(),
  });
  assert.equal(both.status, 400);
  assert.match(both.body.error.fields.house_id, /либо раздел, либо дом/);

  const none = await admin.post('/api/admin/documents', {
    json: { title: 'Документ без владельца' },
    headers: admin.withCsrf(),
  });
  assert.equal(none.status, 400);
  assert.match(none.body.error.fields.category_id, /Укажите раздел или дом/);

  const unknown = await admin.post('/api/admin/documents', {
    json: { title: 'Документ в чужой раздел', category_id: 99 },
    headers: admin.withCsrf(),
  });
  assert.equal(unknown.status, 400);
  assert.equal(unknown.body.error.fields.category_id, 'Раздел не найден');

  const shortDate = await admin.post('/api/admin/documents', {
    json: { title: 'Документ с датой', category_id: 1, doc_date: '31.12.2026' },
    headers: admin.withCsrf(),
  });
  assert.equal(shortDate.status, 400);
  assert.match(shortDate.body.error.fields.doc_date, /ГГГГ-ММ-ДД/);

  // Существование даты проверяется: 31 февраля в базу не попадёт.
  const impossibleDate = await admin.post('/api/admin/documents', {
    json: { title: 'Документ с несуществующей датой', category_id: 1, doc_date: '2026-02-31' },
    headers: admin.withCsrf(),
  });
  assert.equal(impossibleDate.status, 400);
  assert.match(impossibleDate.body.error.fields.doc_date, /такой даты не существует/);
});

test('документ: загрузка PDF и скачивание', async () => {
  const form = new FormData();
  form.append('title', 'Загруженный отчёт');
  form.append('category_id', '1');
  form.append('doc_date', '2026-12-10');
  form.append('file', new Blob([PDF_BYTES], { type: 'application/pdf' }), 'otchet.pdf');

  const { status, body } = await admin.post('/api/admin/documents', {
    form,
    headers: admin.withCsrf(),
  });
  assert.equal(status, 201);
  assert.match(body.data.file_path, /^uploads\/documents\/[\w-]+\.pdf$/);
  assert.equal(body.data.file.name, 'otchet.pdf');
  assert.equal(body.data.file.mime_type, 'application/pdf');
  assert.equal(body.data.file.size, PDF_BYTES.length);

  createdFiles.push(body.data.file_path);

  const download = await guest.raw('GET', body.data.file.url);
  assert.equal(download.status, 200);
  assert.equal(Buffer.from(await download.arrayBuffer()).toString(), PDF_BYTES.toString());

  // Документ попал в публичный список своего раздела.
  const publicList = await guest.get('/api/documents?category=otchety&limit=50');
  assert.ok(publicList.body.data.some((doc) => doc.title === 'Загруженный отчёт'));

  const removed = await admin.del(`/api/admin/documents/${body.data.id}`, {
    headers: admin.withCsrf(),
  });
  assert.equal(removed.status, 200);
  assert.equal(fs.existsSync(path.join(ROOT, body.data.file_path)), false);
});

test('загрузка: тип файла проверяется по сигнатуре', async () => {
  const fakeExecutable = new FormData();
  fakeExecutable.append('title', 'Подозрительный файл');
  fakeExecutable.append('category_id', '1');
  fakeExecutable.append('file', new Blob([Buffer.from('MZ\x90\x00')], { type: 'application/pdf' }), 'virus.pdf');

  const rejected = await admin.post('/api/admin/documents', {
    form: fakeExecutable,
    headers: admin.withCsrf(),
  });
  assert.equal(rejected.status, 400);
  assert.match(rejected.body.error.message, /Формат файла не поддерживается/);

  const wrongKind = new FormData();
  wrongKind.append('title', 'Картинка как документ');
  wrongKind.append('category_id', '1');
  wrongKind.append('file', new Blob([PNG_BYTES], { type: 'image/png' }), 'photo.png');

  const wrong = await admin.post('/api/admin/documents', {
    form: wrongKind,
    headers: admin.withCsrf(),
  });
  assert.equal(wrong.status, 400);
  assert.match(wrong.body.error.message, /Допустимые форматы: PDF, DOC или DOCX/);

  const photoAsHouse = new FormData();
  photoAsHouse.append('street', 'ул. Файловая');
  photoAsHouse.append('house_number', '1');
  photoAsHouse.append('photo', new Blob([PDF_BYTES], { type: 'application/pdf' }), 'doc.pdf');

  const houseWrong = await admin.post('/api/admin/houses', {
    form: photoAsHouse,
    headers: admin.withCsrf(),
  });
  assert.equal(houseWrong.status, 400);
  assert.match(houseWrong.body.error.message, /Допустимые форматы: JPG или PNG/);
});

test('списки админки: поиск и счётчики', async () => {
  const news = await admin.get('/api/admin/news?q=Тестовая&limit=50');
  assert.equal(news.status, 200);
  assert.ok(news.body.data.length >= 2);
  assert.ok(news.body.data.every((row) => /Тестовая/i.test(row.title)));

  const drafts = await admin.get('/api/admin/news?status=draft');
  assert.ok(drafts.body.data.every((row) => row.status === 'draft'));

  const houses = await admin.get('/api/admin/houses?q=Матросова');
  assert.equal(houses.status, 200);

  const documents = await admin.get('/api/admin/documents?category_id=1');
  assert.ok(documents.body.data.length > 0);
  assert.ok(documents.body.data.every((row) => row.category.id === 1));

  const categories = await admin.get('/api/admin/documents/categories');
  assert.equal(categories.status, 200);
  assert.ok(categories.body.data.some((row) => row.slug === 'otchety'));
});
