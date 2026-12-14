-- PobedaCMS — данные для тестов.
-- Применяется после database/schema.sql и полностью заменяет демо-данные:
-- тесты должны зависеть от известного набора строк, а не от seed.sql.

-- Пароль обоих пользователей — TestParol123. Второй отключён: проверяем,
-- что вход неактивного сотрудника не проходит.
INSERT INTO users (id, login, password_hash, role, is_active) VALUES
  (1, 'admin', '$2b$12$SmhPDdhcV/eFzLsPnlj8DO.3g.Te1XNLHMiIL1eJYkwCMXFxhJ/Ti', 'admin', 1),
  (2, 'disabled', '$2b$12$SmhPDdhcV/eFzLsPnlj8DO.3g.Te1XNLHMiIL1eJYkwCMXFxhJ/Ti', 'editor', 0);

INSERT INTO houses
  (id, slug, kind, name, city, street, house_number, year_built, floors, total_area,
   cadastral_number, photo_path, is_active, sort_order)
VALUES
  (1, 'testovaya-1', 'mkd', NULL, 'г. Пермь', 'ул. Тестовая', '1', 1990, '5-9', 1234.50,
   '59:01:0000000:1', 'uploads/houses/testovaya-1.jpg', 1, 1),
  (2, 'testovaya-2', 'building', 'БЦ «Тест»', 'г. Пермь', 'ул. Тестовая', '2', NULL, NULL, NULL,
   NULL, NULL, 1, 2),
  (3, 'skrytyy-3', 'mkd', NULL, 'г. Пермь', 'ул. Тестовая', '3', 2001, '1', 500.00,
   NULL, NULL, 0, 3);

INSERT INTO news (id, slug, title, excerpt, content, status, published_at) VALUES
  (1, 'pervaya-novost', 'Первая тестовая новость', 'Краткое описание первой новости',
   '<p>Текст первой новости.</p>', 'published', '2026-12-01 10:00:00'),
  (2, 'chernovik', 'Черновик', 'Черновик не должен попадать на сайт',
   '<p>Черновик.</p>', 'draft', NULL),
  (3, 'vtoraya-novost', 'Вторая тестовая новость', 'Краткое описание второй новости',
   '<p>Текст второй новости.</p><iframe src="https://www.youtube.com/embed/abc"></iframe>',
   'published', '2026-12-02 12:00:00');

INSERT INTO news_tags (id, name, slug) VALUES
  (1, 'благоустройство', 'blagoustroystvo'),
  -- Тег без новостей: в списке тегов он должен показываться с news_count = 0.
  (2, 'отключение', 'otklyuchenie');

INSERT INTO news_tag_links (news_id, tag_id) VALUES (1, 1), (3, 1);

INSERT INTO document_categories (id, name, slug, sort_order) VALUES
  (1, 'Отчёты', 'otchety', 1),
  (2, 'Пустая категория', 'pustaya', 2);

INSERT INTO documents (id, title, category_id, house_id, doc_date, sort_order,
                        file_path, file_name, mime_type, file_size)
VALUES
  (1, 'Отчёт за 2025 год', 1, NULL, '2026-01-15', 1,
   'uploads/demo/documents/AMatrosova-4-HD.pdf', 'AMatrosova-4-HD.pdf', 'application/pdf', 1024),
  (2, 'Документ дома без файла', NULL, 1, '2026-02-01', 1, NULL, NULL, NULL, NULL),
  -- Путь вне каталога uploads: отдача файла обязана отказать.
  (3, 'Документ с чужим путём', 1, NULL, '2026-03-01', 2,
   'public/index.html', 'index.html', 'text/html', 10);

INSERT INTO pages (id, slug, title, content, is_published, sort_order) VALUES
  (1, 'about-test', 'О тесте', '<p>Содержимое страницы.</p>', 1, 1),
  (2, 'hidden-page', 'Скрытая страница', '<p>Не опубликована.</p>', 0, 2);

INSERT INTO site_settings (setting_key, setting_value) VALUES
  ('phone_main', '203 35 03'),
  ('email', 'test@example.com');

INSERT INTO appeals (id, public_id, full_name, phone, house_id, address_text,
                     category, message, consent, status, processed_by, processed_at, created_at)
VALUES
  (1, 'PB-20261201-AAAA', 'Иванов Иван', '+7 900 111-11-11', 1, NULL,
   'plumbing', 'Протекает кран на кухне.', 1, 'new', NULL, NULL, '2026-12-01 09:00:00'),
  (2, 'PB-20261202-BBBB', 'Петрова Анна', '+7 900 222-22-22', NULL, 'г. Пермь, ул. Чужая, д. 5',
   'roof', 'Течёт крыша в подъезде.', 1, 'in_progress', 1, '2026-12-02 09:00:00',
   '2026-12-02 08:00:00'),
  (3, 'PB-20261203-CCCC', 'Сидоров Пётр', '+7 900 333-33-33', 2, NULL,
   'cleaning', 'Не убран подъезд.', 1, 'done', 1, '2026-12-03 12:00:00',
   '2026-12-03 10:00:00');

INSERT INTO appeal_status_history (appeal_id, status, comment, changed_by, changed_at) VALUES
  (1, 'new', 'Заявка получена через форму на сайте', NULL, '2026-12-01 09:00:00'),
  (2, 'new', 'Заявка получена через форму на сайте', NULL, '2026-12-02 08:00:00'),
  (2, 'in_progress', 'Передано подрядчику', 1, '2026-12-02 09:00:00'),
  (3, 'new', 'Заявка получена через форму на сайте', NULL, '2026-12-03 10:00:00'),
  (3, 'done', 'Работы выполнены', 1, '2026-12-03 12:00:00');
