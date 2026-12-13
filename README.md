# PobedaCMS

Учебная практика: публичная часть сайта управляющей компании «Победа» (Пермь) и собственный бэкенд.

Демонстрационная версия. Настоящие персональные данные не используются, интеграции с личным кабинетом и оплатой нет.

## Стек

- Frontend: HTML5, CSS3, Vanilla JavaScript (MPA)
- Backend: Node.js, Express
- База данных: MySQL / MariaDB, драйвер `mysql2`
- Админка: SPA на чистом JavaScript

## Запуск

```bash
npm install
cp .env.example .env   # заполнить DB_PASSWORD и SESSION_SECRET
npm start
```

Приложение будет доступно на `http://localhost:3000`.

Проверка: `GET /api/health` возвращает `{ "data": { "status": "ok" } }`.

## База данных

Создание базы и пользователя (выполняется один раз, от root):

```sql
CREATE DATABASE pobeda CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'pobeda'@'localhost' IDENTIFIED BY 'пароль_из_.env';
GRANT ALL PRIVILEGES ON pobeda.* TO 'pobeda'@'localhost';
FLUSH PRIVILEGES;
```

Схема и демонстрационные данные:

```bash
mariadb -u pobeda -p pobeda < database/schema.sql   # 12 таблиц, пересоздаёт их
mariadb -u pobeda -p pobeda < database/seed.sql     # 23 дома, 71 новость, 144 документа
npm run db:check                                    # счётчики строк и проверка связей
```

`schema.sql` удаляет и создаёт таблицы заново, поэтому применять его к базе с реальными
данными нельзя.

### Демонстрационные данные

Содержимое перенесено с открытого сайта `pobeda-perm.ru`: дома, новости, документы,
информационные страницы, контакты. Заявки жильцов вымышлены.

- Изображения домов лежат в `public/assets/img/houses/` (сжаты до 1200 px).
- Документы — в `uploads/demo/documents/`, они закоммичены вместе с сидами, чтобы ссылки
  из интерфейса работали сразу после клонирования.
- Часть документов на исходном сайте недоступна (битые ссылки, файлы больше 600 КБ).
  Такие записи остаются в базе без файла — как и на оригинале.
- Файлы, загруженные через админку, попадают в `uploads/` и в репозиторий не коммитятся.

## API

Формат ответа: `{ "data": ..., "meta": ... }` при успехе и
`{ "error": { "code", "message", "fields" } }` при ошибке. Коды: 400, 401, 403, 404, 409, 413, 429, 500.
Текст ошибок и стектрейсы SQL наружу не отдаются.

| Метод и путь | Назначение |
|---|---|
| `GET /api/news?page&limit&tag` | Опубликованные новости с пагинацией и фильтром по тегу |
| `GET /api/news/:slug` | Новость целиком (по slug или числовому id) |
| `GET /api/news/tags` | Облако тегов |
| `GET /api/houses` | Дома в управлении |
| `GET /api/houses/:slug` | Дом с характеристиками и документами |
| `GET /api/documents?category&house&page` | Документы разделов или конкретного дома |
| `GET /api/documents/categories` | Категории документов (алиас — `/api/categories`) |
| `GET /api/documents/:id/download` | Скачивание файла |
| `GET /api/pages`, `GET /api/pages/:slug` | Информационные страницы |
| `GET /api/search?q=` | Поиск по новостям, страницам и домам |
| `GET /api/settings` | Контакты и реквизиты для шапки и подвала |
| `GET /api/health` | Состояние приложения и БД |

## Структура

```
public/     статические страницы, стили, скрипты, админка
  assets/   изображения (в т.ч. фото домов)
src/
  app.js    сборка Express-приложения
  server.js запуск сервера
  config/   конфигурация (БД, сессии, хранилище)
  routes/   маршруты
  controllers/ обработчики запросов
  services/ бизнес-логика
  repositories/ SQL-запросы
  middleware/ авторизация, CSRF, лимиты, загрузка файлов
  storage/  хранилище загруженных файлов
  utils/    вспомогательные функции
database/   schema.sql, seed.sql
uploads/    загруженные файлы; demo/ с демонстрационными документами закоммичен
scripts/    служебные скрипты (check-db.js, create-admin.js)
tests/      тесты на node:test
```

## Статус

- [x] Этап 1. Каркас проекта
- [x] Этап 2. База данных
- [x] Этап 3. REST API
- [x] Этап 4. Публичный фронтенд
- [ ] Этап 5. Админка
- [ ] Этап 6. Заявки жильцов
- [ ] Этап 7. Тесты
- [ ] Этап 8. Деплой
