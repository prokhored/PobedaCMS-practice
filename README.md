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

## Админка

Панель управления: `http://localhost:3000/admin/`. Без активной сессии адрес
перенаправляет на `/admin/login.html`.

Первый администратор создаётся отдельной командой (в сидах пользователей нет):

```bash
ADMIN_LOGIN=admin ADMIN_PASSWORD='надёжный-пароль' npm run create-admin
```

Без переменных окружения команда спросит логин и пароль в терминале —
ввод пароля не отображается. Повторный запуск с тем же логином меняет пароль.

Внутри: новости, дома с фотографиями и документами, документы отчётности.
Сессия живёт 8 часов (скользящая), хранится в таблице `sessions` MySQL.
Все изменяющие запросы требуют CSRF-токена; 5 неверных попыток входа
за 15 минут блокируют вход с этого IP.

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

Авторизация:

| Метод и путь | Назначение |
|---|---|
| `GET /api/auth/csrf` | Выдать CSRF-токен (создаёт сессию) |
| `POST /api/auth/login` | Вход; тело `{login, password}`, заголовок `X-CSRF-Token` |
| `GET /api/auth/me` | Текущий пользователь и токен для форм |
| `POST /api/auth/logout` | Выход и удаление сессии |

Админские маршруты (нужна сессия, для изменения — токен в `X-CSRF-Token`):

| Метод и путь | Назначение |
|---|---|
| `GET /api/admin/news` | Все новости: `status`, `q`, пагинация |
| `POST /api/admin/news` | Создать новость |
| `GET /api/admin/news/:id` | Новость для формы |
| `PUT /api/admin/news/:id` | Сохранить изменения |
| `DELETE /api/admin/news/:id` | Удалить новость |
| `POST /api/admin/news/:id/publish` | Опубликовать |
| `GET /api/admin/houses` | Все дома: `q`, `active`, пагинация |
| `POST /api/admin/houses` | Создать дом (multipart, поле `photo`) |
| `GET /api/admin/houses/:id` | Дом для формы |
| `PUT /api/admin/houses/:id` | Сохранить изменения (multipart) |
| `DELETE /api/admin/houses/:id` | Удалить дом без документов |
| `GET /api/admin/documents/categories` | Разделы документов |
| `GET /api/admin/documents` | Все документы: `q`, `category_id`, `house_id` |
| `POST /api/admin/documents` | Создать документ (multipart, поле `file`) |
| `GET /api/admin/documents/:id` | Документ для формы |
| `PUT /api/admin/documents/:id` | Сохранить изменения (multipart) |
| `DELETE /api/admin/documents/:id` | Удалить документ и его файл |

Загрузки принимаются в память (до 10 МБ), тип проверяется по сигнатуре файла:
`pdf`, `doc`, `docx` для документов и `jpg`, `png` для фотографий домов.
Файлы сохраняются в `uploads/` со сгенерированными именами.

## Структура

```
public/     статические страницы, стили, скрипты, админка
  assets/   изображения (в т.ч. фото домов)
src/
  app.js    сборка Express-приложения
  server.js запуск сервера
  config/   конфигурация (БД, сессии, bcrypt)
  routes/   маршруты (публичные, авторизация, админские)
  controllers/ обработчики запросов, admin/ — для панели
  services/ бизнес-логика и загрузка файлов
  repositories/ SQL-запросы
  middleware/ авторизация и CSRF
  utils/    проверка полей, slug, лимиты, даты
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
- [x] Этап 5. Админка
- [ ] Этап 6. Заявки жильцов
- [ ] Этап 7. Тесты
- [ ] Этап 8. Деплой
