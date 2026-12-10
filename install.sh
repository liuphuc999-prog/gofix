#!/usr/bin/env bash
set -euo pipefail

# GOFIX - Script cai dat tu dong tren hosting (tu xoa sau khi hoan tat)
SCRIPT_PATH="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

echo "=================================================="
echo "  GOFIX - TIM THO NHANH | AUTO HOSTING INSTALLER  "
echo "=================================================="

# 1. Kiem tra Node.js (>= 20) va npm
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "LOI: May chu chua cai Node.js hoac npm. Vui long cai Node.js 20+ truoc."
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "LOI: Can Node.js phien ban 20 tro len (hien tai: $(node -v))."
  exit 1
fi
echo "[1/6] Da xac nhan Node.js $(node -v) va npm $(npm -v)"

# 2. Tao hoac giu nguyen file .env
CREATE_ENV="y"
if [ -f ".env" ]; then
  read -r -p "Da phat hien file .env. Ban co muon ghi de cau hinh moi khong? (y/N): " OVERWRITE_ANS
  if [[ ! "${OVERWRITE_ANS:-n}" =~ ^[Yy]$ ]]; then
    CREATE_ENV="n"
  fi
fi

if [ "$CREATE_ENV" = "y" ]; then
  echo ""
  echo "[2/6] Nhap thong tin cau hinh Production:"
  read -r -p "  - Ten mien website (VD: https://gofix.vn): " INPUT_APP_URL
  INPUT_APP_URL="${INPUT_APP_URL:-http://localhost:3000}"

  read -r -p "  - PostgreSQL DATABASE_URL (VD: postgresql://user:pass@host:5432/gofix?sslmode=require): " INPUT_DB_URL
  if [ -z "${INPUT_DB_URL// }" ]; then
    echo "LOI: DATABASE_URL khong duoc de trong."
    exit 1
  fi

  read -r -p "  - Email Super Admin dau tien: " INPUT_ADMIN_EMAIL
  if [ -z "${INPUT_ADMIN_EMAIL// }" ]; then
    echo "LOI: Email Super Admin khong duoc de trong."
    exit 1
  fi

  read -r -s -p "  - Mat khau Super Admin (>= 8 ky tu, de trong de tu sinh ngau nhien): " INPUT_ADMIN_PASSWORD
  echo ""
  GENERATED_ADMIN_PASS=""
  if [ -z "${INPUT_ADMIN_PASSWORD// }" ]; then
    GENERATED_ADMIN_PASS="$(node -e "console.log(require('crypto').randomBytes(12).toString('base64url'))")"
    INPUT_ADMIN_PASSWORD="$GENERATED_ADMIN_PASS"
  elif [ "${#INPUT_ADMIN_PASSWORD}" -lt 8 ]; then
    echo "LOI: Mat khau Super Admin phai co it nhat 8 ky tu."
    exit 1
  fi

  read -r -p "  - SMS_API_KEY (eSMS, de trong neu cau hinh sau): " INPUT_SMS_KEY
  INPUT_SMS_SECRET=""
  if [ -n "${INPUT_SMS_KEY// }" ]; then
    read -r -s -p "  - SMS_SECRET_KEY: " INPUT_SMS_SECRET
    echo ""
  fi

  read -r -p "  - Cloudinary Cloud Name (de trong neu luu anh tai o cung UPLOAD_DIR): " INPUT_CLOUD_NAME
  INPUT_CLOUD_KEY=""
  INPUT_CLOUD_SECRET=""
  INPUT_UPLOAD_DIR="./public/uploads"
  if [ -n "${INPUT_CLOUD_NAME// }" ]; then
    read -r -p "  - Cloudinary API Key: " INPUT_CLOUD_KEY
    read -r -s -p "  - Cloudinary API Secret: " INPUT_CLOUD_SECRET
    echo ""
  else
    read -r -p "  - Thu muc luu anh UPLOAD_DIR (mac dinh ./public/uploads): " CUSTOM_UPLOAD_DIR
    if [ -n "${CUSTOM_UPLOAD_DIR// }" ]; then
      INPUT_UPLOAD_DIR="$CUSTOM_UPLOAD_DIR"
    fi
  fi

  SESSION_SECRET_VAL="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"

  export INPUT_APP_URL INPUT_DB_URL INPUT_ADMIN_EMAIL INPUT_ADMIN_PASSWORD INPUT_SMS_KEY INPUT_SMS_SECRET INPUT_CLOUD_NAME INPUT_CLOUD_KEY INPUT_CLOUD_SECRET INPUT_UPLOAD_DIR SESSION_SECRET_VAL
  node -e '
    const fs = require("fs");
    const q = (v) => JSON.stringify(String(v || "").trim());
    const lines = [
      `NODE_ENV="production"`,
      `APP_URL=${q(process.env.INPUT_APP_URL)}`,
      `SESSION_SECRET=${q(process.env.SESSION_SECRET_VAL)}`,
      `DATABASE_URL=${q(process.env.INPUT_DB_URL)}`,
      `SMS_API_KEY=${q(process.env.INPUT_SMS_KEY)}`,
      `SMS_SECRET_KEY=${q(process.env.INPUT_SMS_SECRET)}`,
      `SMS_BRANDNAME="GOFIX"`,
      `SMS_GATEWAY_URL="https://rest.esms.vn/MainService.svc/json/SendMultipleMessage_V4_post_json/"`,
      `UPLOAD_DIR=${q(process.env.INPUT_UPLOAD_DIR)}`,
      `CLOUDINARY_CLOUD_NAME=${q(process.env.INPUT_CLOUD_NAME)}`,
      `CLOUDINARY_API_KEY=${q(process.env.INPUT_CLOUD_KEY)}`,
      `CLOUDINARY_API_SECRET=${q(process.env.INPUT_CLOUD_SECRET)}`,
      `ADMIN_EMAIL=${q(process.env.INPUT_ADMIN_EMAIL)}`,
      `ADMIN_PASSWORD=${q(process.env.INPUT_ADMIN_PASSWORD)}`,
      `ADMIN_NAME="Quản trị viên GOFIX"`,
    ];
    fs.writeFileSync(".env", lines.join("\n") + "\n", { mode: 0o600 });
  '
  chmod 600 .env
  echo "  -> Da tao file .env an toan (chmod 600)."
  if [ -n "$GENERATED_ADMIN_PASS" ]; then
    echo "  -> Mat khau Super Admin duoc tao ngau nhien (chi hien 1 lan): $GENERATED_ADMIN_PASS"
  fi
