// Раздел «Заявки»: список с фильтрами, карточка обращения и смена статуса
// с комментарием. Сама заявка создаётся на сайте, здесь её только разбирают.
(function () {
  'use strict';

  const A = window.Admin;
  const views = A.views || (A.views = {});

  const LIMIT = 20;

  const STATUS_LABELS = {
    new: 'Новая',
    in_progress: 'В работе',
    done: 'Выполнена',
    rejected: 'Отклонена',
  };

  const CATEGORY_LABELS = {
    plumbing: 'Сантехника',
    electric: 'Электрика',
    roof: 'Кровля',
    cleaning: 'Уборка',
    other: 'Другое',
  };

  const state = { page: 1, status: '', q: '' };

  function statusOptions() {
    return [['', 'Все заявки']].concat(
      Object.entries(STATUS_LABELS),
    );
  }

  function addressOf(row) {
    if (row.house_title) return row.house_title;
    return row.address_text || '—';
  }

  function render(ctx) {
    const { root } = ctx;
    const card = A.el('div', { class: 'card' });
    const body = A.el('div');

    const search = A.textInput({ name: 'q', type: 'search', placeholder: 'Номер, ФИО или телефон' });
    search.value = state.q;
    const statusSelect = A.selectInput({ name: 'status', options: statusOptions(), value: state.status });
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

    card.append(A.el('div', { class: 'toolbar' }, [search, statusSelect, findButton]), body);
    root.append(card);

    async function load() {
      body.replaceChildren(A.el('div', { class: 'empty', text: 'Загружаем…' }));

      let result;
      try {
        result = await A.api.get('/admin/appeals', {
          page: state.page,
          limit: LIMIT,
          status: state.status,
          q: state.q,
        });
      } catch (error) {
        body.replaceChildren(A.el('div', { class: 'empty', text: error.message }));
        return;
      }

      body.replaceChildren(buildTable(result.data), buildFooter(result.meta));
    }

    function buildTable(rows) {
      const table = A.el('table', { class: 'data' });
      table.append(A.el('thead', {}, A.el('tr', {}, [
        A.el('th', { text: 'Обращение' }),
        A.el('th', { text: 'Заявитель' }),
        A.el('th', { text: 'Адрес' }),
        A.el('th', { text: 'Категория' }),
        A.el('th', { text: 'Статус' }),
        A.el('th', { class: 'cell-actions', text: 'Действия' }),
      ])));

      const tbody = A.el('tbody');
      if (!rows.length) tbody.append(A.emptyRow(6, 'Заявок по заданным условиям нет'));

      rows.forEach((row) => {
        const statusCell = A.el('td', {}, A.statusBadge(row.status));

        tbody.append(A.el('tr', {}, [
          A.el('td', {}, [
            A.el('div', { class: 'cell-title mono', text: row.public_id }),
            A.el('div', { class: 'cell-sub', text: A.fmtDateTime(row.created_at) }),
          ]),
          A.el('td', {}, [
            A.el('div', { class: 'cell-title', text: row.full_name }),
            A.el('div', { class: 'cell-sub', text: row.phone }),
          ]),
          A.el('td', { text: addressOf(row) }),
          A.el('td', { text: CATEGORY_LABELS[row.category] || row.category }),
          statusCell,
          A.el('td', { class: 'cell-actions' }, A.el('button', {
            class: 'link-btn',
            type: 'button',
            text: 'Открыть',
            onclick: () => openCard(row),
          })),
        ]));
      });

      table.append(tbody);
      return A.el('div', { class: 'table-wrap' }, table);
    }

    function buildFooter(meta) {
      const bar = A.el('div', { class: 'pagination-bar' });
      const counters = meta.counters || {};

      // Счётчики по статусам: оператор видит очередь, не переключая фильтр.
      const summary = [
        `всего ${counters.all ?? meta.total}`,
        `новых ${counters.new ?? 0}`,
        `в работе ${counters.in_progress ?? 0}`,
      ].join(' · ');
      bar.append(A.el('span', { text: summary }));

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

    async function openCard(summary) {
      // В списке истории нет — карточка запрашивает заявку отдельно.
      let current = summary;
      try {
        const { data } = await A.api.get(`/admin/appeals/${summary.id}`);
        current = data;
      } catch (error) {
        A.toast(error.message, 'error');
        return;
      }

      const info = A.el('div', { class: 'detail-grid' });
      const messageBox = A.el('p', { class: 'message-box' });
      const historyBox = A.el('div', { class: 'timeline' });

      function paint() {
        A.clear(info);
        [
          ['Номер', current.public_id],
          ['Создана', A.fmtDateTime(current.created_at)],
          ['Заявитель', current.full_name],
          ['Телефон', current.phone],
          ['Адрес', addressOf(current)],
          ['Категория', CATEGORY_LABELS[current.category] || current.category],
          current.scheduled_at
            ? ['Желаемое время приезда', A.fmtDateTime(current.scheduled_at)]
            : null,
          ['Согласие', current.consent ? 'получено' : 'нет'],
          ['Обработана', current.processed_by
            ? `${A.fmtDateTime(current.processed_at)} · ${current.processed_by.login}`
            : '—'],
        ].filter(Boolean).forEach(([label, value]) => {
          info.append(
            A.el('div', { class: 'detail-label', text: label }),
            A.el('div', { class: 'detail-value', text: String(value) }),
          );
        });

        messageBox.textContent = current.message;

        A.clear(historyBox);
        (current.history || []).forEach((entry) => {
          historyBox.append(A.el('div', { class: 'timeline-item' }, [
            A.el('div', { class: 'timeline-head' }, [
              A.statusBadge(entry.status),
              A.el('span', { class: 'cell-sub', text: A.fmtDateTime(entry.changed_at) }),
              entry.changed_by ? A.el('span', { class: 'cell-sub', text: `· ${entry.changed_by}` }) : null,
            ]),
            entry.comment ? A.el('div', { class: 'timeline-comment', text: entry.comment }) : null,
          ]));
        });
      }

      paint();

      const statusSelect = A.selectInput({
        name: 'status',
        options: Object.entries(STATUS_LABELS),
        value: current.status,
      });
      const commentInput = A.textArea({ name: 'comment', rows: 3, placeholder: 'Что сделано или почему отклонено' });

      const body = A.el('div', {}, [
        info,
        A.el('div', { class: 'field-label', text: 'Описание проблемы' }),
        messageBox,
        A.el('div', { class: 'field-label', text: 'История' }),
        historyBox,
        A.el('div', { class: 'form-grid' }, [
          A.field('Новый статус', statusSelect, { name: 'status' }),
          A.field('Комментарий', commentInput, {
            name: 'comment',
            hint: 'Попадает в историю обращения.',
          }),
        ]),
      ]);

      const modal = A.openFormModal({
        title: `Заявка ${current.public_id}`,
        body,
        submitLabel: 'Сменить статус',
        async onSubmit(handle) {
          const values = handle.values();

          handle.setBusy(true);
          try {
            const { data } = await A.api.request('PATCH', `/admin/appeals/${current.id}/status`, {
              json: {
                status: values.status,
                comment: String(values.comment || '').trim(),
              },
            });

            current = data;
            paint();
            // Комментарий относится к конкретному переходу — после успеха очищаем.
            commentInput.value = '';
            A.toast('Статус обновлён');
            load();
          } catch (error) {
            handle.showFieldErrors(error.fields);
            if (!error.fields) handle.showError(error.message);
          } finally {
            handle.setBusy(false);
          }
        },
      });

      statusSelect.value = current.status;
    }

    load();
  }

  views.appeals = { title: 'Заявки', render };
})();
