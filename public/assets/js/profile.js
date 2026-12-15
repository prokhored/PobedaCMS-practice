// Страница профиля пользователя.
(function () {
  'use strict';

  const loadingBox = document.getElementById('profile-loading');
  const profileContainer = document.getElementById('profile-container');
  const profileError = document.getElementById('profile-error');
  const logoutBtn = document.getElementById('profile-logout');

  let csrfToken = '';

  async function fetchCsrf() {
    try {
      const response = await fetch('/api/auth/csrf', {
        credentials: 'same-origin',
      });
      const body = await response.json().catch(() => null);
      csrfToken = body?.data?.csrf_token || '';
    } catch {
      // ошибка при получении — попытаемся отправить без токена
    }
  }

  async function loadProfile() {
    try {
      const response = await fetch('/api/auth/me', {
        credentials: 'same-origin',
      });
      const body = await response.json().catch(() => null);

      if (!response.ok || !body?.data?.user) {
        showError();
        return;
      }

      const user = body.data.user;
      
      // Заполняем данные профиля
      const roleText = {
        admin: 'Администратор',
        editor: 'Редактор',
      }[user.role] || user.role;

      document.getElementById('profile-login').textContent = user.login;
      document.getElementById('profile-role').textContent = roleText;
      document.getElementById('profile-first-name').textContent = user.first_name || '—';
      document.getElementById('profile-last-name').textContent = user.last_name || '—';
      document.getElementById('profile-email').textContent = user.email || '—';
      document.getElementById('profile-phone').textContent = user.phone || '—';

      // Показываем профиль
      loadingBox.style.display = 'none';
      profileContainer.style.display = 'block';
    } catch {
      showError();
    }
  }

  function showError() {
    loadingBox.style.display = 'none';
    profileError.style.display = 'block';
  }

  async function logout() {
    if (!confirm('Вы действительно хотите выйти?')) return;

    try {
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken,
        },
      });
      if (response.ok) {
        window.location.href = '/personal.html';
      } else {
        alert('Ошибка выхода. Попробуйте позже.');
      }
    } catch {
      alert('Ошибка соединения.');
    }
  }

  logoutBtn.addEventListener('click', logout);
  fetchCsrf().then(() => loadProfile());
})();
