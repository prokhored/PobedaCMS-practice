// Транслитерация для slug: кириллица в латиницу, всё лишнее — в дефисы.
// Так адреса новостей и домов остаются читаемыми и безопасными в URL.
const MAP = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

function translit(text) {
  return String(text ?? '')
    .toLowerCase()
    .split('')
    .map((char) => (MAP[char] !== undefined ? MAP[char] : char))
    .join('');
}

function slugify(text, maxLength = 60) {
  const slug = translit(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
  return slug || 'zapis';
}

module.exports = { translit, slugify };
