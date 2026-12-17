// Общие помощники админки: запросы к API с CSRF-токеном, построение DOM,
// модальные окна, уведомления и форматирование значений.
(function (global) {
  'use strict';

  const API_ROOT = '/api';

  class ApiError extends Error {
    constructor(status, code, message, fields) {
      super(message);
      this.status = status;
      this.code = code;
      this.fields = fields;
    }
  }

  let csrfToken = '';

  function setToken(token) {
    csrfToken = token || '';
  }

  function getToken() {
    return csrfToken;
  }

  async function request(method, path, options = {}) {
    const { params, json, form } = options;
    const url = new URL(API_ROOT + path, global.location.origin);

    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          url.searchParams.set(key, value);
        }
      });
    }

    const headers = { Accept: 'application/json' };
    let body;

    if (json !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(json);
    } else if (form) {
      body = form;
    }

    if (method !== 'GET' && method !== 'HEAD') {
      headers['X-CSRF-Token'] = csrfToken;
    }

    let response;
    try {
      response = await fetch(url, { method, headers, body, credentials: 'same-origin' });
    } catch {
      throw new ApiError(0, 'network_error', 'Нет связи с сервером. Проверьте подключение.');
    }

    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (!response.ok) {
      const error = payload?.error || {};
      throw new ApiError(
        response.status,
        error.code || 'http_error',
        error.message || `Ошибка запроса (${response.status})`,
        error.fields,
      );
    }

    return payload;
  }

  // ------------------------------------------------------------ DOM

  function el(tag, attrs, children) {
    const node = document.createElement(tag);

    if (attrs) {
      Object.entries(attrs).forEach(([key, value]) => {
        if (value === undefined || value === null || value === false) return;
        if (key === 'class') node.className = value;
        else if (key === 'text') node.textContent = value;
        else if (key === 'html') node.innerHTML = value; // только для статичной разметки
        else if (key.startsWith('on') && typeof value === 'function') {
          node.addEventListener(key.slice(2).toLowerCase(), value);
        } else if (key === 'dataset') {
          Object.entries(value).forEach(([dataKey, dataValue]) => {
            node.dataset[dataKey] = dataValue;
          });
        } else if (value === true) {
          node.setAttribute(key, '');
        } else {
          node.setAttribute(key, value);
        }
      });
    }

    if (children !== undefined && children !== null) {
      const list = Array.isArray(children) ? children : [children];
      list.forEach((child) => {
        if (child === null || child === undefined || child === false) return;
        node.append(child instanceof Node ? child : document.createTextNode(String(child)));
      });
    }

    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
    return node;
  }

  function qs(selector, root = document) {
    return root.querySelector(selector);
  }

  // ------------------------------------------------------------ формат

  const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

  function parseDate(value) {
    if (!value) return null;
    const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
    if (!match) return null;
    const [, year, month, day, hours, minutes] = match;
    return { year, month, day, hours, minutes, date: new Date(`${year}-${month}-${day}T${hours || '00'}:${minutes || '00'}:00`) };
  }

  // «2026-12-14 09:30» -> «14.12.2026 09:30»
  function fmtDateTime(value) {
    const parts = parseDate(value);
    if (!parts) return '—';
    const time = parts.hours ? ` ${parts.hours}:${parts.minutes}` : '';
    return `${parts.day}.${parts.month}.${parts.year}${time}`;
  }

  // «2026-12-14» -> «14 декабря 2026»
  function fmtDateLong(value) {
    const parts = parseDate(value);
    if (!parts) return '—';
    return `${Number(parts.day)} ${MONTHS[Number(parts.month) - 1]} ${parts.year}`;
  }

  // Для <input type="datetime-local">: «2026-12-14 09:30:00» -> «2026-12-14T09:30»
  function toDateTimeLocal(value) {
    const parts = parseDate(value);
    if (!parts) return '';
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hours || '00'}:${parts.minutes || '00'}`;
  }

  function fmtSize(bytes) {
    if (!bytes) return '—';
    if (bytes < 1024) return `${bytes} Б`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  }

  function plural(count, one, few, many) {
    const n = Math.abs(count) % 100;
    const n1 = n % 10;
    if (n > 10 && n < 20) return many;
    if (n1 > 1 && n1 < 5) return few;
    if (n1 === 1) return one;
    return many;
  }

  // ------------------------------------------------------------ уведомления

  let toastBox = null;

  function toast(message, type = 'success') {
    if (!toastBox) {
      toastBox = el('div', { class: 'toast-container' });
      document.body.append(toastBox);
    }

    const node = el('div', { class: `toast${type === 'error' ? ' is-error' : ''}`, text: message });
    toastBox.append(node);
    setTimeout(() => node.remove(), 4000);
  }

  // ------------------------------------------------------------ модальные окна

  function buildOverlay() {
    const overlay = el('div', { class: 'modal-overlay' });
    const modal = el('div', { class: 'modal' });
    overlay.append(modal);

    function close() {
      overlay.remove();
      document.removeEventListener('keydown', onKey);
      document.body.style.removeProperty('overflow');
    }

    function onKey(event) {
      if (event.key === 'Escape') close();
    }

    overlay.addEventListener('mousedown', (event) => {
      if (event.target === overlay) close();
    });
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';

    return { overlay, modal, close };
  }

  // Модальное окно с формой. body — массив полей; onSubmit получает объект значений.
  function openFormModal({ title, size, body, submitLabel = 'Сохранить', onSubmit }) {
    const { overlay, modal, close } = buildOverlay();
    if (size === 'small') modal.classList.add('is-small');

    const form = el('form', { novalidate: true });
    const bodyNode = el('div', { class: 'modal-body' });

    const list = Array.isArray(body) ? body : [body];
    list.forEach((node) => node && bodyNode.append(node));

    const errorBox = el('div', { class: 'form-error', hidden: true });
    bodyNode.prepend(errorBox);

    const submitBtn = el('button', { class: 'btn', type: 'submit', text: submitLabel });
    const cancelBtn = el('button', { class: 'btn btn-secondary', type: 'button', text: 'Отмена' });

    const header = el('div', { class: 'modal-header' }, [
      el('h2', { text: title }),
      el('button', { class: 'modal-close', type: 'button', 'aria-label': 'Закрыть', text: '×', onclick: close }),
    ]);

    const footer = el('div', { class: 'modal-footer' }, [cancelBtn, submitBtn]);
    cancelBtn.addEventListener('click', close);

    form.append(header, bodyNode, footer);
    modal.append(form);
    document.body.append(overlay);

    const handle = {
      close,
      overlay,
      form,
      values() {
        const data = {};
        new FormData(form).forEach((value, key) => {
          if (key in data) {
            data[key] = [].concat(data[key], value);
          } else {
            data[key] = value;
          }
        });
        return data;
      },
      showError(message) {
        errorBox.textContent = message;
        errorBox.hidden = false;
        bodyNode.scrollTop = 0;
        overlay.scrollTop = 0;
      },
      showFieldErrors(fields) {
        form.querySelectorAll('.field.has-error').forEach((field) => {
          field.classList.remove('has-error');
          const hint = field.querySelector('.field-error');
          if (hint) hint.remove();
        });
        if (!fields) return;

        Object.entries(fields).forEach(([name, message]) => {
          const field = form.querySelector(`.field[data-name="${name}"]`);
          if (!field) return;
          field.classList.add('has-error');
          field.append(el('div', { class: 'field-error', text: message }));
        });

        const first = form.querySelector('.field.has-error input, .field.has-error select, .field.has-error textarea');
        if (first) first.focus();
      },
      setBusy(busy) {
        submitBtn.disabled = busy;
        cancelBtn.disabled = busy;
        submitBtn.textContent = busy ? 'Сохраняем…' : submitLabel;
      },
    };

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      handle.showFieldErrors(null);
      errorBox.hidden = true;
      onSubmit(handle);
    });

    const initial = form.querySelector('input:not([type="hidden"]), select, textarea');
    if (initial) initial.focus();

    return handle;
  }

  // Небольшое окно подтверждения: возвращает Promise<boolean>.
  function confirmDialog({ title, message, confirmLabel = 'Удалить', danger = true }) {
    return new Promise((resolve) => {
      const { overlay, modal, close } = buildOverlay();
      modal.classList.add('is-small');

      let settled = false;
      function finish(result) {
        if (settled) return;
        settled = true;
        close();
        resolve(result);
      }

      const ok = el('button', {
        class: `btn${danger ? ' btn-danger' : ''}`,
        type: 'button',
        text: confirmLabel,
        onclick: () => finish(true),
      });
      const cancel = el('button', {
        class: 'btn btn-secondary',
        type: 'button',
        text: 'Отмена',
        onclick: () => finish(false),
      });

      modal.append(
        el('div', { class: 'modal-header' }, [
          el('h2', { text: title }),
          el('button', { class: 'modal-close', type: 'button', 'aria-label': 'Закрыть', text: '×', onclick: () => finish(false) }),
        ]),
        el('div', { class: 'modal-body' }, el('p', { text: message })),
        el('div', { class: 'modal-footer' }, [cancel, ok]),
      );

      document.body.append(overlay);
      ok.focus();
    });
  }

  // ------------------------------------------------------------ поля формы

  // Обёртка поля: подпись, контрол, подсказка. data-name нужен для подсветки ошибок.
  function field(label, control, options = {}) {
    const wrapper = el('div', {
      class: `field${options.span === 2 ? ' span-2' : ''}`,
      dataset: { name: options.name || control.getAttribute('name') || '' },
    });
    if (label) wrapper.append(el('label', { text: label }));
    wrapper.append(control);
    if (options.hint) wrapper.append(el('div', { class: 'field-hint', text: options.hint }));
    return wrapper;
  }

  function textInput({ name, value = '', type = 'text', placeholder, required, min, max, step, autocomplete }) {
    return el('input', {
      type,
      name,
      value: value ?? '',
      placeholder,
      required: required ? true : undefined,
      min,
      max,
      step,
      autocomplete: autocomplete || 'off',
    });
  }

  function textArea({ name, value = '', rows = 6, placeholder }) {
    const area = el('textarea', { name, rows, placeholder });
    area.value = value ?? '';
    return area;
  }

  function selectInput({ name, options, value }) {
    const select = el('select', { name });
    options.forEach(([optionValue, label]) => {
      select.append(el('option', { value: optionValue, text: label }));
    });
    select.value = value === null || value === undefined ? '' : String(value);
    return select;
  }

  function checkboxRow({ name, label, checked, value = 'on' }) {
    const input = el('input', { type: 'checkbox', name, value });
    input.checked = Boolean(checked);
    return el('label', { class: 'checkbox-row' }, [input, el('span', { text: label })]);
  }

  // ------------------------------------------------------------ разное

  function statusBadge(status) {
    const map = {
      published: ['badge-published', 'Опубликовано'],
      draft: ['badge-draft', 'Черновик'],
      new: ['badge-new', 'Новая'],
      in_progress: ['badge-in-progress', 'В работе'],
      done: ['badge-done', 'Закрыта'],
      rejected: ['badge-rejected', 'Отклонена'],
    };
    const [className, label] = map[status] || ['badge-draft', status || '—'];
    return el('span', { class: `badge ${className}`, text: label });
  }

  function tagsView(tags) {
    if (!tags || !tags.length) return null;
    return el('div', { class: 'tag-list' }, tags.map((tag) => el('span', { class: 'tag', text: tag.name })));
  }

  // Пагинация для таблиц: назад, номера, вперёд.
  function pagination({ page, pages, onChange }) {
    const bar = el('div', { class: 'pagination' });

    const prev = el('button', { type: 'button', text: '‹', disabled: page <= 1 });
    prev.addEventListener('click', () => onChange(page - 1));
    bar.append(prev);

    const total = pages || 1;
    const start = Math.max(1, Math.min(page - 2, total - 4));
    const end = Math.min(total, start + 4);

    for (let index = start; index <= end; index += 1) {
      const button = el('button', {
        type: 'button',
        text: String(index),
        class: index === page ? 'is-active' : '',
      });
      button.addEventListener('click', () => onChange(index));
      bar.append(button);
    }

    const next = el('button', { type: 'button', text: '›', disabled: page >= total });
    next.addEventListener('click', () => onChange(page + 1));
    bar.append(next);

    return bar;
  }

  function emptyRow(colspan, text = 'Ничего не найдено') {
    return el('tr', {}, el('td', { colspan, class: 'empty', text }));
  }

  global.Admin = {
    ApiError,
    api: {
      request,
      get: (path, params) => request('GET', path, { params }),
      post: (path, json, options) => request('POST', path, { ...options, json }),
      put: (path, json, options) => request('PUT', path, { ...options, json }),
      del: (path, options) => request('DELETE', path, options),
      setToken,
      getToken,
    },
    el,
    clear,
    qs,
    fmtDateTime,
    fmtDateLong,
    toDateTimeLocal,
    fmtSize,
    plural,
    toast,
    openFormModal,
    confirmDialog,
    field,
    textInput,
    textArea,
    selectInput,
    checkboxRow,
    statusBadge,
    tagsView,
    pagination,
    emptyRow,
  };
})(window);
