// Страница новости: открывается по id, как в ссылках со списка и поиска.
(function () {
  'use strict';

  const { apiGet, el, clear, formatDate, queryParam } = window.Pobeda;

  const box = document.getElementById('news-item');
  const title = document.getElementById('pagetitle');

  function render(item) {
    title.textContent = item.title;
    document.title = `${item.title} — УК «ПОБЕДА»`;

    clear(box);
    box.appendChild(el('div', { class: 'news-date-time', text: formatDate(item.published_at) }));

    // Текст новости — HTML из CMS: он вставляется как есть, как и на оригинале.
    const content = el('div', { class: 'news-detail' });
    content.innerHTML = item.content || '';
    box.appendChild(content);

    if (/^https?:\/\//.test(item.source_url || '')) {
      box.appendChild(el('p', { class: 'news-source' }, [
        el('span', { class: 'muted', text: 'Источник: ' }),
        el('a', { href: item.source_url, text: item.source_url, target: '_blank', rel: 'nofollow noopener' }),
      ]));
    }

    if (item.tags.length) {
      box.appendChild(el('div', { class: 'news-tags' }, [
        el('span', { class: 'muted', text: 'Темы: ' }),
        ...item.tags.map((tag) => el('a', {
          href: `/news.html?tag=${encodeURIComponent(tag.slug)}`,
          text: tag.name,
        })),
      ]));
    }
  }

  async function start() {
    const id = queryParam('id');
    if (!id) {
      title.textContent = 'Новость не найдена';
      clear(box).appendChild(el('p', { class: 'muted', text: 'В ссылке нет идентификатора новости.' }));
      return;
    }

    try {
      const { data } = await apiGet(`/news/${encodeURIComponent(id)}`);
      render(data);
    } catch (error) {
      title.textContent = 'Новость не найдена';
      clear(box).appendChild(el('p', { class: 'muted', text: error.message }));
    }
  }

  start();
})();
