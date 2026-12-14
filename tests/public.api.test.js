// Публичное API: то, что читают страницы сайта. Проверяем и успешные ответы,
// и то, что черновики, скрытые записи и битые параметры наружу не уходят.
const test = require('node:test');
const assert = require('node:assert/strict');

const { resetToFixtures } = require('./support/db');
const { startApp, createClient } = require('./support/client');

let app;
let client;

test.before(async () => {
  await resetToFixtures();
  app = await startApp();
  client = createClient(app.baseUrl);
});

test.after(async () => {
  await app.close();
});

test('health: приложение видит базу', async () => {
  const { status, body } = await client.get('/api/health');
  assert.equal(status, 200);
  assert.equal(body.data.status, 'ok');
  assert.equal(body.data.database, true);
});

test('новости: черновики не попадают в список, порядок по дате', async () => {
  const { status, body } = await client.get('/api/news');
  assert.equal(status, 200);
  assert.deepEqual(body.data.map((row) => row.id), [3, 1]);
  assert.equal(body.meta.total, 2);
  assert.equal(body.meta.pages, 1);
  // В списке нет полного текста — только анонс.
  assert.equal(body.data[0].content, undefined);
  assert.equal(body.data[0].title, 'Вторая тестовая новость');
});

test('новости: пагинация и теги в списке', async () => {
  const page2 = await client.get('/api/news?page=2&limit=1');
  assert.equal(page2.status, 200);
  assert.deepEqual(page2.body.data.map((row) => row.id), [1]);
  assert.equal(page2.body.meta.pages, 2);

  // Тег один и тот же у обеих опубликованных новостей.
  assert.deepEqual(page2.body.data[0].tags.map((tag) => tag.slug), ['blagoustroystvo']);
  const first = await client.get('/api/news?limit=1&page=1');
  assert.deepEqual(first.body.data[0].tags.map((tag) => tag.slug), ['blagoustroystvo']);
});

test('новости: фильтр по тегу и неизвестный тег', async () => {
  const filtered = await client.get('/api/news?tag=blagoustroystvo');
  assert.equal(filtered.status, 200);
  assert.equal(filtered.meta?.tag ?? filtered.body.meta.tag, 'blagoustroystvo');
  assert.deepEqual(filtered.body.data.map((row) => row.id), [3, 1]);

  const unknown = await client.get('/api/news?tag=net-takogo-tega');
  assert.equal(unknown.status, 404);
  assert.equal(unknown.body.error.code, 'not_found');

  const broken = await client.get('/api/news?tag=Тег');
  assert.equal(broken.status, 400);
});

test('новость по slug и по id; черновик недоступен', async () => {
  const bySlug = await client.get('/api/news/pervaya-novost');
  assert.equal(bySlug.status, 200);
  assert.equal(bySlug.body.data.content, '<p>Текст первой новости.</p>');

  const byId = await client.get('/api/news/3');
  assert.equal(byId.status, 200);
  assert.equal(byId.body.data.slug, 'vtoraya-novost');
  assert.match(byId.body.data.content, /youtube/);

  assert.equal((await client.get('/api/news/2')).status, 404);
  assert.equal((await client.get('/api/news/chernovik')).status, 404);
  assert.equal((await client.get('/api/news/net-takoy')).status, 404);
  assert.equal((await client.get('/api/news/ne-validnyy-slug!')).status, 400);
});

test('теги: количество новостей, включая пустой тег', async () => {
  const { status, body } = await client.get('/api/news/tags');
  assert.equal(status, 200);

  const bySlug = Object.fromEntries(body.data.map((tag) => [tag.slug, tag]));
  assert.equal(bySlug.blagoustroystvo.news_count, 2);
  assert.equal(bySlug.otklyuchenie.news_count, 0);
});

test('дома: только активные, заголовок собирается на сервере', async () => {
  const { status, body } = await client.get('/api/houses');
  assert.equal(status, 200);
  assert.equal(body.meta.total, 2);
  assert.deepEqual(body.data.map((row) => row.slug), ['testovaya-1', 'testovaya-2']);

  const [mkd, building] = body.data;
  assert.equal(mkd.title, 'МКД г. Пермь, ул. Тестовая, д. 1');
  assert.equal(building.title, 'БЦ «Тест» г. Пермь, ул. Тестовая, д. 2');
  assert.equal(mkd.address.short, 'ул. Тестовая, д. 1');
  assert.equal(mkd.total_area, 1234.5);
  assert.equal(mkd.photo_url, '/uploads/houses/testovaya-1.jpg');
  assert.equal(building.photo_url, null);
  assert.equal(mkd.has_debtors_file, false);
});

test('дом: документы дома, скрытый дом недоступен', async () => {
  const { status, body } = await client.get('/api/houses/testovaya-1');
  assert.equal(status, 200);
  assert.equal(body.data.id, 1);
  assert.deepEqual(body.data.documents.map((doc) => doc.id), [2]);
  assert.equal(body.data.documents[0].file, null);

  assert.equal((await client.get('/api/houses/skrytyy-3')).status, 404);
  assert.equal((await client.get('/api/houses/testovaya-1!')).status, 400);
});

