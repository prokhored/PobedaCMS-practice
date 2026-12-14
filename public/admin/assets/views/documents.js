// Раздел «Документы»: документы отчётности и документы домов в одном списке.
(function () {
  'use strict';

  const A = window.Admin;
  const views = A.views || (A.views = {});

  const state = { page: 1, q: '', categoryId: '', houseId: '' };
  const LIMIT = 50;

  function render(ctx) {
    const { root, actions } = ctx;

    actions.append(A.el('button', {
      class: 'btn',
      type: 'button',
      text: '+ Добавить документ',
      onclick: () => openEditor(null),
    }));

    const card = A.el('div', { class: 'card' });
    const body = A.el('div');
    const toolbar = A.el('div', { class: 'toolbar' });

    const search = A.textInput({ name: 'q', type: 'search', placeholder: 'Поиск по названию' });
    search.value = state.q;
    const categorySelect = A.el('select', { name: 'category' }, A.el('option', { value: '', text: 'Все разделы' }));
    const houseSelect = A.el('select', { name: 'house' }, A.el('option', { value: '', text: 'Все дома' }));
    const findButton = A.el('button', { class: 'btn btn-secondary', type: 'button', text: 'Найти' });

    toolbar.append(search, categorySelect, houseSelect, findButton);
    card.append(toolbar, body);
    root.append(card);

    let categories = [];
    let houses = [];

    function applyFilters() {
      state.q = search.value.trim();
      state.categoryId = categorySelect.value;
      state.houseId = houseSelect.value;
      state.page = 1;
      load();
    }

    findButton.addEventListener('click', applyFilters);
    search.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        applyFilters();
      }
    });
    categorySelect.addEventListener('change', applyFilters);
    houseSelect.addEventListener('change', applyFilters);

    async function loadDictionaries() {
      try {
        const [categoriesResult, housesResult] = await Promise.all([
          A.api.get('/admin/documents/categories'),
          A.api.get('/admin/houses', { limit: 200 }),
        ]);

        categories = categoriesResult.data;
        houses = housesResult.data;

        categories.forEach((category) => {
          const option = A.el('option', { value: String(category.id), text: category.name });
          option.selected = String(category.id) === state.categoryId;
          categorySelect.append(option);
        });

        houses.forEach((house) => {
          const option = A.el('option', { value: String(house.id), text: house.title });
          option.selected = String(house.id) === state.houseId;
          houseSelect.append(option);
        });
      } catch (error) {
        A.toast(error.message, 'error');
      }
    }

    async function load() {
      body.replaceChildren(A.el('div', { class: 'empty', text: 'Загружаем…' }));

      let result;
      try {
        result = await A.api.get('/admin/documents', {
          page: state.page,
          limit: LIMIT,
          q: state.q,
          category_id: state.categoryId,
          house_id: state.houseId,
        });
      } catch (error) {
        body.replaceChildren(A.el('div', { class: 'empty', text: error.message }));
        return;
      }

      body.replaceChildren(buildTable(result.data), buildPagination(result.meta));
    }

    function ownerLabel(row) {
      if (row.category) return `Раздел: ${row.category.name}`;
      if (row.house_title) return `Дом: ${row.house_title}`;
      return '—';
    }

    function buildTable(rows) {
      const table = A.el('table', { class: 'data' });
      table.append(A.el('thead', {}, A.el('tr', {}, [
        A.el('th', { text: 'Название' }),
        A.el('th', { text: 'Раздел / дом' }),
        A.el('th', { text: 'Дата' }),
        A.el('th', { text: 'Файл' }),
        A.el('th', { class: 'cell-actions', text: 'Действия' }),
      ])));

      const tbody = A.el('tbody');
      if (!rows.length) tbody.append(A.emptyRow(5, 'Документов по заданным условиям нет'));

      rows.forEach((row) => {
        const fileCell = row.file
          ? A.el('div', {}, [
              A.el('a', {
                class: 'mono',
                href: row.file.url,
                target: '_blank',
                rel: 'noopener',
                text: `${A.fmtSize(row.file.size)} · открыть`,
              }),
              A.el('div', { class: 'cell-sub', text: row.file.name }),
            ])
          : A.el('span', { class: 'muted', text: 'без файла' });

        tbody.append(A.el('tr', {}, [
          A.el('td', {}, [
            A.el('div', { class: 'cell-title', text: row.title }),
            A.el('div', { class: 'cell-sub mono', text: `#${row.id}` }),
          ]),
          A.el('td', { text: ownerLabel(row) }),
          A.el('td', { class: 'mono', text: A.fmtDateTime(row.doc_date) }),
          fileCell,
          A.el('td', { class: 'cell-actions' }, [
            A.el('button', { class: 'link-btn', type: 'button', text: 'Изменить', onclick: () => openEditor(row) }),
            A.el('button', { class: 'link-btn danger', type: 'button', text: 'Удалить', onclick: () => remove(row) }),
          ]),
        ]));
      });

      table.append(tbody);
      return A.el('div', { class: 'table-wrap' }, table);
    }

    function buildPagination(meta) {
      const bar = A.el('div', { class: 'pagination-bar' });
      bar.append(A.el('span', {
        text: `${meta.total} ${A.plural(meta.total, 'документ', 'документа', 'документов')}`,
      }));
      if (meta.pages > 1) {
        bar.append(A.pagination({
          page: meta.page,
          pages: meta.pages,
          onChange(page) {
            state.page = page;
            load();
          },
        }));
      }
      return bar;
    }

    async function remove(row) {
      const ok = await A.confirmDialog({
        title: 'Удалить документ?',
        message: `«${row.title}» и прикреплённый файл будут удалены.`,
      });
      if (!ok) return;

      try {
        await A.api.del(`/admin/documents/${row.id}`);
        A.toast('Документ удалён');
        load();
      } catch (error) {
        A.toast(error.message, 'error');
      }
    }

    function openEditor(row) {
      const isNew = !row;
      const current = row || {};

      const titleInput = A.textInput({ name: 'title', value: current.title || '' });
      const dateInput = A.el('input', { type: 'date', name: 'doc_date', value: current.doc_date || '' });
      const sortInput = A.textInput({ name: 'sort_order', type: 'number', value: current.sort_order ?? 0, min: 0 });

      const ownerSelect = A.selectInput({
        name: 'owner',
        options: [['category', 'Раздел отчётности'], ['house', 'Документ дома']],
        value: current.house_id ? 'house' : 'category',
      });

      const categorySelect = A.el('select', { name: 'category_id' });
      categorySelect.append(A.el('option', { value: '', text: '— выберите раздел —' }));
      categories.forEach((category) => {
        categorySelect.append(A.el('option', { value: String(category.id), text: category.name }));
      });
      categorySelect.value = current.category?.id ? String(current.category.id) : '';

      const houseSelect = A.el('select', { name: 'house_id' });
      houseSelect.append(A.el('option', { value: '', text: '— выберите дом —' }));
      houses.forEach((house) => {
        houseSelect.append(A.el('option', { value: String(house.id), text: house.title }));
      });
      houseSelect.value = current.house_id ? String(current.house_id) : '';

      const categoryField = A.field('Раздел', categorySelect, { name: 'category_id', span: 2 });
      const houseField = A.field('Дом', houseSelect, { name: 'house_id', span: 2 });

      function syncOwner() {
        const isCategory = ownerSelect.value === 'category';
        categoryField.hidden = !isCategory;
        houseField.hidden = isCategory;
      }
      ownerSelect.addEventListener('change', syncOwner);
      syncOwner();

      const fileInput = A.el('input', { type: 'file', name: 'file', accept: '.pdf,.doc,.docx' });
      const removeFile = A.checkboxRow({ name: 'remove_file', label: 'Удалить текущий файл', checked: false });
      const fileBlock = A.el('div', {}, [
        fileInput,
        current.file ? A.el('div', { class: 'field-hint', text: `Сейчас: ${current.file.name} (${A.fmtSize(current.file.size)})` }) : null,
        current.file ? removeFile : null,
        A.el('div', { class: 'field-hint', text: 'PDF, DOC или DOCX, не больше 10 МБ.' }),
      ]);

      const form = A.el('div', { class: 'form-grid' }, [
        A.field('Название документа', titleInput, { name: 'title', span: 2 }),
        A.field('Куда относится', ownerSelect, { name: 'owner', span: 2 }),
        categoryField,
        houseField,
        A.field('Дата документа', dateInput, { name: 'doc_date' }),
        A.field('Порядок сортировки', sortInput, { name: 'sort_order' }),
        A.field('Файл', fileBlock, { name: 'file', span: 2 }),
      ]);

      const modal = A.openFormModal({
        title: isNew ? 'Новый документ' : 'Редактирование документа',
        body: form,
        submitLabel: isNew ? 'Создать' : 'Сохранить',
        async onSubmit(handle) {
          const values = handle.values();
          const isCategory = values.owner === 'category';

          const data = new FormData();
          data.append('title', values.title);
          data.append('doc_date', values.doc_date);
          data.append('sort_order', values.sort_order);
          data.append('category_id', isCategory ? values.category_id : '');
          data.append('house_id', isCategory ? '' : values.house_id);

          const file = values.file;
          if (file instanceof File && file.size) data.append('file', file);
          if (values.remove_file === 'on') data.append('remove_file', '1');

          handle.setBusy(true);
          try {
            if (isNew) await A.api.request('POST', '/admin/documents', { form: data });
            else await A.api.request('PUT', `/admin/documents/${current.id}`, { form: data });

            A.toast(isNew ? 'Документ добавлен' : 'Изменения сохранены');
            modal.close();
            load();
          } catch (error) {
            handle.setBusy(false);
            handle.showFieldErrors(error.fields);
            if (!error.fields) handle.showError(error.message);
          }
        },
      });
    }

    loadDictionaries().then(load);
  }

  views.documents = { title: 'Документы', render };
})();
