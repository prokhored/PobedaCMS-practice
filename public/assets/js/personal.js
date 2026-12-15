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

  class RequestError extends Error {
    constructor(message, fields) {
      super(message);
      this.fields = fields;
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
      throw new RequestError('Не удалось связаться с сервером. Попробуйте позже.');
    }
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const error = (payload && payload.error) || {};
      const message = typeof error === 'string' ? error : error.message;
      throw new RequestError(message || 'Ошибка ' + response.status, error.fields);
    }
    return payload;
  }

  function showErrors(box, error) {
    box.textContent = '';
    const fields = error.fields && Object.values(error.fields).length ? error.fields : null;
    if (fields) {
      const title = document.createElement('div');
      title.textContent = 'Проверьте заполнение полей:';
      const list = document.createElement('ul');
      Object.values(fields).forEach((text) => {
        const item = document.createElement('li');
        item.textContent = text;
        list.appendChild(item);
      });
      box.append(title, list);
    } else {
      box.textContent = error.message || 'Не удалось. Попробуйте ещё раз.';
    }
    box.hidden = false;
  }

  function setBusy(button, busy) {
    button.disabled = busy;
    button.textContent = busy ? 'Подождите…' : button.dataset.label;
  }

  function initForm(formId, path) {
    const form = document.getElementById(formId);
    if (!form) return;
    const errorBox = document.getElementById(formId.replace('-form', '-error'));
    const button = form.querySelector('button[type="submit"]');
    if (button) button.dataset.label = button.textContent;

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (errorBox) errorBox.hidden = true;
      const login = form.login.value.trim();
      const password = form.password.value;
      if (!login || !password) {
        showErrors(errorBox, { fields: {
          ...(login ? {} : { login: 'Укажите логин' }),
          ...(password ? {} : { password: 'Укажите пароль' }),
        } });
        return;
      }
      const body = {};
      new FormData(form).forEach((value, key) => {
        body[key] = String(value).trim();
      });
      body.password = password;
      setBusy(button, true);
      try {
        const result = await request('POST', path, body);
        const data = result.data || result;
        if (data.csrf_token) csrfToken = data.csrf_token;
        window.location.replace(data.redirect || '/profile.html');
      } catch (error) {
        setBusy(button, false);
        showErrors(errorBox, error);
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
    const errorBox = document.createElement('p');
    errorBox.className = 'form-message error';
    errorBox.hidden = true;
    logout.addEventListener('click', async () => {
      try {
        await request('POST', '/auth/logout', {});
        window.location.replace('/personal.html');
      } catch (error) {
        showErrors(errorBox, error);
      }
    });

    card.append(title, text, logout, errorBox);
  }

  fetchCsrf().then(() => {
    initForm('login-form', '/auth/login');
    initForm('register-form', '/auth/register');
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
