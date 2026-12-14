require('dotenv').config({ quiet: true });

const readline = require('readline');
const bcrypt = require('bcrypt');

const { query, queryOne, closePool } = require('../src/config/database');
const { BCRYPT_COST } = require('../src/config/security');

const MIN_PASSWORD = 8;

function fail(message) {
  console.error(`Ошибка: ${message}`);
  process.exit(1);
}

// Пароль не должен светиться в терминале и в истории команд.
function askHidden(question) {
  return new Promise((resolve) => {
    if (!process.stdin.isTTY) {
      // Без TTY (например, в CI) скрыть ввод нельзя — читаем строку как есть.
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      rl.question(question, (answer) => {
        rl.close();
        resolve(answer.trim());
      });
      return;
    }

    process.stdout.write(question);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    let value = '';

    const onData = (chunk) => {
      if (chunk === '\r' || chunk === '\n' || chunk === '\u0004') {
        process.stdin.setRawMode(false);
        process.stdin.pause();
        process.stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(value);
        return;
      }
      if (chunk === '\u0003') {
        process.stdin.setRawMode(false);
        process.stdout.write('\n');
        process.exit(130);
      }
      if (chunk === '\u007f' || chunk === '\b') {
        value = value.slice(0, -1);
        return;
      }
      value += chunk;
    };

    process.stdin.on('data', onData);
  });
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(question, (answer) => {
    rl.close();
    resolve(answer.trim());
  }));
}

async function readCredentials() {
  let login = String(process.env.ADMIN_LOGIN || '').trim();
  let password = String(process.env.ADMIN_PASSWORD || '');

  const interactive = process.stdin.isTTY && process.stdout.isTTY;

  if (!login) {
    if (!interactive) fail('задайте ADMIN_LOGIN в окружении или запустите команду из терминала');
    login = await ask('Логин администратора: ');
  }
  if (!password) {
    if (!interactive) fail('задайте ADMIN_PASSWORD в окружении или запустите команду из терминала');
    password = await askHidden('Пароль администратора: ');
    const repeat = await askHidden('Повторите пароль: ');
    if (password !== repeat) fail('пароли не совпадают');
  }

  if (login.length < 3 || login.length > 64) fail('логин должен быть от 3 до 64 символов');
  if (password.length < MIN_PASSWORD || password.length > 200) {
    fail(`пароль должен быть от ${MIN_PASSWORD} до 200 символов`);
  }

  return { login, password };
}

async function main() {
  const { login, password } = await readCredentials();

  const existing = await queryOne('SELECT id FROM users WHERE login = ?', [login]);
  const hash = await bcrypt.hash(password, BCRYPT_COST);

  if (existing) {
    await query(
      "UPDATE users SET password_hash = ?, role = 'admin', is_active = 1 WHERE id = ?",
      [hash, existing.id],
    );
    console.log(`Пароль пользователя «${login}» обновлён.`);
  } else {
    await query(
      "INSERT INTO users (login, password_hash, role) VALUES (?, ?, 'admin')",
      [login, hash],
    );
    console.log(`Администратор «${login}» создан.`);
  }

  await closePool();
}

main().catch(async (error) => {
  console.error('Ошибка:', error.message);
  await closePool().catch(() => {});
  process.exit(1);
});
