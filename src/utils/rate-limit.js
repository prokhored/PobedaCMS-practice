// Простой ограничитель попыток в памяти процесса. Для одного сервера этого
// достаточно; при нескольких процессах счётчики нужно держать в Redis или БД.
const buckets = new Map();
let lastCleanup = Date.now();

function cleanup(now, windowMs) {
  // Чистим устаревшие записи не чаще раза в минуту, чтобы Map не рос бесконечно.
  if (now - lastCleanup < 60 * 1000) return;
  lastCleanup = now;
  for (const [key, entry] of buckets) {
    if (entry.resetAt <= now) buckets.delete(key);
  }
}

function createLimiter({ windowMs, max }) {
  return {
    // Возвращает остаток попыток: 0 значит, что лимит исчерпан.
    remaining(key) {
      const now = Date.now();
      cleanup(now, windowMs);
      const entry = buckets.get(key);
      if (!entry || entry.resetAt <= now) return max;
      return Math.max(0, max - entry.count);
    },

    hit(key) {
      const now = Date.now();
      cleanup(now, windowMs);
      let entry = buckets.get(key);
      if (!entry || entry.resetAt <= now) {
        entry = { count: 0, resetAt: now + windowMs };
        buckets.set(key, entry);
      }
      entry.count += 1;
      return max - entry.count;
    },

    reset(key) {
      buckets.delete(key);
    },

    retryAfter(key) {
      const entry = buckets.get(key);
      if (!entry) return 0;
      return Math.max(0, Math.ceil((entry.resetAt - Date.now()) / 1000));
    },
  };
}

function clientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

// Тестам нужно начинать с чистых счётчиков.
function clearAll() {
  buckets.clear();
}

module.exports = { createLimiter, clientIp, clearAll };
