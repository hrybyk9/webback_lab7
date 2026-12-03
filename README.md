# webback_lab7 — Сервіс інвентаризації

Лабораторна робота №7 з веб-програмування на стороні сервера.
Веб-сервіс на Express.js 5 для обліку речей (назва, опис, фото): дані зберігаються в PostgreSQL,
фото — файлами на диску, усе працює в Docker.

## Запуск

Потрібні Git і Docker Desktop.

```bash
git clone https://github.com/hrybyk9/webback_lab7.git
cd webback_lab7
cp .env.sample .env        # і впишіть свій пароль у POSTGRES_PASSWORD
docker compose up --build
```

| Адреса | Що там |
|---|---|
| http://localhost:8080/RegisterForm.html | форма реєстрації речі |
| http://localhost:8080/SearchForm.html | форма пошуку речі |
| http://localhost:8080/docs | документація Swagger UI |
| `localhost:9229` | інспектор Node.js (Chrome → `chrome://inspect`) |

Зупинка: `docker compose down` (дані й фото зберігаються в томах `pgdata` і `photos`).
Повне очищення разом з даними: `docker compose down --volumes`.

Аргументи програми (обов'язкові): `-h, --host <host>`, `-p, --port <port>`, `-d, --dir <path>`.
У Docker їх значення беруться з `.env` (`HOST`, `PORT`, `PHOTO_DIR`).

Тести: імпортуйте `collection.json` у Postman (змінна колекції `baseUrl`).

## Таблиця API

Ресурси: **річ** `/inventory/{id}` і її **фото** — підресурс `/inventory/{id}/photo`.
`{id}` — додатне ціле число, його формує база.

| № | Дія | Метод і шлях | Тіло запиту (Content-Type) | Успіх | Помилки |
|---|---|---|---|---|---|
| — | Форма реєстрації | `GET /RegisterForm.html` | — | 200 `text/html` | 405 |
| — | Форма пошуку | `GET /SearchForm.html` | — | 200 `text/html` | 405 |
| 1 | Зареєструвати річ | `POST /register` | `multipart/form-data` | 201 `Item`, заголовок `Location` | 400, 405, 413 |
| 2 | Перелік речей | `GET /inventory` | — | 200 масив `Item` | 405 |
| 3 | Одна річ | `GET /inventory/{id}` | — | 200 `Item` | 400, 404, 405 |
| 4 | Змінити назву/опис | `PATCH /inventory/{id}` | `application/json` | 200 `Item` | 400, 404, 405 |
| 5 | Отримати фото | `GET /inventory/{id}/photo` | — | 200 `image/jpeg` \| `image/png` \| `image/gif` \| `image/webp` | 400, 404, 405 |
| 6 | Замінити фото | `PUT /inventory/{id}/photo` | `multipart/form-data` | 200 `Item` | 400, 404, 405, 413 |
| 7 | Видалити річ | `DELETE /inventory/{id}` | — | 204 без тіла | 400, 404, 405 |
| 8 | Пошук за id | `GET /search?id={id}[&includePhoto=on]` | — (рядок запиту) | 200 `SearchResult` | 400, 404, 405 |

Метод, не вказаний для існуючого шляху, → **405** із заголовком `Allow` (наприклад, `Allow: GET, PATCH, DELETE`).
Неіснуючий шлях → **404**.

### Дані

**Поля тіла `POST /register`** (`multipart/form-data`, як надсилає форма):

| Поле | Тип | Обов'язкове | Примітка |
|---|---|---|---|
| `inventory_name` | рядок | так | не порожній, до 200 символів |
| `description` | рядок | ні | за замовчуванням `""` |
| `photo` | файл | ні | JPEG/PNG/GIF/WebP, до 5 МБ |

**Поля тіла `PATCH /inventory/{id}`** (`application/json`): `name` (рядок, не порожній), `description` (рядок).
Потрібне хоча б одне. Будь-які інші поля → 400.

**Поле тіла `PUT /inventory/{id}/photo`** (`multipart/form-data`): `photo` — файл, обов'язковий.

**Параметри `GET /search`:** `id` (ціле, обов'язковий), `includePhoto` (необов'язковий; якщо є — у відповідь додається `photo_url`).
Вимкнений прапорець браузер не надсилає зовсім.

**`Item`** — відповідь з річчю (усі поля формує сервер, клієнт не може змінити `id`, `photo_url`, `created_at`):

| Поле | Тип | Опис |
|---|---|---|
| `id` | ціле | ідентифікатор |
| `name` | рядок | назва |
| `description` | рядок | опис |
| `photo_url` | рядок або `null` | повне посилання на фото, `null` — фото немає |
| `created_at` | рядок (дата-час ISO 8601) | час реєстрації |

**`SearchResult`** — те саме, що `Item`, але `photo_url` є лише з `includePhoto`.

**Помилка** — однаковий формат для всіх операцій:

```json
{ "error": "NOT_FOUND", "message": "Річ з id 99 не знайдено" }
```

| Код | `error` | Коли |
|---|---|---|
| 400 | `BAD_REQUEST` | `id` не додатне ціле; немає назви або вона порожня; файл не зображення; немає файлу при заміні фото; зайві поля чи порожній об'єкт у PATCH; зламаний JSON; не той Content-Type |
| 404 | `NOT_FOUND` | речі немає; фото ще не завантажене; шлях не існує |
| 405 | `METHOD_NOT_ALLOWED` | метод не підтримується для шляху (+ заголовок `Allow`) |
| 413 | `PAYLOAD_TOO_LARGE` | файл більший за 5 МБ |
| 500 | `INTERNAL_ERROR` | непередбачена помилка сервера |

### Фото

- Зберігаються файлами в директорії з аргументу `--dir` під випадковим іменем `<uuid>.<розширення>`; у базі лише ім'я файлу.
- Тип визначається за першими байтами файлу, а не за типом, який повідомив клієнт.
- Річ можна зареєструвати без фото і додати його пізніше через `PUT /inventory/{id}/photo`.
- Під час заміни або видалення речі старий файл видаляється.
