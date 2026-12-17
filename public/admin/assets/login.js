// Форма входа: получает CSRF-токен, проверяет, не авторизован ли уже пользователь,
// и отправляет логин с паролем. Сессия хранится в HttpOnly-cookie.
(function () {
  'use strict';

  const { api, qs } = window.Admin;

  const form = qs('#login-form');
  const errorBox = qs('#login-error');
  const submitButton = qs('#login-submit');

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  function hideError() {
    errorBox.hidden = true;
  }

  function setBusy(busy) {
    submitButton.disabled = busy;
    submitButton.textContent = busy ? 'Проверяем…' : 'Войти';
  }

  async function bootstrap() {
    try {
      const { data } = await api.get('/auth/csrf');
      api.setToken(data.csrf_token);
    } catch {
      showError('Сервер недоступен. Попробуйте обновить страницу.');
      return;
    }

    // Если сессия ещё жива, форма входа не нужна.
    try {
      await api.get('/auth/me');
      window.location.replace('/admin/index.html');
    } catch {
      // 401 — обычное состояние для этой страницы.
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideError();

    const login = form.login.value.trim();
    const password = form.password.value;

    if (!login || !password) {
      showError('Заполните логин и пароль.');
      return;
    }

    setBusy(true);
    try {
      const { data } = await api.post('/auth/login', { login, password });
      api.setToken(data.csrf_token);
      window.location.replace('/admin/index.html');
    } catch (error) {
      if (error.code === 'too_many_requests') {
        showError(error.message);
      } else if (error.status === 0) {
        showError(error.message);
      } else {
        showError('Неверный логин или пароль.');
      }
      setBusy(false);
      form.password.focus();
      form.password.select();
    }
  });

  bootstrap();
})();
