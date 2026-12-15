// Личный кабинет: форма входа и регистрации на publics части.
// Получает CSRF-токен, отправляет на /api/auth/login и /api/auth/register.
(function () {
  'use strict';

  const API_ROOT = '/api';
  let csrfToken = '';

  async function fetchCsrf() {
    try {
      const response = await fetch(new URL(API_ROOT + '/auth/csrf', window.location.origin), {
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
      });
      const payload = await response.json().catch(() => ({}));
      csrfToken = payload.csrfToken || payload.csrf_token || payload.data?.csrf_token || '';
    } catch {
      // токен получится позже — сервер вернёт ошибку CSRF при отправке
    }
  }

  async function request(method, path, body) {
    const url = new URL(API_ROOT + path, window.location.origin);
    const headers = { Accept: 'application/json' };
    let requestBody;
    if (body) {
      headers['Content-Type'] = 'application/json';
      requestBody = JSON.stringify(body);
    }
    if (method !== 'GET' && method !== 'HEAD' && csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }
    let response;
    try {
      response = await fetch(url, { method, headers, body: requestBody, credentials: 'same-origin' });
    } catch {
      return showMessage('Не удалось связаться с сервером. Попробуйте позже.', true);
    }
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const error = payload && payload.error;
      return showMessage((error && error.message) || 'Ошибка ' + response.status, true);
    }
    return payload;
  }

  function showMessage(text, isError) {
    const box = document.createElement('div');
    box.className = 'form-message' + (isError ? ' error' : '');
    box.textContent = text;
    const container = document.getElementById('content');
    const old = container.querySelector('.form-message');
    if (old) old.remove();
    container.insertBefore(box, container.firstChild);
  }

  function setBusy(button, busy) {
    button.disabled = busy;
    button.textContent = busy ? 'Подождите…' : button.dataset.label;
  }

  function initForm(formId, path, redirect) {
    const form = document.getElementById(formId);
    if (!form) return;
    const errorBox = document.getElementById(formId + '-error');
    const button = form.querySelector('button[type="submit"]');
    if (button) button.dataset.label = button.textContent;

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (errorBox) { errorBox.hidden = true; }
      const login = form.login.value.trim();
      const password = form.password.value;
      if (!login || !password) {
        if (errorBox) {
          errorBox.textContent = 'Заполните логин и пароль.';
          errorBox.hidden = false;
        }
        return;
      }
      setBusy(button, true);
      const result = await request('POST', path, { login, password });
      setBusy(button, false);
      const data = result && result.data ? result.data : result;
      if (data && data.csrf_token) {
        csrfToken = data.csrf_token;
      }
      if (data && data.redirect) {
        window.location.replace(data.redirect);
      } else if (data) {
        showMessage('Готово.', false);
      } else {
        if (errorBox) {
          errorBox.textContent = 'Не удалось. Попробуйте ещё раз.';
          errorBox.hidden = false;
        }
      }
    });
  }

  async function showSession() {
    let user;
    try {
      const response = await fetch(new URL(API_ROOT + '/auth/me', window.location.origin), {
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
      });
      if (!response.ok) return;
      const payload = await response.json();
      user = payload.data && payload.data.user;
    } catch {
      return;
    }
    if (!user) return;

    const link = document.querySelector('#logged-as a');
    if (link) link.textContent = user.login;

    const card = document.querySelector('.login-card');
    if (!card) return;
    card.textContent = '';

    const title = document.createElement('h2');
    title.textContent = 'Вы вошли';
    const text = document.createElement('p');
    text.textContent = 'Логин: ' + user.login;
    const logout = document.createElement('button');
    logout.type = 'button';
    logout.className = 'button';
    logout.textContent = 'Выйти';
    logout.addEventListener('click', async () => {
      const result = await request('POST', '/auth/logout', {});
      if (result) window.location.replace('/personal.html');
    });

    card.append(title, text, logout);
  }

  fetchCsrf().then(() => {
    initForm('login-form', '/auth/login', '/');
    initForm('register-form', '/auth/register', '/');
    showSession();
  });

  // переключение вкладок
  const tabs = document.querySelectorAll('.tab-link');
  tabs.forEach((tab) => {
    tab.addEventListener('click', (event) => {
      event.preventDefault();
      tabs.forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      const href = tab.getAttribute('href');
      if (href) {
        const panelId = href.slice(1);
        const panel = document.getElementById(panelId);
        if (panel) panel.classList.add('active');
      }
    });
  });
})();
