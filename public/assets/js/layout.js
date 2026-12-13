// Общее поведение шапки: календарь, мобильное меню, подсветка текущего раздела.
(function () {
  'use strict';

  const dateNode = document.querySelector('#header-date-now em');
  if (dateNode) {
    const now = new Date();
    const pad = (value) => String(value).padStart(2, '0');
    dateNode.textContent = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${String(now.getFullYear()).slice(-2)}`;
  }

  const toggle = document.querySelector('.menu-toggle');
  const menu = document.querySelector('#top-links .menu');
  if (toggle && menu) {
    toggle.addEventListener('click', () => {
      const open = menu.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // На узком экране подменю раскрываются по нажатию, а не по наведению.
  if (window.matchMedia('(max-width: 767px)').matches) {
    document.querySelectorAll('#top-links > .page-width > .menu > ul > li').forEach((item) => {
      const link = item.querySelector('a');
      const submenu = item.querySelector('ul');
      if (!link || !submenu) return;
      link.addEventListener('click', (event) => {
        event.preventDefault();
        item.classList.toggle('open');
      });
    });
  }

  // Подсветка пункта меню по адресу страницы.
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  document.querySelectorAll('#top-links > .page-width > .menu > ul > li > a').forEach((link) => {
    const href = link.getAttribute('href');
    if (!href) return;
    if (href === path || (href !== '/' && path.startsWith(href.replace(/\.html$/, '')))) {
      link.parentElement.classList.add('current');
    }
  });

  const searchForm = document.getElementById('search-form');
  const searchInput = document.getElementById('search-form-q');
  const searchLabel = document.getElementById('lbl');

  if (searchLabel && searchInput) {
    searchLabel.addEventListener('click', () => searchInput.focus());
    searchInput.addEventListener('input', () => {
      searchLabel.style.display = searchInput.value ? 'none' : 'block';
    });
  }

  if (searchForm) {
    searchForm.addEventListener('submit', (event) => {
      const value = searchInput ? searchInput.value.trim() : '';
      if (value.length < 2) {
        event.preventDefault();
        if (searchInput) searchInput.focus();
        return;
      }
    });
  }
})();
