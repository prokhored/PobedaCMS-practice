// Отчётность: вкладки категорий, таблица документов, поиск по названию.
// Документов немного (десятки), поэтому фильтр и пагинация считаются на клиенте
// после одной серии запросов — сервер не гоняет LIKE по каждой букве.
(function () {
  'use strict';

  const { apiGet, el, clear, formatDate, formatSize, queryParam } = window.Pobeda;

  const PER_PAGE = 20;

  const tabsBox = document.getElementById('doc-tabs');
  const listBox = document.getElementById('docs-list');
  const paginationBox = document.getElementById('docs-pagination');
  const filterInput = document.getElementById('doc-filter');
  const countBox = document.getElementById('doc-count');

  const state = {
    category: queryParam('category') || '',
    page: 1,
    documents: [],
    filtered: [],
  };

  function tabUrl(slug) {
    return `/documents.html${slug ? `?category=${encodeURIComponent(slug)}` : ''}`;
  }

  function sectionName() {
    const tab = tabsBox.querySelector('a.active');
    return tab ? tab.textContent : 'Все разделы';
  }

  function renderTabs(categories) {
    clear(tabsBox);

    const all = el('a', { href: tabUrl(''), text: 'Все документы' });
    if (!state.category) all.classList.add('active');
    tabsBox.appendChild(el('li', {}, all));

    categories.forEach((category) => {
      if (!Number(category.documents_count)) return;
      const link = el('a', { href: tabUrl(category.slug), text: category.name });
      if (category.slug === state.category) link.classList.add('active');
      tabsBox.appendChild(el('li', {}, link));
    });
  }

  function renderPagination(pages) {
    clear(paginationBox);
    if (pages <= 1) return;

    for (let page = 1; page <= pages; page += 1) {
      if (page === state.page) {
        paginationBox.appendChild(el('span', { class: 'current', text: String(page) }));
      } else {
        const link = el('a', { href: '#', text: String(page) });
        link.addEventListener('click', (event) => {
          event.preventDefault();
          state.page = page;
          renderTable();
          listBox.scrollIntoView({ block: 'start' });
        });
        paginationBox.appendChild(link);
      }
    }
  }

  function renderTable() {
    const start = (state.page - 1) * PER_PAGE;
    const rows = state.filtered.slice(start, start + PER_PAGE);

    clear(listBox);
    if (!rows.length) {
      listBox.appendChild(el('p', { class: 'muted', text: 'Документы не найдены.' }));
      clear(paginationBox);
      countBox.textContent = '';
      return;
    }

    const table = el('table', { class: 'docs-table' }, rows.map((doc) => el('tr', {}, [
      el('td', { class: 'doc-date', text: formatDate(doc.doc_date) }),
      el('td', {}, doc.file
        ? el('a', {
          href: doc.file.url,
          title: `Скачать: ${doc.file.name}`,
          target: '_blank',
          rel: 'noopener',
          text: doc.title,
        })
        : el('span', { text: `${doc.title} — файл недоступен` })),
      el('td', { class: 'doc-size', text: doc.file ? formatSize(doc.file.size) : '' }),
    ])));

    listBox.appendChild(table);
    countBox.textContent = `Найдено: ${state.filtered.length}`;
    renderPagination(Math.ceil(state.filtered.length / PER_PAGE));
  }

  function applyFilter() {
    const term = (filterInput.value || '').trim().toLowerCase();
    state.filtered = term
      ? state.documents.filter((doc) => doc.title.toLowerCase().includes(term))
      : state.documents.slice();
    state.page = 1;
    renderTable();
  }

  // Забираем все страницы выдачи: limit 50 — максимум, который разрешает API.
  async function loadAll(category) {
    const result = [];
    let page = 1;
    let pages = 1;

    do {
      const response = await apiGet('/documents', { category, page, limit: 50 });
      result.push(...response.data);
      pages = response.meta.pages;
      page += 1;
    } while (page <= pages);

    return result;
  }

  async function start() {
    try {
      const categories = await apiGet('/documents/categories');
      renderTabs(categories.data);
    } catch {
      clear(tabsBox);
    }

    try {
      state.documents = await loadAll(state.category);
      applyFilter();
    } catch (error) {
      clear(listBox).appendChild(el('p', { class: 'muted', text: error.message }));
      clear(paginationBox);
    }
  }

  filterInput?.addEventListener('input', applyFilter);

  start();
})();
