// Каркас админки: проверка сессии, hash-роутинг и выход.
// Сами разделы лежат в /admin/assets/views/*.js и регистрируются в Admin.views.
(function () {
  'use strict';

  const { api, qs, el, clear } = window.Admin;

  const DEFAULT_VIEW = 'news';
  const views = window.Admin.views || (window.Admin.views = {});

  const nav = qs('#sidebar-nav');
  const titleNode = qs('#view-title');
  const actionsNode = qs('#view-actions');
  const root = qs('#view-root');
  const userNode = qs('#current-user');

  function currentViewName() {
    const name = window.location.hash.replace(/^#\/?/, '').split('?')[0];
    return views[name] ? name : DEFAULT_VIEW;
  }

  function setActive(viewName) {
    nav.querySelectorAll('a[data-view]').forEach((link) => {
      link.classList.toggle('is-active', link.dataset.view === viewName);
    });
  }

  function route() {
    const name = currentViewName();
    const view = views[name];

    setActive(name);
    titleNode.textContent = view.title;
    clear(actionsNode);
    clear(root);
    document.title = `${view.title} — Панель управления`;

    view.render({ root, actions: actionsNode });
  }

  async function logout() {
    try {
      await api.post('/auth/logout');
    } catch {
      // Если сессия уже истекла — всё равно уводим на форму входа.
    }
    window.location.replace('/admin/login.html');
  }

  async function bootstrap() {
    try {
      const { data } = await api.get('/auth/me');
      api.setToken(data.csrf_token);
      userNode.textContent = data.user.login;
    } catch (error) {
      if (error.status === 401) {
        window.location.replace('/admin/login.html');
        return;
      }
      root.append(el('div', { class: 'empty', text: error.message }));
      return;
    }

    qs('#logout').addEventListener('click', logout);
    window.addEventListener('hashchange', route);
    route();
  }

  bootstrap();
})();
