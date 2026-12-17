// Проверка подключения к БД и наличия данных.
// Запуск: npm run db:check
require('dotenv').config({ quiet: true });

const db = require('../src/config/database');

const TABLES = [
  'users', 'houses', 'news', 'news_tags', 'news_tag_links',
  'document_categories', 'documents', 'pages', 'site_settings',
  'appeals', 'appeal_status_history', 'sessions',
];

async function main() {
  const info = await db.healthCheck();
  console.log(`Подключение: ${info.db} / ${info.version} / ${info.now}`);

  for (const table of TABLES) {
    const row = await db.queryOne(`SELECT COUNT(*) AS n FROM \`${table}\``);
    console.log(`  ${table.padEnd(24)} ${row.n}`);
  }

  const sample = await db.queryOne(`
    SELECT h.street, h.house_number, d.title, d.file_path
    FROM houses h JOIN documents d ON d.house_id = h.id
    WHERE d.file_path IS NOT NULL
    ORDER BY h.id, d.sort_order LIMIT 1`);
  console.log('Пример связи дом → документ:', sample);
}

main()
  .catch((err) => {
    console.error('Ошибка:', err.message);
    process.exitCode = 1;
  })
  .finally(() => db.closePool());
