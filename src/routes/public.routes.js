const express = require('express');

const news = require('../controllers/news.controller');
const houses = require('../controllers/houses.controller');
const documents = require('../controllers/documents.controller');
const pages = require('../controllers/pages.controller');
const search = require('../controllers/search.controller');
const settings = require('../controllers/settings.controller');
const appeals = require('../controllers/appeals.controller');

const router = express.Router();

// Статические сегменты объявляются раньше параметрических,
// иначе /news/tags попадёт в обработчик /news/:slug.
router.get('/news/tags', news.tags);
router.get('/news', news.list);
router.get('/news/:slug', news.detail);

router.get('/houses', houses.list);
router.get('/houses/:slug', houses.detail);

router.get('/documents/categories', documents.categories);
router.get('/documents', documents.list);
router.get('/documents/:id/download', documents.download);

// /api/categories — короткий алиас для фильтра на странице документов.
router.get('/categories', documents.categories);

router.get('/pages', pages.list);
router.get('/pages/:slug', pages.detail);

// Приём заявки с формы на сайте: открытый POST, защищён honeypot и лимитом.
router.post('/appeals', appeals.create);

router.get('/search', search.search);
router.get('/settings', settings.get);

module.exports = router;
