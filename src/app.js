const path = require('path');
const express = require('express');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

function createApp() {
  const app = express();

  app.disable('x-powered-by');

  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));

  app.get('/api/health', (req, res) => {
    res.json({ data: { status: 'ok', uptime: process.uptime() } });
  });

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

  app.use((err, req, res, next) => {
    console.error('[error]', err);
    if (res.headersSent) return next(err);
    res.status(err.status || 500).json({
      error: {
        code: err.code || 'internal_error',
        message: process.env.NODE_ENV === 'production'
          ? 'Внутренняя ошибка сервера'
          : err.message,
      },
    });
  });

  return app;
}

module.exports = { createApp };
