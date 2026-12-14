require('dotenv').config({ quiet: true });

const { createApp } = require('./app');
const database = require('./config/database');

const port = Number(process.env.PORT) || 3000;
const app = createApp();

const server = app.listen(port, () => {
  console.log(`PobedaCMS запущен: http://localhost:${port}`);
});

function shutdown(signal) {
  console.log(`${signal}: останавливаю сервер`);
  server.close(async () => {
    try {
      await app.locals.sessionStore?.close();
      await database.closePool();
    } finally {
      process.exit(0);
    }
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
