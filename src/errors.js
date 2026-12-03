// Усе, що стосується помилок: власний клас помилки,
// відповідь 405 і middleware, яке формує однакову JSON-відповідь з помилкою.

const multer = require('multer');

// Помилка з HTTP-кодом. У маршрутах пишемо: throw new HttpError(404, 'Річ не знайдено')
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Машинно-читабельний тип помилки для кожного коду (такий самий, як в openapi.yaml)
const ERROR_TYPES = {
  400: 'BAD_REQUEST',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  413: 'PAYLOAD_TOO_LARGE',
  500: 'INTERNAL_ERROR',
};

// Створює обробник для методів, яких шлях не підтримує.
// allowed — масив дозволених методів, вони йдуть у заголовок Allow.
function methodNotAllowed(allowed) {
  return (req, res) => {
    res.set('Allow', allowed.join(', '));
    sendError(res, 405, `Метод ${req.method} не підтримується для ${req.path}`);
  };
}

// Єдиний формат помилки для всіх операцій: { "error": "NOT_FOUND", "message": "..." }
function sendError(res, status, message) {
  res.status(status).json({ error: ERROR_TYPES[status] || 'ERROR', message });
}

// Обробник для неіснуючих шляхів (ставиться після всіх маршрутів)
function notFound(req, res) {
  sendError(res, 404, `Шлях ${req.path} не існує`);
}

// Middleware для помилок має РІВНО 4 параметри — так Express його розпізнає.
// У Express 5 помилка з async-обробника потрапляє сюди автоматично.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Наші власні помилки з кодом
  if (err instanceof HttpError) {
    return sendError(res, err.status, err.message);
  }
  // Помилки multer (розбір multipart/form-data)
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return sendError(res, 413, 'Файл завеликий (максимум 5 МБ)');
    }
    return sendError(res, 400, `Помилка завантаження файлу: ${err.message} (${err.field || ''})`);
  }
  // Зламаний JSON у тілі запиту (помилку кидає express.json)
  if (err.type === 'entity.parse.failed') {
    return sendError(res, 400, 'Тіло запиту — некоректний JSON');
  }
  // Усе інше — непередбачена помилка сервера
  console.error(err);
  sendError(res, 500, 'Внутрішня помилка сервера');
}

module.exports = { HttpError, methodNotAllowed, notFound, errorHandler };
