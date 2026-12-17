// Список новостей: облако тегов, пагинация, фильтр по тегу из адресной строки.
(function () {
  'use strict';

  const { apiGet, el, clear, formatDate, queryParam } = window.Pobeda;

  const LIMIT = 10;
  const listBox = document.getElementById('news-list');
  const tagsBox = document.getElementById('news-tags');
  const paginationBox = document.getElementById('news-pagination');

  const state = {
    page: Math.max(1, Number.parseInt(queryParam('page'), 10) || 1),
    tag: queryParam('tag') || '',
  };

  function pageUrl(page, tag) {
    const params = new URLSearchParams();
    if (tag) params.set('tag', tag);
    if (page > 1) params.set('page', String(page));
    const query = params.toString();
    return `/news.html${query ? `?${query}` : ''}`;
  }

  function renderTags(tags) {
    clear(tagsBox);
    tagsBox.appendChild(el('span', { class: 'muted', text: 'Темы: ' }));

    const all = el('a', { href: pageUrl(1, ''), text: 'все' });
    if (!state.tag) all.classList.add('active');
    tagsBox.appendChild(all);

    tags
      .filter((tag) => tag.news_count > 0)
      .forEach((tag) => {
        const link = el('a', { href: pageUrl(1, tag.slug), text: tag.name });
        if (tag.slug === state.tag) link.classList.add('active');
        tagsBox.appendChild(link);
      });
  }

  function renderList(items) {
    clear(listBox);
    if (!items.length) {
      listBox.appendChild(el('p', { class: 'muted', text: 'По этой теме новостей нет.' }));
      return;
    }

    items.forEach((item) => {
      const tags = item.tags.length
        ? el('div', { class: 'news-tags' }, item.tags.map((tag) => el('a', {
          href: pageUrl(1, tag.slug),
          text: `#${tag.name}`,
        })))
        : null;

      listBox.appendChild(el('div', { class: 'list-item' }, [
        el('span', { class: 'date-time', text: formatDate(item.published_at) }),
        el('h3', { class: 'list-item-title' },
          el('a', { href: `/news-item.html?id=${item.id}`, text: item.title })),
        el('div', { class: 'list-item-text', text: item.excerpt || '' }),
        tags,
      ]));
    });
  }

  function renderPagination(meta) {
    clear(paginationBox);
    if (meta.pages <= 1) return;

    if (meta.page > 1) {
      paginationBox.appendChild(el('a', { href: pageUrl(meta.page - 1, state.tag), text: '←' }));
    }

    for (let page = 1; page <= meta.pages; page += 1) {
      // На длинных списках показываем первую, последнюю и соседей текущей страницы.
      const far = Math.abs(page - meta.page) > 2 && page !== 1 && page !== meta.pages;  
      if (far) {
        if (paginationBox.lastChild?.textContent !== '…') {
          paginationBox.appendChild(el('span', { class: 'gap', text: '…' }));
        }
        continue;
      }

      if (page === meta.page) {
        paginationBox.appendChild(el('span', { class: 'current', text: String(page) }));
      } else {
        paginationBox.appendChild(el('a', { href: pageUrl(page, state.tag), text: String(page) }));
      }
    }

    if (meta.page < meta.pages) {
      paginationBox.appendChild(el('a', { href: pageUrl(meta.page + 1, state.tag), text: '→' }));
    }
  }

  async function start() {
    try {
      const tags = await apiGet('/news/tags');
      renderTags(tags.data);
    } catch (error) {
      clear(tagsBox);
    }

    try {
      const response = await apiGet('/news', { page: state.page, limit: LIMIT, tag: state.tag });
      renderList(response.data);
      renderPagination(response.meta);
    } catch (error) {
      clear(listBox).appendChild(el('p', { class: 'muted', text: error.message }));
      clear(paginationBox);
    }
  }

  start();
})();
