// Маршрути сервісу інвентаризації. Кожен маршрут відповідає рядку таблиці API в README.md.

const path = require('path');
const express = require('express');
const db = require('./db');
const { HttpError, methodNotAllowed } = require('./errors');
const { upload, detectImage, mimeByFileName, savePhoto, deletePhoto } = require('./photos');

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

  // Реєстрація нової речі (форма multipart/form-data: inventory_name, description, photo)
  router.route('/register')
    .post(upload.single('photo'), async (req, res) => {
      // Реєстрація приймає лише формат форми з файлом
      if (!req.is('multipart/form-data')) {
        throw new HttpError(400, 'Очікується тіло у форматі multipart/form-data');
      }
      const body = req.body || {};
      const name = checkName(body.inventory_name);
      const description = body.description === undefined ? '' : checkDescription(body.description);

      // Фото необов'язкове. Порожнє поле файлу у формі multer пропускає (req.file немає).
      let photo = null;
      if (req.file) {
        const type = checkImage(req.file);
        photo = await savePhoto(photoDir, req.file.buffer, type);
      }

      let item;
      try {
        item = await db.one(
          'INSERT INTO items (name, description, photo) VALUES ($1, $2, $3) RETURNING *',
          [name, description, photo],
        );
      } catch (err) {
        // Запис у базу не вдався — прибираємо щойно збережений файл, щоб не лишався "сиротою"
        await deletePhoto(photoDir, photo);
        throw err;
      }

      // 201 Created + заголовок Location з адресою нової речі
      res.status(201).location(`/inventory/${item.id}`).json(toJson(req, item));
    })
    .all(methodNotAllowed(['POST']));

  // Перелік усіх речей
  router.route('/inventory')
    .get(async (req, res) => {
      const items = await db.any('SELECT * FROM items ORDER BY id');
      res.json(items.map((item) => toJson(req, item)));
    })
    .all(methodNotAllowed(['GET']));

    // Одна річ: отримати, змінити назву/опис, видалити
  router.route('/inventory/:id')
    .get(async (req, res) => {
      const item = await findItem(parseId(req.params.id));
      res.json(toJson(req, item));
    })
    .patch(async (req, res) => {
      const id = parseId(req.params.id);
      const body = req.body;

      // express.json розбирає лише Content-Type: application/json, інакше body буде undefined
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new HttpError(400, 'Очікується JSON-об\'єкт з полями name та/або description');
      }
      // Клієнт може змінити лише name і description. id, photo, created_at формує сервер.
      const extra = Object.keys(body).filter((key) => key !== 'name' && key !== 'description');
      if (extra.length > 0) {
        throw new HttpError(400, `Ці поля не можна змінювати: ${extra.join(', ')}`);
      }
      if (body.name === undefined && body.description === undefined) {
        throw new HttpError(400, 'Передайте хоча б одне поле: name або description');
      }

      const item = await findItem(id);
      const name = body.name === undefined ? item.name : checkName(body.name);
      const description = body.description === undefined ? item.description : checkDescription(body.description);

      const updated = await db.one(
        'UPDATE items SET name = $1, description = $2 WHERE id = $3 RETURNING *',
        [name, description, id],
      );
      res.json(toJson(req, updated));
    })
    .delete(async (req, res) => {
      const id = parseId(req.params.id);
      const deleted = await db.oneOrNone('DELETE FROM items WHERE id = $1 RETURNING *', [id]);
      if (!deleted) {
        throw new HttpError(404, `Річ з id ${id} не знайдено`);
      }
      // Разом з річчю видаляємо і її фото з диска
      await deletePhoto(photoDir, deleted.photo);
      res.status(204).end();
    })
    .all(methodNotAllowed(['GET', 'PATCH', 'DELETE']));

  // Фото речі як підресурс: отримати і замінити
  router.route('/inventory/:id/photo')
    .get(async (req, res) => {
      const item = await findItem(parseId(req.params.id));
      if (!item.photo) {
        throw new HttpError(404, `У речі з id ${item.id} ще немає фото`);
      }
      // Content-Type: image/... і БЕЗ Content-Disposition: attachment —
      // тому браузер показує зображення, а не пропонує його завантажити
      res.type(mimeByFileName(item.photo));
      res.sendFile(path.join(photoDir, item.photo));
    })
    .put(upload.single('photo'), async (req, res) => {
      const id = parseId(req.params.id);
      if (!req.is('multipart/form-data')) {
        throw new HttpError(400, 'Очікується тіло у форматі multipart/form-data з полем photo');
      }
      const type = checkImage(req.file);
      const item = await findItem(id);

      const newPhoto = await savePhoto(photoDir, req.file.buffer, type);
      const updated = await db.one(
        'UPDATE items SET photo = $1 WHERE id = $2 RETURNING *',
        [newPhoto, id],
      );
      // Старе фото більше нікому не потрібне — видаляємо файл
      await deletePhoto(photoDir, item.photo);
      res.json(toJson(req, updated));
    })
    .all(methodNotAllowed(['GET', 'PUT']));

  // Пошук через форму пошуку: GET /search?id=1&includePhoto=on
  router.route('/search')
    .get(async (req, res) => {
      if (req.query.id === undefined || req.query.id === '') {
        throw new HttpError(400, 'Параметр id обов\'язковий');
      }
      const item = await findItem(parseId(req.query.id));
      const result = toJson(req, item);

      // Вимкнений прапорець браузер НЕ надсилає взагалі, увімкнений — includePhoto=on
      if (req.query.includePhoto === undefined) {
        delete result.photo_url;
      }
      res.json(result);
    })
    .all(methodNotAllowed(['GET']));

  return router;
}

module.exports = createRouter;
