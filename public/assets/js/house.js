// Страница дома: фото, характеристики, документы и кнопки — как на оригинале.
(function () {
  'use strict';

  const { apiGet, el, clear, formatSize, queryParam } = window.Pobeda;

  const title = document.getElementById('pagetitle');
  const box = document.getElementById('house-detail');

  function dash(value) {
    return value === null || value === undefined || value === '' ? '—' : value;
  }

  // Площадь на оригинале выводится с запятой и двумя знаками: 5 669,40.
  function formatArea(value) {
    if (value === null || value === undefined) return '—';
    const [whole, fraction = '00'] = Number(value).toFixed(2).split('.');
    return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${fraction}`;
  }

  function propsTable(house) {
    const rows = [
      ['Год постройки', dash(house.year_built)],
      ['Количество этажей', dash(house.floors)],
      ['Общая площадь дома, м²', formatArea(house.total_area)],
      ['Кадастровый номер', dash(house.cadastral_number)],
    ];

    return el('table', { class: 'props' }, rows.map(([name, value]) => el('tr', {}, [
      el('td', { text: name }),
      el('td', { text: String(value) }),
    ])));
  }

  function documentsList(documents) {
    if (!documents.length) {
      return el('p', { class: 'muted', text: 'Документы по этому дому не опубликованы.' });
    }

    return el('ul', { class: 'house-docs' }, documents.map((doc) => el('li', {}, doc.file
      ? el('a', {
        href: doc.file.url,
        title: 'Скачать',
        target: '_blank',
        rel: 'noopener',
        text: `${doc.title} (${formatSize(doc.file.size)})`,
      })
      : el('span', { class: 'muted', text: `${doc.title} — файл недоступен` }))));
  }

  function render(house) {
    title.textContent = house.title;
    document.title = `${house.title} — УК «ПОБЕДА»`;

    clear(box);

    const photo = house.photo_url
      ? el('img', { src: house.photo_url, alt: house.title, class: 'house-photo' })
      : el('p', { class: 'muted', text: 'Фотография не загружена.' });

    box.appendChild(el('div', { class: 'house-columns' }, [
      el('div', {}, photo),
      el('div', {}, [el('h3', {}, el('b', { text: 'О доме' })), propsTable(house)]),
      el('div', {}, [el('h3', {}, el('b', { text: 'Документы' })), documentsList(house.documents)]),
    ]));

    const actions = [
      el('a', { class: 'button', href: '/personal.html', text: 'Войти в личный кабинет' }),
      house.has_debtors_file
        ? el('a', { class: 'button secondary', href: '#', text: 'Смотреть список должников' })
        : el('span', { class: 'muted', text: 'Список должников по дому не опубликован' }),
      el('a', { class: 'button secondary', href: '/houses.html', text: 'Вернуться к списку домов' }),
    ];

    box.appendChild(el('div', { class: 'house-actions' }, actions));
    box.appendChild(el('p', {}, el('a', { href: '/appeal.html', text: 'Сообщить о проблеме по этому дому' })));
  }

  async function start() {
    const slug = queryParam('slug');
    if (!slug) {
      title.textContent = 'Дом не найден';
      box.appendChild(el('p', { class: 'muted', text: 'В ссылке нет адреса дома.' }));
      return;
    }

    try {
      const { data } = await apiGet(`/houses/${encodeURIComponent(slug)}`);
      render(data);
    } catch (error) {
      title.textContent = 'Дом не найден';
      box.appendChild(el('p', { class: 'muted', text: error.message }));
    }
  }

  start();
})();
