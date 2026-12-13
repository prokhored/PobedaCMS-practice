// Дом в базе хранится по частям адреса; заголовок и «короткий» адрес собираются здесь,
// чтобы публичная часть и админка показывали одно и то же.
function addressLine(house) {
  return `${house.city}, ${house.street}, д. ${house.house_number}`;
}

function title(house) {
  const address = addressLine(house);
  if (house.kind === 'building' && house.name) return `${house.name} ${address}`;
  return `МКД ${address}`;
}

function shortAddress(house) {
  return `${house.street}, д. ${house.house_number}`;
}

function photoUrl(house) {
  if (!house.photo_path) return null;
  return `/${String(house.photo_path).replace(/^\/+/, '')}`;
}

function toPublic(house, extra = {}) {
  return {
    id: house.id,
    slug: house.slug,
    kind: house.kind,
    name: house.name,
    title: title(house),
    address: {
      city: house.city,
      street: house.street,
      house_number: house.house_number,
      line: addressLine(house),
      short: shortAddress(house),
    },
    year_built: house.year_built,
    floors: house.floors,
    total_area: house.total_area === null ? null : Number(house.total_area),
    cadastral_number: house.cadastral_number,
    photo_url: photoUrl(house),
    has_debtors_file: Boolean(house.debtors_file),
    ...extra,
  };
}

module.exports = { toPublic, title, addressLine, shortAddress };
