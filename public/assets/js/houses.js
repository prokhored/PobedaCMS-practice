// Дома в управлении: сетка карточек, как на оригинале (фото 160×160).
(function () {
  'use strict';

  const { apiGet, el, clear, queryParam } = window.Pobeda;

  function buildCard(house) {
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

  async function start() {
    const box = document.getElementById('houses-list');
    if (!box) return;

    try {
      const { data } = await apiGet('/houses');
      clear(box);
      data.forEach((house) => box.appendChild(buildCard(house)));

      // Ссылка с поиска ведёт на /houses.html?slug= — прокручиваем к нужной карточке.
      const slug = queryParam('slug');
      if (slug) {
        const index = data.findIndex((house) => house.slug === slug);
        const card = index >= 0 ? box.children[index] : null;
        if (card) {
          card.classList.add('highlight');
          card.scrollIntoView({ block: 'center' });
        }
      }
    } catch (error) {
      clear(box).appendChild(el('p', { class: 'muted', text: error.message }));
    }
  }

  start();
})();
