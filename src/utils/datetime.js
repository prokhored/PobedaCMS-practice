// Текущее локальное время в формате MySQL DATETIME.
// toISOString() отдаёт UTC, из-за чего дата публикации уезжала на часовой пояс.
function nowDateTime() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
  ].join('-') + ` ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

module.exports = { nowDateTime };
