// Раздел «Дома»: список, создание и правка карточки, загрузка фотографии.
(function () {
  'use strict';

  const A = window.Admin;
  const views = A.views || (A.views = {});

  const state = { page: 1, q: '', active: '' };
  const LIMIT = 50;

  function kindLabel(kind) {
    return kind === 'building' ? 'Здание' : 'МКД';
  }

  function render(ctx) {
    const { root, actions } = ctx;

    actions.append(A.el('button', {
      class: 'btn',
      type: 'button',
      text: '+ Добавить дом',
      onclick: () => openEditor(null),
    }));

    const card = A.el('div', { class: 'card' });
    const body = A.el('div');

    const search = A.textInput({ name: 'q', type: 'search', placeholder: 'Улица или номер дома' });
    search.value = state.q;
    const activeSelect = A.selectInput({
      name: 'active',
      options: [['', 'Все дома'], ['1', 'Только активные']],
      value: state.active,
    });
    const findButton = A.el('button', { class: 'btn btn-secondary', type: 'button', text: 'Найти' });

    function applyFilters() {
      state.q = search.value.trim();
      state.active = activeSelect.value;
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
    activeSelect.addEventListener('change', applyFilters);

    card.append(A.el('div', { class: 'toolbar' }, [search, activeSelect, findButton]), body);
    root.append(card);

    async function load() {
      body.replaceChildren(A.el('div', { class: 'empty', text: 'Загружаем…' }));

      let result;
      try {
        result = await A.api.get('/admin/houses', {
          page: state.page,
          limit: LIMIT,
          q: state.q,
          active: state.active,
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
        A.el('th', { text: 'Фото' }),
        A.el('th', { text: 'Дом' }),
        A.el('th', { text: 'Тип' }),
        A.el('th', { text: 'Год / этажи' }),
        A.el('th', { text: 'Площадь' }),
        A.el('th', { text: 'Статус' }),
        A.el('th', { class: 'cell-actions', text: 'Действия' }),
      ])));

      const tbody = A.el('tbody');
      if (!rows.length) tbody.append(A.emptyRow(7, 'Домов по заданным условиям нет'));

      rows.forEach((row) => {
        const photoCell = A.el('td');
        if (row.photo_url) {
          photoCell.append(A.el('img', { class: 'row-photo', src: row.photo_url, alt: '', loading: 'lazy' }));
        } else {
          photoCell.append(A.el('span', { class: 'muted', text: '—' }));
        }

        const actionsCell = A.el('td', { class: 'cell-actions' }, [
          A.el('button', { class: 'link-btn', type: 'button', text: 'Изменить', onclick: () => openEditor(row) }),
          A.el('button', { class: 'link-btn danger', type: 'button', text: 'Удалить', onclick: () => remove(row) }),
        ]);

        tbody.append(A.el('tr', {}, [
          photoCell,
          A.el('td', {}, [
            A.el('div', { class: 'cell-title', text: row.title }),
            A.el('div', { class: 'cell-sub', text: row.slug }),
          ]),
          A.el('td', { text: kindLabel(row.kind) }),
          A.el('td', { class: 'mono', text: `${row.year_built || '—'} / ${row.floors || '—'}` }),
          A.el('td', { class: 'mono', text: row.total_area ? `${row.total_area} м²` : '—' }),
          A.el('td', {}, A.el('span', {
            class: `badge ${row.is_active ? 'badge-published' : 'badge-draft'}`,
            text: row.is_active ? 'На сайте' : 'Скрыт',
          })),
          actionsCell,
        ]));
      });

      table.append(tbody);
      return A.el('div', { class: 'table-wrap' }, table);
    }

    function buildPagination(meta) {
      const bar = A.el('div', { class: 'pagination-bar' });
      bar.append(A.el('span', {
        text: `${meta.total} ${A.plural(meta.total, 'дом', 'дома', 'домов')}`,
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
        title: 'Удалить дом?',
        message: `«${row.title}» исчезнет с сайта. Если у дома есть документы, удаление будет отклонено.`,
      });
      if (!ok) return;

      try {
        await A.api.del(`/admin/houses/${row.id}`);
        A.toast('Дом удалён');
        load();
      } catch (error) {
        A.toast(error.message, 'error');
      }
    }

    function openEditor(row) {
      const isNew = !row;
      const current = row || {};

      const kindSelect = A.selectInput({
        name: 'kind',
        options: [['mkd', 'МКД (жилой дом)'], ['building', 'Здание (БЦ и т. п.)']],
        value: current.kind || 'mkd',
      });
      const nameInput = A.textInput({ name: 'name', value: current.name || '' });
      const cityInput = A.textInput({ name: 'city', value: current.address?.city || 'г. Пермь' });
      const streetInput = A.textInput({ name: 'street', value: current.address?.street || '' });
      const numberInput = A.textInput({ name: 'house_number', value: current.address?.house_number || '' });
      const yearInput = A.textInput({ name: 'year_built', type: 'number', value: current.year_built ?? '', min: 1800, max: 2100 });
      const floorsInput = A.textInput({ name: 'floors', value: current.floors || '', placeholder: '5 или 7-11' });
      const areaInput = A.textInput({ name: 'total_area', type: 'number', value: current.total_area ?? '', step: '0.01', min: 0 });
      const cadastralInput = A.textInput({ name: 'cadastral_number', value: current.cadastral_number || '', placeholder: '59:01:0000000:00' });
      const sortInput = A.textInput({ name: 'sort_order', type: 'number', value: current.sort_order ?? 0, min: 0 });
      const activeCheckbox = A.checkboxRow({
        name: 'is_active',
        label: 'Показывать дом на сайте',
        checked: isNew ? true : current.is_active,
      });

      const photoInput = A.el('input', { type: 'file', name: 'photo', accept: 'image/jpeg,image/png' });
      const preview = A.el('div', { class: 'photo-preview', hidden: !current.photo_url });
      const previewImage = A.el('img', { alt: '' });
      if (current.photo_url) previewImage.src = current.photo_url;
      preview.append(previewImage);

      const removePhoto = A.checkboxRow({
        name: 'remove_photo',
        label: 'Удалить текущее фото',
        checked: false,
      });

      photoInput.addEventListener('change', () => {
        const file = photoInput.files && photoInput.files[0];
        if (!file) return;
        previewImage.src = URL.createObjectURL(file);
        preview.hidden = false;
      });

      const photoBlock = A.el('div', {}, [
        photoInput,
        preview,
        current.photo_url ? removePhoto : null,
        A.el('div', { class: 'field-hint', text: 'JPG или PNG, не больше 10 МБ.' }),
      ]);

      const form = A.el('div', { class: 'form-grid' }, [
        A.field('Тип объекта', kindSelect, { name: 'kind' }),
        A.field('Название', nameInput, {
          name: 'name',
          hint: 'Для бизнес-центра, например «БЦ «Сибирский»». Для МКД не заполняется.',
        }),
        A.field('Город', cityInput, { name: 'city' }),
        A.field('Улица', streetInput, { name: 'street' }),
        A.field('Номер дома', numberInput, { name: 'house_number' }),
        A.field('Год постройки', yearInput, { name: 'year_built' }),
        A.field('Этажность', floorsInput, { name: 'floors' }),
        A.field('Общая площадь, м²', areaInput, { name: 'total_area' }),
        A.field('Кадастровый номер', cadastralInput, { name: 'cadastral_number' }),
        A.field('Порядок сортировки', sortInput, { name: 'sort_order', hint: 'Меньшее число — выше в списке.' }),
        A.el('div', { class: 'span-2' }, activeCheckbox),
        A.field('Фотография', photoBlock, { name: 'photo', span: 2 }),
      ]);

      const modal = A.openFormModal({
        title: isNew ? 'Новый дом' : 'Редактирование дома',
        body: form,
        submitLabel: isNew ? 'Создать' : 'Сохранить',
        async onSubmit(handle) {
          const values = handle.values();
          const data = new FormData();
          data.append('kind', values.kind);
          data.append('name', values.name);
          data.append('city', values.city);
          data.append('street', values.street);
          data.append('house_number', values.house_number);
          data.append('year_built', values.year_built);
          data.append('floors', values.floors);
          data.append('total_area', values.total_area);
          data.append('cadastral_number', values.cadastral_number);
          data.append('sort_order', values.sort_order);
          data.append('is_active', values.is_active === 'on' ? 'on' : '0');

          const file = values.photo;
          if (file instanceof File && file.size) data.append('photo', file);
          if (values.remove_photo === 'on') data.append('remove_photo', '1');

          handle.setBusy(true);
          try {
            if (isNew) {
              await A.api.request('POST', '/admin/houses', { form: data });
            } else {
              await A.api.request('PUT', `/admin/houses/${current.id}`, { form: data });
            }
            A.toast(isNew ? 'Дом добавлен' : 'Изменения сохранены');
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

  views.houses = { title: 'Дома', render };
})();
