#!/bin/bash
set -e

echo "=============================================="
echo "  Настройка сервера для PobedaCMS"
echo "=============================================="

# --- Цвета для вывода ---
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

log() { echo -e "${GREEN}[INFO]${NC} $1"; }
warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
err() { echo -e "${RED}[ERROR]${NC} $1"; }

# 1. Обновление пакетов
log "Обновление пакетов системы..."
apt-get update -y
apt-get upgrade -y

# 2. Установка Node.js 20 LTS
log "Установка Node.js 20 LTS..."
if ! command -v node &> /dev/null; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
else
  log "Node.js уже установлен: $(node --version)"
fi

# 3. Установка nginx, certbot, mariadb
log "Установка nginx, certbot, MariaDB..."
apt-get install -y nginx certbot python3-certbot-nginx mariadb-server mariadb-client

# 4. Настройка MariaDB
log "Настройка MariaDB..."
systemctl enable mariadb
systemctl start mariadb

DB_NAME="pobeda"
DB_USER="pobeda"
DB_PASS="01d073ac66a99fac880959ba"

mysql -u root -e "
  CREATE DATABASE IF NOT EXISTS ${DB_NAME} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  CREATE USER IF NOT EXISTS '${DB_USER}'@'127.0.0.1' IDENTIFIED BY '${DB_PASS}';
  GRANT ALL PRIVILEGES ON ${DB_NAME}.* TO '${DB_USER}'@'127.0.0.1';
  FLUSH PRIVILEGES;
"
log "База данных '${DB_NAME}' и пользователь '${DB_USER}' созданы."

# 5. Импорт схемы и сид-данных
log "Импорт схемы и демо-данных в базу..."
mysql -u ${DB_USER} -p${DB_PASS} -h 127.0.0.1 ${DB_NAME} < database/schema.sql
mysql -u ${DB_USER} -p${DB_PASS} -h 127.0.0.1 ${DB_NAME} < database/seed.sql
log "Таблицы созданы и заполнены данными."

# 6. Установка зависимостей Node.js
log "Установка зависимостей Node.js..."
npm ci --omit=dev

# 7. Создание файла .env
log "Создание файла .env..."
if [ ! -f .env ]; then
  SESSION_SECRET=$(openssl rand -base64 32)
  cat > .env <<EOF
PORT=3000
NODE_ENV=production
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=pobeda
DB_USER=pobeda
DB_PASSWORD=01d073ac66a99fac880959ba
SESSION_SECRET=${SESSION_SECRET}
EOF
  log "Файл .env создан (SECRET сгенерирован автоматически)."
else
  warn "Файл .env уже существует, не перезаписываю."
fi

# 8. Установка и запуск PM2
log "Установка PM2..."
npm install -g pm2

log "Запуск приложения через PM2..."
pm2 start ecosystem.config.js --name pobeda
pm2 save

# 9. Настройка nginx
log "Настройка nginx..."
DOMAIN="vdsthinks.duckdns.org"

cat > /etc/nginx/sites-available/pobeda <<'NGINX'
server {
    listen 80;
    server_name vdsthinks.duckdns.org;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /assets/ {
        alias /var/www/pobeda/public/assets/;
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    location /uploads/ {
        alias /var/www/pobeda/public/uploads/;
    }
}
NGINX

ln -sf /etc/nginx/sites-available/pobeda /etc/nginx/sites-enabled/pobeda
rm -f /etc/nginx/sites-enabled/default

nginx -t
systemctl enable nginx
systemctl restart nginx

log "Nginx настроен и запущен."

# 10. SSL через Let's Encrypt
log "Попытка выпустить SSL-сертификат для ${DOMAIN}..."
certbot --nginx -d ${DOMAIN} --non-interactive --agree-tos -m admin@${DOMAIN} --redirect || {
  warn "Не удалось выпустить SSL-сертификат. Возможно, домен ${DOMAIN} не привязан к IP сервера."
  warn "Сайт будет доступен по HTTP: http://31.77.79.238"
  warn "Когда привяжете домен — запустите: certbot --nginx -d ${DOMAIN}"
}

echo ""
echo "=============================================="
echo "  Настройка завершена!"
echo "=============================================="
echo "Сайт:          http://31.77.79.238"
echo "Админка:       http://31.77.79.238/admin"
echo "Логин админки: admin"
echo "Пароль админки: TestParol123"
echo ""
echo "Если домен привязан, доступ также будет по:"
echo "https://vdsthinks.duckdns.org"
echo "=============================================="