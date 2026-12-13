// Общие помощники публичной части: запросы к API и безопасное построение DOM.
// Данные из базы вставляются через textContent, а не innerHTML —
// поэтому HTML из админки не может выполнить скрипт на странице.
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

  async function apiGet(path, params) {
    const url = new URL(API_ROOT + path, global.location.origin);
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          url.searchParams.set(key, value);
        }
      });
    }

    let response;
    try {
      response = await fetch(url, { headers: { Accept: 'application/json' } });
    } catch {
      throw new ApiError(0, 'network_error', 'Не удалось связаться с сервером');
    }

    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const error = body && body.error;
      throw new ApiError(
        response.status,
        error ? error.code : 'http_error',
        error ? error.message : 'Ошибка запроса',
        error ? error.fields : undefined,
      );
    }
    return body;
  }

  // Короткий конструктор элемента: el('a', { href: '/news.html' }, 'Новости').
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.entries(attrs).forEach(([key, value]) => {
        if (value === undefined || value === null || value === false) return;
        if (key === 'text') node.textContent = value;
        else if (key === 'class') node.className = value;
        else if (key === 'dataset') Object.assign(node.dataset, value);
        else node.setAttribute(key, value);
      });
    }
    (Array.isArray(children) ? children : children ? [children] : []).forEach((child) => {
      if (child === null || child === undefined) return;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
    return node;
  }

  // '2024-11-18 10:00:00' → '18.11.2024'
  function formatDate(value) {
    if (!value) return '';
    const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return match ? `${match[3]}.${match[2]}.${match[1]}` : String(value);
  }

  function formatSize(bytes) {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} Б`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  }

  function queryParam(name) {
    return new URL(global.location.href).searchParams.get(name);
  }

  function message(container, text, isError) {
    const box = el('div', { class: `form-message${isError ? ' error' : ''}`, text });
    container.insertBefore(box, container.firstChild);
    return box;
  }

  global.Pobeda = { apiGet, el, clear, formatDate, formatSize, queryParam, message, ApiError };
})(window);
