const { query } = require('../config/database');

// Настройки сайта — простой справочник «ключ → значение» (контакты в шапке и подвале).
async function all() {
  const rows = await query('SELECT setting_key, setting_value FROM site_settings ORDER BY id');
  return Object.fromEntries(rows.map((row) => [row.setting_key, row.setting_value]));
}

module.exports = { all };
