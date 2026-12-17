const settingsRepo = require('../repositories/settings.repository');

// Контакты и реквизиты для шапки и подвала: правятся в админке, а не в HTML.
async function get(req, res) {
  res.json({ data: await settingsRepo.all() });
}

module.exports = { get };
