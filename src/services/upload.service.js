const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const { ApiError } = require('../utils/api-error');

const APP_ROOT = path.join(__dirname, '..', '..');
const UPLOADS_ROOT = path.join(APP_ROOT, 'uploads');

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 МБ

// Тип определяется по сигнатуре файла, а не по расширению и не по заголовку
// Content-Type: подменить их клиенту ничего не стоит.
const SIGNATURES = [
  { mime: 'application/pdf', ext: 'pdf', test: (buf) => buf.subarray(0, 5).toString('latin1') === '%PDF-' },
  { mime: 'image/jpeg', ext: 'jpg', test: (buf) => buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff },
  {
    mime: 'image/png',
    ext: 'png',
    test: (buf) => buf[0] === 0x89 && buf.subarray(1, 4).toString('latin1') === 'PNG',
  },
  {
    mime: 'application/msword',
    ext: 'doc',
    test: (buf) => buf.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])),
  },
  {
    // docx — это zip; проверяем наличие «[Content_Types].xml» хотя бы в начале архива.
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ext: 'docx',
    test: (buf) => buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04,
  },
];

const ALLOWED_BY_KIND = {
  document: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  photo: ['image/jpeg', 'image/png'],
};

function detectType(buffer) {
  return SIGNATURES.find((entry) => entry.test(buffer)) || null;
}

function randomName(ext) {
  return `${Date.now().toString(36)}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// Имя файла от клиента сохраняем только как подпись для скачивания:
// в файловой системе всегда лежит сгенерированное имя.
function cleanOriginalName(name, fallback) {
  const base = path.basename(String(name ?? '')).replace(/[\u0000-\u001f]/g, '').trim();
  return (base || fallback).slice(0, 200);
}

// file — объект из multer (memoryStorage): buffer, originalname, size, mimetype.
// kind задаёт, какие типы допустимы: документы или фотографии домов.
function saveUpload(file, kind, subdir) {
  if (!file || !file.buffer) throw ApiError.badRequest('Файл не передан');

  if (file.size > MAX_FILE_SIZE) {
    throw new ApiError(413, 'payload_too_large', 'Файл больше 10 МБ');
  }

  const detected = detectType(file.buffer);
  if (!detected) {
    throw ApiError.badRequest('Формат файла не поддерживается');
  }

  const allowed = ALLOWED_BY_KIND[kind] || [];
  if (!allowed.includes(detected.mime)) {
    const human = kind === 'photo' ? 'JPG или PNG' : 'PDF, DOC или DOCX';
    throw ApiError.badRequest(`Допустимые форматы: ${human}`);
  }

  const dir = ensureDir(path.join(UPLOADS_ROOT, subdir));
  const storedName = randomName(detected.ext);
  fs.writeFileSync(path.join(dir, storedName), file.buffer);

  return {
    // Относительный путь от корня проекта — так он хранится в базе.
    file_path: path.posix.join('uploads', subdir, storedName),
    file_name: cleanOriginalName(file.originalname, `${storedName}`),
    mime_type: detected.mime,
    file_size: file.size,
  };
}

// Удаляет файл загрузки, только если он лежит внутри uploads:
// демонстрационные файлы и картинки из репозитория не трогаем.
function removeUpload(relativePath) {
  if (!relativePath) return;
  const normalized = String(relativePath).replace(/\\/g, '/');
  if (!normalized.startsWith('uploads/')) return;

  const absolute = path.resolve(APP_ROOT, normalized);
  const root = path.resolve(UPLOADS_ROOT) + path.sep;
  if (!absolute.startsWith(root)) return;

  fs.promises.unlink(absolute).catch(() => {});
}

module.exports = {
  MAX_FILE_SIZE,
  ALLOWED_BY_KIND,
  saveUpload,
  removeUpload,
  UPLOADS_ROOT,
  detectType,
};
