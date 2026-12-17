const crypto = require('crypto');

const appealsRepo = require('../repositories/appeals.repository');
const housesRepo = require('../repositories/houses.repository');
const { ApiError } = require('../utils/api-error');
const { createLimiter, clientIp } = require('../utils/rate-limit');
const v = require('../utils/validate');

const CATEGORIES = ['plumbing', 'electric', 'roof', 'cleaning', 'other'];

// Символы без похожих друг на друга: номер диктуют по телефону,
// поэтому 0/O и 1/I/L из алфавита убраны.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

// Заявки принимаем не чаще трёх за десять минут с одного адреса.
const appealsLimiter = createLimiter({ windowMs: 10 * 60 * 1000, max: 3 });

function readPayload(body) {
  const errors = v.collect();

  const fullName = v.requiredString(body.full_name, { label: 'ФИО', min: 2, max: 120 }, errors, 'full_name');
  // Отсекаем строки из ссылок и цифр: имя человека содержит буквы.
  if (fullName && !/[A-Za-zА-Яа-яЁё]{2}/.test(fullName)) {
    errors.add('full_name', 'ФИО: укажите имя');
  }

  const phone = v.requiredString(body.phone, { label: 'Телефон', min: 5, max: 32 }, errors, 'phone');
  if (phone) {
    if (!/^[\d+()\s-]+$/.test(phone)) {
      errors.add('phone', 'Телефон: допустимы цифры, пробелы, скобки, дефис и +');
    } else if (phone.replace(/\D/g, '').length < 10) {
      errors.add('phone', 'Телефон: не хватает цифр');
    }
  }

  const category = v.oneOf(body.category, CATEGORIES, { label: 'Категория' }, errors, 'category', 'other');
  const message = v.requiredString(body.message, { label: 'Описание проблемы', min: 10, max: 4000 }, errors, 'message');

  const houseId = v.integerOrNull(body.house_id, { label: 'Дом', min: 1 }, errors, 'house_id');
  const addressText = v.optionalString(body.address_text, { label: 'Адрес', max: 255 }, errors, 'address_text');
  const scheduledAt = v.dateTimeOrNull(body.scheduled_at, { label: 'Желаемая дата и время приезда мастера' }, errors, 'scheduled_at');

  // Адрес нужен хоть в каком-то виде: дом из списка или свободный текст.
  if (!houseId && !addressText) {
    errors.add('address_text', 'Укажите дом из списка или адрес');
  }

  // Законный интерес на обработку данных без согласия не работает:
  // без отметки заявку не принимаем.
  if (!v.boolean(body.consent)) {
    errors.add('consent', 'Нужно согласие на обработку персональных данных');
  }

  errors.throwIfAny();

  return {
    full_name: fullName,
    phone,
    category,
    message,
    house_id: houseId,
    address_text: addressText,
    scheduled_at: scheduledAt,
    // Проверка выше гарантирует согласие, поэтому здесь всегда 1.
    consent: 1,
  };
}

// Номер обращения: PB-ГГГГММДД-XXXX. Дата — местная, чтобы совпадала
// с датой создания записи в базе.
function buildPublicId(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  let code = '';
  for (let index = 0; index < 4; index += 1) {
    code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  }
  return `PB-${year}${month}${day}-${code}`;
}

async function uniquePublicId() {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const candidate = buildPublicId();
    if (!(await appealsRepo.publicIdExists(candidate))) return candidate;
  }
  // 32^4 вариантов на день — сюда можно попасть только при поломке генератора.
  throw new Error('Не удалось сгенерировать номер обращения');
}

async function create(req, res) {
  // Honeypot: поле скрыто стилями, человек его не видит и не заполнит.
  // Ботам отвечаем ошибкой без подробностей, чтобы они не подстроились.
  if (String(req.body.company ?? '').trim()) {
    console.warn('Заявка отклонена honeypot-полем, ip:', clientIp(req));
    throw ApiError.badRequest('Не удалось отправить заявку. Обновите страницу и попробуйте снова.');
  }

  const data = readPayload(req.body);

  if (data.house_id) {
    const house = await housesRepo.findById(data.house_id);
    if (!house || !house.is_active) {
      throw ApiError.validation({ house_id: 'Дом не найден. Выберите адрес из списка или укажите его вручную.' });
    }
  }

  const key = clientIp(req);
  if (appealsLimiter.remaining(key) <= 0) {
    const retryAfter = Math.max(1, appealsLimiter.retryAfter(key));
    res.set('Retry-After', String(retryAfter));
    throw new ApiError(
      429,
      'too_many_requests',
      `Слишком много заявок с одного адреса. Повторите через ${Math.ceil(retryAfter / 60)} мин.`,
    );
  }

  data.public_id = await uniquePublicId();
  data.source_ip = key;
  data.user_agent = String(req.get('user-agent') || '').slice(0, 255) || null;

  const id = await appealsRepo.create(data);
  appealsLimiter.hit(key);

  // Первая запись истории: заявка принята системой.
  await appealsRepo.addHistory({
    appealId: id,
    status: 'new',
    comment: 'Заявка получена через форму на сайте',
    changedBy: null,
  });

  res.status(201).json({
    data: {
      public_id: data.public_id,
      status: 'new',
      created_at: new Date().toISOString(),
    },
  });
}

module.exports = { create, CATEGORIES };
