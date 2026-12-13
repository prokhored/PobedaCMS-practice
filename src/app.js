const path = require('path');
const express = require('express');

const database = require('./config/database');
const publicRoutes = require('./routes/public.routes');
const { ApiError } = require('./utils/api-error');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

function createApp() {
  const app = express();

  app.disable('x-powered-by');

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

  app.use('/api', publicRoutes);

  app.use('/api', (req, res) => {
    res.status(404).json({
      error: { code: 'not_found', message: 'Маршрут API не найден' },
    });
  });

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
