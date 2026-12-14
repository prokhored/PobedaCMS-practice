const { ApiError } = require('./api-error');

// Небольшой набор проверок для админских форм и заявок. Все ошибки собираются
// в fields, чтобы фронтенд мог подсветить конкретное поле.
function collect() {
  const fields = {};
  return {
    fields,
    add(name, message) {
      if (!fields[name]) fields[name] = message;
    },
    throwIfAny(message = 'Проверьте заполнение полей') {
      if (Object.keys(fields).length) throw ApiError.validation(fields, message);
    },
  };
}

function requiredString(value, { label, min = 1, max = 255 }, errors, name) {
  const text = String(value ?? '').trim();
  if (!text) {
    errors.add(name, `${label}: поле обязательно`);
    return '';
  }
  if (text.length < min) {
    errors.add(name, `${label}: минимум ${min} символов`);
    return text;
  }
  if (text.length > max) {
    errors.add(name, `${label}: не больше ${max} символов`);
    return text.slice(0, max);
  }
  return text;
}

function optionalString(value, { label, max = 255 }, errors, name) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  if (text.length > max) {
    errors.add(name, `${label}: не больше ${max} символов`);
    return text.slice(0, max);
  }
  return text;
}

function oneOf(value, allowed, { label }, errors, name, fallback = null) {
  const text = String(value ?? '').trim();
  if (!text) return fallback;
  if (!allowed.includes(text)) {
    errors.add(name, `${label}: недопустимое значение`);
    return fallback;
  }
  return text;
}

function integerOrNull(value, { label, min = 0, max = Number.MAX_SAFE_INTEGER }, errors, name) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number.parseInt(value, 10);
  if (!Number.isInteger(number) || number < min || number > max) {
    errors.add(name, `${label}: нужно целое число от ${min} до ${max}`);
    return null;
  }
  return number;
}

function decimalOrNull(value, { label }, errors, name) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(number) || number < 0 || number > 99999999) {
    errors.add(name, `${label}: нужно неотрицательное число`);
    return null;
  }
  return Math.round(number * 100) / 100;
}

// Date молча переносит 31 февраля на март, поэтому после разбора сверяем
// компоненты обратно: так отсекаются несуществующие даты и часы «25:00».
function isRealDateTime(year, month, day, hours, minutes, seconds) {
  const probe = new Date(`${year}-${month}-${day}T${hours}:${minutes}:${seconds}`);
  return !Number.isNaN(probe.getTime())
    && probe.getFullYear() === Number(year)
    && probe.getMonth() + 1 === Number(month)
    && probe.getDate() === Number(day)
    && probe.getHours() === Number(hours)
    && probe.getMinutes() === Number(minutes)
    && probe.getSeconds() === Number(seconds);
}

// Принимаем и «2026-12-14T09:30», и «2026-12-14 09:30», и пустую строку.
// Возвращаем строку для MySQL в локальном времени или null.
function dateTimeOrNull(value, { label }, errors, name) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!match) {
    errors.add(name, `${label}: укажите дату в формате ГГГГ-ММ-ДД ЧЧ:ММ`);
    return null;
  }
  const [, year, month, day, hours = '00', minutes = '00', seconds = '00'] = match;
  if (!isRealDateTime(year, month, day, hours, minutes, seconds)) {
    errors.add(name, `${label}: такой даты не существует`);
    return null;
  }
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

function dateOrNull(value, { label }, errors, name) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    errors.add(name, `${label}: укажите дату в формате ГГГГ-ММ-ДД`);
    return null;
  }
  const [year, month, day] = text.split('-');
  if (!isRealDateTime(year, month, day, '00', '00', '00')) {
    errors.add(name, `${label}: такой даты не существует`);
    return null;
  }
  return text;
}

function boolean(value) {
  return value === true || value === 'true' || value === 1 || value === '1' || value === 'on';
}

module.exports = {
  collect,
  requiredString,
  optionalString,
  oneOf,
  integerOrNull,
  decimalOrNull,
  dateTimeOrNull,
  dateOrNull,
  boolean,
};
