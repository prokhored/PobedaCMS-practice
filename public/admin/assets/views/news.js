// Раздел «Новости»: список с фильтрами, публикация, удаление и форма создания/правки.
(function () {
  'use strict';

  const A = window.Admin;
  const views = A.views || (A.views = {});

  const state = { page: 1, q: '', status: '' };
  const LIMIT = 20;

  function render(ctx) {
    const { root, actions } = ctx;
    state.page = Math.max(1, state.page);

    actions.append(A.el('button', {
      class: 'btn',
      type: 'button',
      text: '+ Добавить новость',
      onclick: () => openEditor(null),
    }));

    const card = A.el('div', { class: 'card' });
    const body = A.el('div');

    const search = A.textInput({ name: 'q', type: 'search', placeholder: 'Поиск по заголовку' });
    search.value = state.q;
    const statusSelect = A.selectInput({
      name: 'status',
      options: [['', 'Все статусы'], ['published', 'Опубликованные'], ['draft', 'Черновики']],
      value: state.status,
    });
    const findButton = A.el('button', { class: 'btn btn-secondary', type: 'button', text: 'Найти' });

    function applyFilters() {
      state.q = search.value.trim();
      state.status = statusSelect.value;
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
    statusSelect.addEventListener('change', applyFilters);

    const toolbar = A.el('div', { class: 'toolbar' }, [search, statusSelect, findButton]);
    card.append(toolbar, body);
    root.append(card);

    async function load() {
      body.replaceChildren(A.el('div', { class: 'empty', text: 'Загружаем…' }));

      let result;
      try {
        result = await A.api.get('/admin/news', {
          page: state.page,
          limit: LIMIT,
          q: state.q,
          status: state.status,
        });
      } catch (error) {
        body.replaceChildren(A.el('div', { class: 'empty', text: error.message }));
        return;
      }

      body.replaceChildren(buildTable(result.data), buildPagination(result.meta));
    }

    function buildTable(rows) {
      const table = A.el('table', { class: 'data' });
      table.append(A.el('thead', {}, A.el('tr', {}, [
        A.el('th', { text: 'ID' }),
        A.el('th', { text: 'Заголовок' }),
        A.el('th', { text: 'Статус' }),
        A.el('th', { text: 'Публикация' }),
        A.el('th', { class: 'cell-actions', text: 'Действия' }),
      ])));

      const tbody = A.el('tbody');
      if (!rows.length) {
        tbody.append(A.emptyRow(5, 'Новостей по заданным условиям нет'));
      }

      rows.forEach((row) => {
        const actionsCell = A.el('td', { class: 'cell-actions' });
        actionsCell.append(A.el('button', {
          class: 'link-btn', type: 'button', text: 'Изменить', onclick: () => openEditor(row),
        }));
        if (row.status === 'draft') {
          actionsCell.append(A.el('button', {
            class: 'link-btn', type: 'button', text: 'Опубликовать', onclick: () => publish(row),
          }));
        }
        actionsCell.append(A.el('button', {
          class: 'link-btn danger', type: 'button', text: 'Удалить', onclick: () => remove(row),
        }));

        tbody.append(A.el('tr', {}, [
          A.el('td', { class: 'mono', text: String(row.id) }),
          A.el('td', {}, [
            A.el('div', { class: 'cell-title', text: row.title }),
            row.excerpt ? A.el('div', { class: 'cell-sub', text: row.excerpt }) : null,
            A.tagsView(row.tags),
          ]),
          A.el('td', {}, A.statusBadge(row.status)),
          A.el('td', { class: 'mono', text: A.fmtDateTime(row.published_at) }),
          actionsCell,
        ]));
      });

      table.append(tbody);

      const wrap = A.el('div', { class: 'table-wrap' }, table);
      return wrap;
    }

    function buildPagination(meta) {
      const bar = A.el('div', { class: 'pagination-bar' });
      const totalText = `${meta.total} ${A.plural(meta.total, 'запись', 'записи', 'записей')}`;
      bar.append(A.el('span', { text: totalText }));

      if (meta.pages > 1) {
        bar.append(A.pagination({
          page: meta.page,
          pages: meta.pages,
          onChange(page) {
            state.page = page;
            load();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          },
        }));
      }
      return bar;
    }

    async function publish(row) {
      try {
        await A.api.request('POST', `/admin/news/${row.id}/publish`);
        A.toast('Новость опубликована');
        load();
      } catch (error) {
        A.toast(error.message, 'error');
      }
    }

    async function remove(row) {
      const ok = await A.confirmDialog({
        title: 'Удалить новость?',
        message: `«${row.title}» будет удалена без возможности восстановления.`,
      });
      if (!ok) return;

      try {
        await A.api.del(`/admin/news/${row.id}`);
        A.toast('Новость удалена');
        load();
      } catch (error) {
        A.toast(error.message, 'error');
      }
    }

    function openEditor(row) {
      const isNew = !row;
      const current = row || {};

      const titleInput = A.textInput({ name: 'title', value: current.title || '', required: true });
      const slugInput = A.textInput({ name: 'slug', value: current.slug || '' });
      const excerptInput = A.textArea({ name: 'excerpt', value: current.excerpt || '', rows: 3 });
      const contentInput = A.textArea({ name: 'content', value: current.content || '', rows: 12 });
      const tagsInput = A.textInput({
        name: 'tags',
        value: (current.tags || []).map((tag) => tag.name).join(', '),
      });
      const sourceInput = A.textInput({ name: 'source_url', value: current.source_url || '' });
      const statusSelect = A.selectInput({
        name: 'status',
        options: [['draft', 'Черновик'], ['published', 'Опубликовано']],
        value: current.status || 'draft',
      });
      const publishedInput = A.el('input', {
        type: 'datetime-local',
        name: 'published_at',
        value: A.toDateTimeLocal(current.published_at),
      });

      const form = A.el('div', { class: 'form-grid' }, [
        A.field('Заголовок', titleInput, { name: 'title', span: 2 }),
        A.field('Адрес (slug)', slugInput, {
          name: 'slug',
          hint: 'Оставьте пустым — адрес создастся из заголовка. Менять существующий не обязательно.',
        }),
        A.field('Статус', statusSelect, { name: 'status' }),
        A.field('Краткое описание', excerptInput, { name: 'excerpt', span: 2 }),
        A.field('Текст новости (HTML)', contentInput, {
          name: 'content',
          span: 2,
          hint: 'Можно использовать теги: <p>, <br>, <strong>, <a href>, <ul>, <li>.',
        }),
        A.field('Теги', tagsInput, {
          name: 'tags',
          span: 2,
          hint: 'Через запятую, например: ЖКХ, тарифы ЖКХ',
        }),
        A.field('Источник (ссылка)', sourceInput, {
          name: 'source_url',
          span: 2,
          hint: 'Необязательно. Адрес страницы-источника, начинается с https://',
        }),
        A.field('Дата публикации', publishedInput, {
          name: 'published_at',
          hint: 'Для опубликованной новости заполнится автоматически, если оставить пустым.',
        }),
      ]);

      const modal = A.openFormModal({
        title: isNew ? 'Новая новость' : 'Редактирование новости',
        body: form,
        submitLabel: isNew ? 'Создать' : 'Сохранить',
        async onSubmit(handle) {
          const values = handle.values();
          const payload = {
            title: values.title,
            slug: values.slug.trim(),
            excerpt: values.excerpt,
            content: values.content,
            source_url: values.source_url.trim(),
            status: values.status,
            published_at: values.published_at,
            tags: values.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
          };

          handle.setBusy(true);
          try {
            if (isNew) await A.api.post('/admin/news', payload);
            else await A.api.put(`/admin/news/${current.id}`, payload);

            A.toast(isNew ? 'Новость создана' : 'Изменения сохранены');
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

    load();
  }

  views.news = { title: 'Новости', render };
})();