else
  echo "[2/6] Su dung file .env hien co."
fi

# 3. Cai dat thu vien
echo ""
echo "[3/6] Dang cai dat thu vien (npm install)..."
npm install

# 4. Khoi tao bang PostgreSQL
echo ""
echo "[4/6] Dang dong bo schema PostgreSQL (npm run db:push)..."
npm run db:push

# 5. Nap du lieu goc & tao Super Admin
echo ""
echo "[5/6] Dang nap du lieu goc va khoa trinh cai dat web (npm run db:seed)..."
npm run db:seed

# Xoa ADMIN_PASSWORD khoi .env sau khi seed xong
node -e '
  const fs = require("fs");
  if (fs.existsSync(".env")) {
    const cleaned = fs.readFileSync(".env", "utf8")
      .split(/\r?\n/)
      .filter((l) => !l.startsWith("ADMIN_PASSWORD="))
      .join("\n");
    fs.writeFileSync(".env", cleaned.trimEnd() + "\n", { mode: 0o600 });
  }
'

# 6. Build frontend production
echo ""
echo "[6/6] Dang build giao dien production (npm run build)..."
npm run build

# Tuy chon khoi chay qua PM2 neu may chu co san PM2
if command -v pm2 >/dev/null 2>&1; then
  read -r -p "Phat hien PM2. Ban co muon khoi chay/restart app 'gofix' bang PM2 ngay khong? (Y/n): " START_PM2
  if [[ ! "${START_PM2:-y}" =~ ^[Nn]$ ]]; then
    pm2 delete gofix >/dev/null 2>&1 || true
    pm2 start npm --name "gofix" -- start
    pm2 save
  fi
fi

# Tu dong xoa file cai dat sau khi hoan tat
rm -f -- "$SCRIPT_PATH"

echo ""
echo "=================================================="
echo "  CAI DAT GOFIX THANH CONG! (Da tu xoa install.sh)"
echo "=================================================="
echo "- Neu chua chay bang PM2, hay khoi chay bang lenh: npm start"
echo "- Sau khi truy cap web, vao /admin -> Cau hinh Ngan hang & ma BIN 6 so de bat VietQR."
echo "- Them ten mien vao Firebase Console -> Authentication -> Authorized domains."
