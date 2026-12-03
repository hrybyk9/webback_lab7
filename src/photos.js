// Робота з файлами фото: прийом файлу, перевірка, що це справді зображення,
// збереження на диск і видалення.

const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

// multer тримає файл у пам'яті (req.file.buffer), поки ми його не перевіримо.
// Так на диск не потрапляє ні сміття, ні файл від запиту з помилкою (наприклад, без назви).
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 }, // не більше 5 МБ і 1 файлу
});

// Допустимі формати. Тип визначаємо за першими байтами файлу ("магічні числа"),
// бо тип і розширення, які надсилає клієнт, можна підробити.
const IMAGE_TYPES = [
  { ext: '.jpg', mime: 'image/jpeg', check: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: '.png', mime: 'image/png', check: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: '.gif', mime: 'image/gif', check: (b) => b.subarray(0, 4).toString('ascii') === 'GIF8' },
  { ext: '.webp', mime: 'image/webp', check: (b) => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP' },
];

// Повертає опис формату або null, якщо це не зображення
function detectImage(buffer) {
  return IMAGE_TYPES.find((t) => buffer.length >= 12 && t.check(buffer)) || null;
}

// MIME-тип за розширенням збереженого файлу (для заголовка Content-Type)
function mimeByFileName(fileName) {
  const type = IMAGE_TYPES.find((t) => t.ext === path.extname(fileName));
  return type ? type.mime : 'application/octet-stream';
}

// Зберігає файл у директорію фото під випадковим ім'ям і повертає це ім'я.
// Ім'я, яке дав користувач, не використовуємо: воно може містити "../" чи збігатися з іншим.
async function savePhoto(photoDir, buffer, type) {
  const fileName = crypto.randomUUID() + type.ext;
  await fs.writeFile(path.join(photoDir, fileName), buffer);
  return fileName;
}

// Видаляє старе фото. Якщо файлу вже немає — не вважаємо це помилкою.
async function deletePhoto(photoDir, fileName) {
  if (!fileName) return;
  await fs.rm(path.join(photoDir, fileName), { force: true });
}

module.exports = { upload, detectImage, mimeByFileName, savePhoto, deletePhoto };
