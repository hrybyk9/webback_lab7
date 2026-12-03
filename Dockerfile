# Базовий образ з Node.js
FROM node:22-alpine

WORKDIR /app

# Спочатку копіюємо лише package*.json: якщо залежності не змінились,
# Docker візьме шар з npm ci з кешу і збирання буде швидким
COPY package*.json ./
# Встановлюємо ВСІ залежності, разом з devDependencies (потрібен nodemon)
RUN npm ci

# Решта файлів проєкту (що НЕ копіювати — див. .dockerignore)
COPY . .

# 8080 — сервер, 9229 — інспектор Node.js для відлагодження
EXPOSE 8080 9229

# Без аргументів програма покаже помилку; справжню команду запуску задає compose.yaml
CMD ["node", "src/main.js"]
