// Точка входу: читає аргументи командного рядка, готує директорію для фото,
// перевіряє з'єднання з базою і запускає сервер.

// Підвантажує змінні з файлу .env у process.env (якщо файл є — при запуску без Docker)
require('dotenv').config({ quiet: true });

const fs = require('fs');
const path = require('path');
const { program } = require('commander');

// -h у commander за замовчуванням означає довідку, а нам він потрібен для host.
// Тому довідку залишаємо лише як --help.
program
  .name('inventory')
  .description('Сервіс інвентаризації')
  .helpOption('--help', 'показати довідку')
  .requiredOption('-h, --host <host>', 'адреса сервера')
  .requiredOption('-p, --port <port>', 'порт сервера')
  .requiredOption('-d, --dir <path>', 'директорія для файлів фото')
  .parse();

const options = program.opts();

// Порт має бути цілим числом 1–65535
const port = Number(options.port);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  program.error(`error: порт має бути числом від 1 до 65535, отримано "${options.port}"`);
}

// Абсолютний шлях до директорії фото; якщо її ще немає — створюємо (разом із батьківськими)
const photoDir = path.resolve(options.dir);
fs.mkdirSync(photoDir, { recursive: true });

// Підключаємо модулі, що використовують змінні середовища, вже після dotenv
const db = require('./db');
const createApp = require('./app');

async function start() {
  // Перевіряємо, що база доступна, ще до старту сервера
  try {
    const { version } = await db.one('SELECT version()');
    console.log(`Підключено до бази: ${version.split(',')[0]}`);
  } catch (err) {
    console.error(`Не вдалося підключитися до бази: ${err.message}`);
    process.exit(1);
  }

  const app = createApp(photoDir);
  app.listen(port, options.host, () => {
    console.log(`Сервер працює на http://${options.host}:${port}`);
    console.log(`Директорія фото: ${photoDir}`);
    console.log(`Документація: http://localhost:${port}/docs`);
  });
}

start();
