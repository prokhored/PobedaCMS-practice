// Главная: новости компании и дома в управлении подтягиваются из API.
(function () {
  'use strict';

  const { apiGet, el, clear, formatDate } = window.Pobeda;

  // Карточка дома одинакова на главной и на странице «Дома в управлении»,
  // поэтому строится в одном месте — в houses.js она не дублируется.
  function houseCard(house) {
    const image = house.photo_url
      ? el('img', { src: house.photo_url, alt: house.title, loading: 'lazy' })
      : null;

    return el('div', { class: 'house-card' }, [
      el('a', { href: `/house.html?slug=${encodeURIComponent(house.slug)}` }, [
        house.address.short,
        image ? el('br') : null,
        image,
      ]),
    ]);
  }

  async function loadNews() {
    const box = document.getElementById('home-news');
    if (!box) return;

    try {
      const { data } = await apiGet('/news', { limit: 5 });
      clear(box);
      if (!data.length) {
        box.appendChild(el('p', { class: 'muted', text: 'Новостей пока нет.' }));
        return;
      }
      data.forEach((item) => {
        box.appendChild(el('div', { class: 'list-item' }, [
          el('span', { class: 'date-time', text: formatDate(item.published_at) }),
          el('h3', {}, el('a', { href: `/news-item.html?id=${item.id}`, text: item.title })),
          el('div', { class: 'list-item-text', text: item.excerpt || '' }),
        ]));
      });
    } catch (error) {
      clear(box).appendChild(el('p', { class: 'muted', text: error.message }));
    }
  }

  async function loadHouses() {
    const box = document.getElementById('home-houses');
    if (!box) return;

    try {
      const { data } = await apiGet('/houses');
      clear(box);
      data.forEach((house) => box.appendChild(houseCard(house)));
    } catch (error) {
      clear(box).appendChild(el('p', { class: 'muted', text: error.message }));
    }
  }

  loadNews();
  loadHouses();
})();