test('документы: разделы по умолчанию, фильтры по категории и дому', async () => {
  const all = await client.get('/api/documents');
  assert.equal(all.status, 200);
  // Документ дома в общий список отчётности не входит; порядок — по дате документа.
  assert.deepEqual(all.body.data.map((doc) => doc.id), [3, 1]);
  assert.equal(all.body.meta.total, 2);

  const byCategory = await client.get('/api/documents?category=otchety');
  assert.equal(byCategory.body.meta.total, 2);
  assert.equal(byCategory.body.data[0].category.slug, 'otchety');

  const byHouse = await client.get('/api/documents?house=testovaya-1');
  assert.equal(byHouse.body.meta.total, 1);
  assert.equal(byHouse.body.data[0].house_id, 1);

  assert.equal((await client.get('/api/documents?category=pustaya')).body.meta.total, 0);
  assert.equal((await client.get('/api/documents?category=net')).status, 404);
  assert.equal((await client.get('/api/documents?house=skrytyy-3')).status, 404);
});

test('категории документов: счётчики и пустая категория', async () => {
  const { status, body } = await client.get('/api/documents/categories');
  assert.equal(status, 200);
  const bySlug = Object.fromEntries(body.data.map((row) => [row.slug, row.documents_count]));
  assert.deepEqual(bySlug, { otchety: 2, pustaya: 0 });

  // Короткий алиас отдаёт то же самое.
  const alias = await client.get('/api/categories');
  assert.deepEqual(alias.body.data.map((row) => row.slug), body.data.map((row) => row.slug));
});

test('скачивание: файл отдаётся, отсутствующий и чужой путь — 404', async () => {
  const response = await client.raw('GET', '/api/documents/1/download');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /application\/pdf/);
  assert.match(response.headers.get('content-disposition'), /AMatrosova-4-HD\.pdf/);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');

  assert.equal((await client.get('/api/documents/2/download')).status, 404);
  // file_path = public/index.html: выход за пределы uploads запрещён.
  assert.equal((await client.get('/api/documents/3/download')).status, 404);
  assert.equal((await client.get('/api/documents/999/download')).status, 404);
  assert.equal((await client.get('/api/documents/abc/download')).status, 400);
});

test('страницы: только опубликованные', async () => {
  const list = await client.get('/api/pages');
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.data.map((row) => row.slug), ['about-test']);
  // В списке нет содержимого — оно подтягивается при открытии страницы.
  assert.equal(list.body.data[0].content, undefined);

  const detail = await client.get('/api/pages/about-test');
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.content, '<p>Содержимое страницы.</p>');

  assert.equal((await client.get('/api/pages/hidden-page')).status, 404);
  assert.equal((await client.get('/api/pages/net')).status, 404);
});

test('поиск: находит новости, страницы и дома', async () => {
  const news = await client.get('/api/search?q=новость');
  assert.equal(news.status, 200);
  assert.deepEqual(news.body.data.map((row) => row.type), ['news', 'news']);

  const pages = await client.get('/api/search?q=Содержимое');
  assert.deepEqual(pages.body.data.map((row) => row.type), ['page']);

  const houses = await client.get('/api/search?q=ул.%20Тестовая');
  assert.ok(houses.body.data.every((row) => row.type === 'house'));
  assert.equal(houses.body.data.length, 2);
  assert.equal(houses.body.data[0].url, '/house.html?slug=testovaya-1');

  // Процент — служебный символ LIKE, его нельзя превращать в «найти всё».
  const percent = await client.get('/api/search?q=%25%25');
  assert.equal(percent.status, 200);
  assert.equal(percent.body.data.length, 0);
});

test('поиск: границы длины запроса', async () => {
  assert.equal((await client.get('/api/search')).status, 400);
  assert.equal((await client.get('/api/search?q=н')).status, 400);
  assert.equal((await client.get('/api/search?q=' + 'я'.repeat(101))).status, 400);
});

test('настройки сайта: объект «ключ → значение»', async () => {
  const { status, body } = await client.get('/api/settings');
  assert.equal(status, 200);
  assert.equal(body.data.phone_main, '203 35 03');
  assert.equal(body.data.email, 'test@example.com');
});

test('неизвестный маршрут API и битый JSON', async () => {
  const missing = await client.get('/api/net-takogo-marshruta');
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error.code, 'not_found');

  const response = await client.raw('POST', '/api/appeals', {
    headers: { 'content-type': 'application/json' },
    body: '{"full_name": ',
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error.code, 'invalid_json');
});

test('статические страницы и 404 для сайта', async () => {
  const index = await client.get('/');
  assert.equal(index.status, 200);
  assert.match(index.headers.get('content-type'), /text\/html/);

  const missing = await client.get('/net-takoy-stranicy.html');
  assert.equal(missing.status, 404);
  assert.match(missing.headers.get('content-type'), /text\/html/);

  // Загруженные документы раздаются статикой.
  const file = await client.raw('GET', '/uploads/demo/documents/AMatrosova-4-HD.pdf');
  assert.equal(file.status, 200);
});
