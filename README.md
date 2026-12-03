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
