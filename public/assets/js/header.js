// Инициализация хедера: показ профиля или ссылки на вход.
(function () {
  'use strict';

  const loggedAsBox = document.getElementById('logged-as');
  if (!loggedAsBox) return;

  async function initHeader() {
    try {
      const response = await fetch('/api/auth/me', {
        credentials: 'same-origin',
      });
      const body = await response.json().catch(() => null);

      if (response.ok && body?.data?.user) {
        const user = body.data.user;
        const firstName = user.first_name || user.login;
        loggedAsBox.innerHTML = `<a href="/profile.html">Профиль (${firstName})</a>`;
      }
    } catch {
      // Если ошибка — остаётся "Авторизация"
    }
  }

  initHeader();
})();
