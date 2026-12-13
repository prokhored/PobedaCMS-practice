// Файл документа отдаётся только через /api/documents/:id/download,
// поэтому в ответе нет прямого пути из файловой системы — только флаг наличия.
function toPublic(document, extra = {}) {
  const hasFile = Boolean(document.file_path);

  return {
    id: document.id,
    title: document.title,
    doc_date: document.doc_date,
    category: document.category_id
      ? { id: document.category_id, name: document.category_name, slug: document.category_slug }
      : null,
    house_id: document.house_id,
    file: hasFile
      ? {
          name: document.file_name,
          size: document.file_size,
          mime_type: document.mime_type,
          url: `/api/documents/${document.id}/download`,
        }
      : null,
    ...extra,
  };
}

module.exports = { toPublic };
