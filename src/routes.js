// Маршрути сервісу інвентаризації. Кожен маршрут відповідає рядку таблиці API в README.md.

const path = require('path');
const express = require('express');
const db = require('./db');
const { HttpError, methodNotAllowed } = require('./errors');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// Допоміжні функції 

// Перетворює id з запиту на ціле число. Якщо це не додатне ціле — помилка 400.
function parseId(value) {
  if (typeof value !== 'string' || !/^\d{1,9}$/.test(value) || Number(value) < 1) {
    throw new HttpError(400, 'Ідентифікатор має бути додатним цілим числом');
  }
  return Number(value);
}

// Перевіряє назву: рядок, не порожній після обрізання пробілів, до 200 символів
function checkName(name) {
  if (typeof name !== 'string' || name.trim() === '') {
    throw new HttpError(400, "Поле name обов'язкове і не може бути порожнім");
  }
  if (name.trim().length > 200) {
    throw new HttpError(400, 'Поле name задовге (максимум 200 символів)');
  }
  return name.trim();
}

// Перевіряє опис: якщо переданий — має бути рядком
function checkDescription(description) {
  if (typeof description !== 'string') {
    throw new HttpError(400, 'Поле description має бути рядком');
  }
  return description.trim();
}

// Перевіряє, що завантажений файл — справжнє зображення. Повертає його формат.
function checkImage(file) {
  if (!file) {
    throw new HttpError(400, 'Файл photo не передано');
  }
  const type = detectImage(file.buffer);
  if (!type) {
    throw new HttpError(400, 'Файл не є зображенням (дозволено JPEG, PNG, GIF, WebP)');
  }
  return type;
}

// Шукає річ у базі. Якщо її немає — помилка 404.
async function findItem(id) {
  // $1 — параметр запиту: pg-promise сам безпечно підставить значення (захист від SQL-ін'єкцій)
  const item = await db.oneOrNone('SELECT * FROM items WHERE id = $1', [id]);
  if (!item) {
    throw new HttpError(404, `Річ з id ${id} не знайдено`);
  }
  return item;
}

// Повна адреса сервера, з якою звертався клієнт, наприклад http://localhost:8080
function baseUrl(req) {
  return `${req.protocol}://${req.get('host')}`;
}

// Рядок з бази → JSON для клієнта. Замість імені файлу віддаємо посилання на фото.
function toJson(req, item) {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    photo_url: item.photo ? `${baseUrl(req)}/inventory/${item.id}/photo` : null,
    created_at: item.created_at,
  };
}

// Маршрути

// Функція отримує директорію фото (з аргументу командного рядка) і повертає router
function createRouter(photoDir) {
  const router = express.Router();

  // Форма реєстрації
  router.route('/RegisterForm.html')
    .get((req, res) => res.sendFile(path.join(PUBLIC_DIR, 'RegisterForm.html')))
    .all(methodNotAllowed(['GET']));

  // Форма пошуку
  router.route('/SearchForm.html')
    .get((req, res) => res.sendFile(path.join(PUBLIC_DIR, 'SearchForm.html')))
    .all(methodNotAllowed(['GET']));

  return router;
}

module.exports = createRouter;
