const express = require('express');

const auth = require('../controllers/auth.controller');
const { csrfProtection } = require('../middleware/csrf');

const router = express.Router();

router.get('/csrf', auth.csrf);
router.post('/login', csrfProtection, auth.login);
router.post('/logout', csrfProtection, auth.logout);
router.get('/me', auth.me);

module.exports = router;
