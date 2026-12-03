// Налаштування застосунку Express. Поки що це каркас: маршрутів ще немає,
// тому на будь-який запит сервер відповідає 404 у форматі JSON.

const express = require('express');
const { notFound, errorHandler } = require('./errors');

function createApp(photoDir) {
  const app = express();

  // Розбирає тіло з Content-Type: application/json у req.body
  app.use(express.json());

  // Неіснуючий шлях → 404, будь-яка помилка → однаковий JSON
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
