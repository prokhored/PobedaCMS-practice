// Информация: блоки из таблицы pages выводятся подряд, у каждого — свой якорь,
// чтобы на них ссылались пункты меню (#pasportnyy-stol и т. д.).
(function () {
  'use strict';

  const { apiGet, el, clear } = window.Pobeda;

  const box = document.getElementById('residents-list');

  function scrollToAnchor() {
    const hash = window.location.hash.slice(1);
    if (!hash) return;
    const target = document.getElementById(hash);
    if (target) target.scrollIntoView({ block: 'start' });
  }

  async function start() {
    try {
      const { data } = await apiGet('/pages');
      if (!data.length) {
        clear(box).appendChild(el('p', { class: 'muted', text: 'Информация пока не добавлена.' }));
        return;
      }

      const details = await Promise.all(data.map((page) => apiGet(`/pages/${encodeURIComponent(page.slug)}`)));

      clear(box);
      details.forEach(({ data: page }) => {
        const article = el('article', { class: 'info-block', id: page.slug });
        // Текст памяток — HTML из CMS, вставляется как есть.
        const content = el('div', { class: 'info-content' });
        content.innerHTML = page.content || '';
        article.appendChild(content);
        box.appendChild(article);
      });

      scrollToAnchor();
    } catch (error) {
      clear(box).appendChild(el('p', { class: 'muted', text: error.message }));
    }
  }

  window.addEventListener('hashchange', scrollToAnchor);
  start();
})();
