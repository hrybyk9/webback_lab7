// Налаштування застосунку Express: middleware, Swagger UI, маршрути, обробка помилок.

const fs = require('fs');
const path = require('path');
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yaml');
const createRouter = require('./routes');
const { notFound, errorHandler } = require('./errors');

function createApp(photoDir) {
  const app = express();

  // Розбирає тіло з Content-Type: application/json у req.body (для PATCH)
  app.use(express.json());

  // Документація: читаємо openapi.yaml і показуємо його у Swagger UI за адресою /docs
  const spec = YAML.parse(fs.readFileSync(path.join(__dirname, '..', 'openapi.yaml'), 'utf8'));
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(spec));

  // Усі операції сервісу
  app.use(createRouter(photoDir));

  // Неіснуючий шлях → 404, будь-яка помилка → однаковий JSON
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
