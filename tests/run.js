// Полный прогон тестов. Отдельной тестовой базы нет (у пользователя pobeda права
// только на свою схему), поэтому тесты пересоздают таблицы в рабочей базе.
// После прогона — и при падении тоже — возвращаем демо-данные из seed.sql.
require('dotenv').config({ quiet: true });

const { spawn } = require('child_process');
const path = require('path');

const { restoreDemoData, snapshotUsers, restoreUsers } = require('./support/db');

const ROOT = path.join(__dirname, '..');

// Файлы идут по очереди: параллельные наборы мешали бы друг другу в одной базе.
function runTests() {
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      ['--test', '--test-concurrency=1', 'tests/'],
      { cwd: ROOT, stdio: 'inherit' },
    );
    child.on('close', (code) => resolve(code ?? 1));
  });
}

(async () => {
  let code = 1;
  const users = await snapshotUsers();
  try {
    code = await runTests();
  } finally {
    try {
      await restoreDemoData();
      await restoreUsers(users);
      const note = users.length ? `, сотрудники: ${users.length}` : '';
      console.log(`\nДемо-данные восстановлены (database/seed.sql${note}).`);
    } catch (error) {
      console.error('\nНе удалось восстановить демо-данные:', error.message);
      code = 1;
    }
  }
  process.exitCode = code;
})();
