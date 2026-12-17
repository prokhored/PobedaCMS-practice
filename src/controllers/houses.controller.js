const housesRepo = require('../repositories/houses.repository');
const documentsRepo = require('../repositories/documents.repository');
const housesService = require('../services/houses.service');
const documentsService = require('../services/documents.service');
const { parseSlug } = require('../utils/params');
const { ApiError } = require('../utils/api-error');

async function list(req, res) {
  const rows = await housesRepo.listActive();
  res.json({
    data: rows.map((row) => housesService.toPublic(row)),
    meta: { total: rows.length },
  });
}

async function detail(req, res) {
  const slug = parseSlug(req.params.slug, 'Slug дома');
  const house = await housesRepo.findActiveBySlug(slug);
  if (!house) throw ApiError.notFound('Дом не найден');

  const documents = await documentsRepo.findByHouse(house.id);
  res.json({
    data: housesService.toPublic(house, {
      documents: documents.map((doc) => documentsService.toPublic(doc)),
    }),
  });
}

module.exports = { list, detail };
