const express = require('express');
const multer = require('multer');

const news = require('../controllers/admin/news.admin.controller');
const houses = require('../controllers/admin/houses.admin.controller');
const documents = require('../controllers/admin/documents.admin.controller');
const appeals = require('../controllers/admin/appeals.admin.controller');
const { requireAuth } = require('../middleware/auth');
const { csrfForUnsafe } = require('../middleware/csrf');
const { MAX_FILE_SIZE } = require('../services/upload.service');

const router = express.Router();

// Файлы принимаем в память: размер ограничен, а на диск попадает уже проверенный
// файл со сгенерированным именем (см. services/upload.service.js).
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
});

// Все админские маршруты требуют сессии, а изменяющие — ещё и CSRF-токена.
router.use(requireAuth, csrfForUnsafe);

router.get('/news', news.list);
router.post('/news', news.create);
router.get('/news/:id', news.detail);
router.put('/news/:id', news.update);
router.delete('/news/:id', news.remove);
router.post('/news/:id/publish', news.publish);

router.get('/houses', houses.list);
router.post('/houses', upload.single('photo'), houses.create);
router.get('/houses/:id', houses.detail);
router.put('/houses/:id', upload.single('photo'), houses.update);
router.delete('/houses/:id', houses.remove);

// categories объявлен раньше :id, иначе Express примет его за идентификатор.
router.get('/documents/categories', documents.categories);
router.get('/documents', documents.list);
router.post('/documents', upload.single('file'), documents.create);
router.get('/documents/:id', documents.detail);
router.put('/documents/:id', upload.single('file'), documents.update);
router.delete('/documents/:id', documents.remove);

// Заявки только читаются и меняют статус: создаёт их посетитель сайта.
router.get('/appeals', appeals.list);
router.get('/appeals/:id', appeals.detail);
router.patch('/appeals/:id/status', appeals.changeStatus);

module.exports = router;
