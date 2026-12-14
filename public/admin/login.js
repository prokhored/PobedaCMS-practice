// Форма входа и регистрации: переключение вкладок, CSRF-токен, отправка.
// После успешного входа админ уходит в админку, остальные — в личный кабинет.
(function () {
  'use strict';

  const { api, qs } = window.Admin;

  const loginForm = qs('#login-form');
  const registerForm = qs('#register-form');
  const loginError = qs('#login-error');
  const registerError = qs('#register-error');
  const loginSubmit = qs('#login-submit');
  const registerSubmit = qs('#register-submit');

  function showError(box, message) {
    box.textContent = message;
    box.hidden = false;
  }

  function hideError(box) {
    box.hidden = true;
  }

  function setBusy(button, busy, label) {
    button.disabled = busy;
    button.textContent = busy ? 'Подождите…' : label;
  }

  async function bootstrap() {
    try {
      const { data } = await api.get('/auth/csrf');
      api.setToken(data.csrf_token);
    } catch {
      showError(loginError, 'Сервер недоступен. Попробуйте обновить страницу.');
      showError(registerError, 'Сервер недоступен. Попробуйте обновить страницу.');
      return;
    }

    try {
      await api.get('/auth/me');
      window.location.replace('/admin/index.html');
    } catch {
      // форма нужна
    }
  }

  // переключение вкладок
  qs('.tabs').addEventListener('click', (event) => {
    const link = event.target.closest('.tab-link');
    if (!link) return;
    event.preventDefault();

    qs('.tabs .tab-link.active').classList.remove('active');
    link.classList.add('active');

    qs('.tab-panel.active').classList.remove('active');
    qs(link.getAttribute('href')).classList.add('active');
  });

  async function handleSubmit(event, form, errorBox, submitButton, path, successRedirect) {
    event.preventDefault();
    hideError(errorBox);

    const login = form.login.value.trim();
    const password = form.password.value;

    if (!login || !password) {
      showError(errorBox, 'Заполните логин и пароль.');
      return;
    }

    setBusy(submitButton, true, submitButton.textContent);
    try {
      const { data } = await api.post(path, { login, password });
      api.setToken(data.csrf_token);
      window.location.replace(data.redirect || successRedirect);
    } catch (error) {
      if (error.code === 'too_many_requests') {
        showError(errorBox, error.message);
      } else if (error.status === 0) {
        showError(errorBox, error.message);
      } else {
        showError(errorBox, error.message || 'Неверный логин или пароль.');
      }
      setBusy(submitButton, false, submitButton.textContent);
      form.password.focus();
      form.password.select();
    }
  }

  loginForm.addEventListener('submit', (event) => {
    handleSubmit(event, loginForm, loginError, loginSubmit, '/auth/login', '/admin/index.html');
  });

  registerForm.addEventListener('submit', (event) => {
    handleSubmit(event, registerForm, registerError, registerSubmit, '/auth/register', '/personal.html');
  });

  bootstrap();
})();
