// Ошибка прикладного уровня: HTTP-статус, машинный код и текст для клиента.
// Всё, что не ApiError, считается внутренней ошибкой и наружу не отдаётся.
class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }

  static badRequest(message, fields) {
    return new ApiError(400, 'bad_request', message, fields);
  }

  static validation(fields, message = 'Проверьте заполнение полей') {
    return new ApiError(400, 'validation_error', message, fields);
  }

  static unauthorized(message = 'Требуется авторизация') {
    return new ApiError(401, 'unauthorized', message);
  }

  static forbidden(message = 'Недостаточно прав') {
    return new ApiError(403, 'forbidden', message);
  }

  static notFound(message = 'Запись не найдена') {
    return new ApiError(404, 'not_found', message);
  }

  static conflict(message = 'Запись уже существует') {
    return new ApiError(409, 'conflict', message);
  }

  static tooManyRequests(message = 'Слишком много запросов, попробуйте позже') {
    return new ApiError(429, 'too_many_requests', message);
  }
}

module.exports = { ApiError };
