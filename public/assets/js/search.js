// Поиск по новостям, информационным страницам и домам.
(function () {
  'use strict';

  const { apiGet, el, clear, formatDate, queryParam } = window.Pobeda;

  const input = document.getElementById('search-page-q');
  const summary = document.getElementById('search-summary');
  const results = document.getElementById('search-results');

  const TYPE_TITLES = { news: 'Новости', page: 'Информация', house: 'Дома' };

  function renderGroups(items) {
    clear(results);

    const groups = items.reduce((acc, item) => {
      (acc[item.type] = acc[item.type] || []).push(item);
      return acc;
    }, {});

    Object.entries(groups).forEach(([type, group]) => {
      results.appendChild(el('h3', { text: TYPE_TITLES[type] || type }));
      results.appendChild(el('div', { class: 'list-items' }, group.map((item) => el('div', {
        class: 'list-item',
      }, [
        item.date ? el('span', { class: 'date-time', text: formatDate(item.date) }) : null,
        el('h3', {}, el('a', { href: item.url, text: item.title })),
        item.excerpt ? el('div', { class: 'list-item-text', text: item.excerpt }) : null,
      ]))));
    });
  }

  async function search(term) {
    if (!term) {
      summary.textContent = 'Введите запрос — искать будем по новостям, памяткам и домам.';
      clear(results);
      return;
    }

    summary.textContent = 'Ищем…';
    try {
      const { data, meta } = await apiGet('/search', { q: term });
      summary.textContent = data.length
        ? `По запросу «${meta.query}» найдено: ${meta.total}`
        : `По запросу «${meta.query}» ничего не найдено.`;
      renderGroups(data);
    } catch (error) {
      summary.textContent = error.message;
      clear(results);
    }
  }

  const term = (queryParam('q') || '').trim();
  if (input) input.value = term;
  search(term);
})();
