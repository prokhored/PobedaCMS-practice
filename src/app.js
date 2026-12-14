const path = require('path');
const express = require('express');
const helmet = require('helmet');

const database = require('./config/database');
const { createSessionStore, createSessionMiddleware } = require('./config/session');
const { attachUser, requireAdminPage } = require('./middleware/auth');
const publicRoutes = require('./routes/public.routes');
const authRoutes = require('./routes/auth.routes');
const adminRoutes = require('./routes/admin.routes');
const { ApiError } = require('./utils/api-error');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');

function createApp() {
  const app = express();

  app.disable('x-powered-by');

  // За nginx: без этого req.ip и req.secure будут указывать на прокси.
  app.set('trust proxy', 1);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        // Текст новостей приходит из CMS и может содержать youtube-вставки.
        frameSrc: ['https://www.youtube.com', 'https://www.youtube-nocookie.com'],
        // blob: нужен для предпросмотра только что выбранного фото в админке.
        imgSrc: ["'self'", 'data:', 'blob:'],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
  }));

  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));

  app.get('/api/health', async (req, res) => {
    try {
      const db = await database.healthCheck();
      res.json({
        data: { status: 'ok', database: Boolean(db?.db), uptime: process.uptime() },
      });
    } catch {
      // База может быть перезапущена — для мониторинга это 503, а не 500.
      res.status(503).json({
        data: { status: 'degraded', database: false, uptime: process.uptime() },
      });
    }
  });

  // Store храним в приложении: при остановке сервера и в тестах его нужно закрыть,
  // иначе интервал очистки сессий держит процесс живым.
  const sessionStore = createSessionStore();
  app.locals.sessionStore = sessionStore;
  app.use(createSessionMiddleware(sessionStore));
  app.use(attachUser);

  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', publicRoutes);

  app.use('/api', (req, res) => {
    res.status(404).json({
      error: { code: 'not_found', message: 'Маршрут API не найден' },
    });
  });

  // Загруженные администратором фото и документы.
  app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d', fallthrough: true }));

  // Админку отдаём только после входа: без сессии — редирект на форму входа.
  app.get('/admin', requireAdminPage);
  app.get('/admin/', requireAdminPage);
  app.get('/admin/index.html', requireAdminPage);

  app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

  app.use((req, res) => {
    res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html'), (err) => {
      if (err) res.type('text/plain').send('Страница не найдена');
    });
  });

  // Единая точка обработки ошибок: клиенту уходят только статус, код и понятный текст.
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);

    if (err instanceof ApiError) {
      return res.status(err.status).json({
        error: { code: err.code, message: err.message, fields: err.fields },
      });
    }

    // Ошибки разбора тела запроса от body-parser приходят без status, но с type.
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({
        error: { code: 'invalid_json', message: 'Тело запроса не является корректным JSON' },
      });
    }

    // Ошибки multer: слишком большой файл и лишнее поле приходят с code.
    if (err.name === 'MulterError') {
      const tooLarge = err.code === 'LIMIT_FILE_SIZE';
      return res.status(tooLarge ? 413 : 400).json({
        error: {
          code: tooLarge ? 'payload_too_large' : 'upload_error',
          message: tooLarge ? 'Файл больше 10 МБ' : 'Не удалось принять файл',
        },
      });
    }

    if (err.type === 'entity.too.large') {
      return res.status(413).json({
        error: { code: 'payload_too_large', message: 'Слишком большой объём данных' },
      });
    }

    console.error('[error]', err);
    res.status(500).json({
      error: {
        code: 'internal_error',
        message: process.env.NODE_ENV === 'production'
          ? 'Внутренняя ошибка сервера'
          : err.message,
      },
    });
  });

  return app;
}

module.exports = { createApp };
