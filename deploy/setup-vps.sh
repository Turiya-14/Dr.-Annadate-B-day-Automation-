#!/usr/bin/env bash
# =====================================================================
#  Birthday Wishes app — VPS setup for Ubuntu. Safe to run again.
#
#  Run as root from inside the cloned project folder:
#      bash deploy/setup-vps.sh birthdays.yourdomain.com
#
#  What it does (each step prints what it is doing):
#   1. checks the server
#   2. installs nginx, Node.js 24, pm2, certbot (keeps what is already there)
#   3. creates a user "birthday" that runs the app (not root = safer)
#   4. installs + builds the app and runs its tests
#   5. creates server/.env — asks for the app password, Turiya key, WABA number
#   6. starts the app with pm2 (starts again by itself after a reboot)
#   7. connects your web address with nginx
#   8. gets a free HTTPS certificate (once the DNS record points here)
#   + installs the "birthday" command and a daily database backup
#
#  Other websites on this server are not touched.
# =====================================================================
set -euo pipefail

DOMAIN="${1:-}"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_USER="birthday"
APP_HOME="/home/$APP_USER"
PORT="${PORT:-3007}"
ENV_FILE="$APP_DIR/server/.env"
NGINX_SITE="/etc/nginx/sites-available/birthday-app"

step() { echo; echo -e "\033[1;34m▶ $*\033[0m"; }
ok()   { echo -e "  \033[1;32m✓\033[0m $*"; }
warn() { echo -e "  \033[1;33m!\033[0m $*"; }
die()  { echo; echo -e "\033[1;31m✗ $*\033[0m"; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Please run as root:  sudo bash deploy/setup-vps.sh $DOMAIN"
[[ "$DOMAIN" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || die "Give the web address, e.g.:  bash deploy/setup-vps.sh birthdays.yourdomain.com"
[ -f "$APP_DIR/ecosystem.config.cjs" ] || die "Run this from inside the cloned project folder."

# Set KEY=VALUE in server/.env. Values with special characters are put in 'single quotes',
# otherwise the app would read "abc#123" as "abc" (# starts a comment in .env files).
set_env() {
  KEY="$1" VAL="$2" node -e '
    const fs = require("fs"); const f = process.argv[1];
    let t = fs.readFileSync(f, "utf8"); const k = process.env.KEY, v = process.env.VAL;
    const safe = /^[A-Za-z0-9_.:\/@+,=-]*$/.test(v);
    if (!safe && v.includes("\x27")) { console.error("  value for " + k + " may not contain the \x27 character"); process.exit(2); }
    const line = k + "=" + (safe ? v : "\x27" + v + "\x27");
    const re = new RegExp("^" + k + "=.*$", "m");
    t = re.test(t) ? t.replace(re, () => line) : t + (t.endsWith("\n") ? "" : "\n") + line + "\n";
    fs.writeFileSync(f, t);' "$ENV_FILE"
}
get_env() { sed -n "s/^$1=//p" "$ENV_FILE" 2>/dev/null | sed -n 1p || true; }

# ---------------------------------------------------------------------
step "1/8 Checking this server"
. /etc/os-release
[[ "$ID" == "ubuntu" || "$ID" == "debian" ]] || die "This script is for Ubuntu (found: $PRETTY_NAME)."
ok "$PRETTY_NAME"
if systemctl is-active --quiet apache2 2>/dev/null; then
  die "Apache is running on this server, but this setup uses nginx. Stop here and ask Claude."
fi
APP_RUNNING=no
if id "$APP_USER" &>/dev/null && command -v pm2 >/dev/null; then
  PM2_LIST="$(sudo -u "$APP_USER" -H pm2 jlist 2>/dev/null || true)"
  [[ "$PM2_LIST" == *'"name":"birthday-app"'* ]] && APP_RUNNING=yes
fi
if [ -f "$ENV_FILE" ] && [ -n "$(get_env PORT)" ]; then PORT="$(get_env PORT)"; fi
LISTENING="$(ss -ltn 2>/dev/null | awk '{print $4}' || true)"
if [ "$APP_RUNNING" = no ] && grep -qE "[:.]$PORT\$" <<<"$LISTENING"; then
  die "Port $PORT is already used by another program. Run again with another port:  PORT=3017 bash deploy/setup-vps.sh $DOMAIN"
fi
ok "the app will use port $PORT (reachable only from this server)"

# ---------------------------------------------------------------------
step "2/8 Installing system programs (nginx, git, certbot …)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl git nginx build-essential python3 sqlite3 ca-certificates certbot python3-certbot-nginx
ok "system programs ready"

if command -v node >/dev/null; then
  NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
  if [ "$NODE_MAJOR" -lt 22 ]; then
    die "Node.js $(node -v) is already installed (maybe used by another app). This app needs Node 22 or newer. Ask Claude before upgrading it."
  fi
  ok "Node.js $(node -v) already installed"
else
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y nodejs
  ok "Node.js $(node -v) installed"
fi
command -v pm2 >/dev/null || npm install -g pm2
ok "pm2 ready"

# ---------------------------------------------------------------------
step "3/8 Creating the user \"$APP_USER\" that runs the app"
if id "$APP_USER" &>/dev/null; then
  ok "user already exists"
else
  useradd --system --create-home --home-dir "$APP_HOME" --shell /bin/bash "$APP_USER"
  ok "user created"
fi

# ---------------------------------------------------------------------
step "4/8 Installing and building the app (1–3 minutes)"
cd "$APP_DIR"
npm install --no-audit --no-fund
npm run build
npm test
ok "app built — all tests passed"
mkdir -p "$APP_DIR/server/data"
chown -R "$APP_USER:$APP_USER" "$APP_DIR/server/data"

# ---------------------------------------------------------------------
step "5/8 Settings file (server/.env)"
if [ ! -f "$ENV_FILE" ]; then
  cp "$APP_DIR/server/.env.example" "$ENV_FILE"
  set_env PORT "$PORT"
  set_env JWT_SECRET "$(node -e 'console.log(require("crypto").randomBytes(48).toString("hex"))')"
  echo "  Choose the password for logging in to the app (at least 8 characters, typing is hidden):"
  while true; do
    read -rsp "    Password: " P1; echo
    read -rsp "    Again:    " P2; echo
    if [ "${#P1}" -ge 8 ] && [ "$P1" = "$P2" ] && [[ "$P1" != *"'"* ]]; then break; fi
    warn "the two passwords differ, are shorter than 8 characters, or contain the ' character — try again"
  done
  set_env ADMIN_PASSWORD "$P1"; unset P1 P2
  while true; do
    read -rsp "  Paste the Turiya API key (hidden), then press Enter: " TKEY; echo
    if [ "${#TKEY}" -ge 8 ]; then break; fi
    warn "that looks too short — paste the key again"
  done
  set_env TURIYA_API_KEY "$TKEY"; unset TKEY
  while true; do
    read -rp "  WhatsApp Business (WABA) number — digits with 91, e.g. 919876543210: " WABA
    if [[ "$WABA" =~ ^[0-9]{10,15}$ ]]; then break; fi
    warn "digits only, with country code"
  done
  set_env WABA_NUMBER "$WABA"
  set_env DRY_RUN true
  ok "server/.env created — TEST MODE is on (nothing is sent until you run: birthday go-live)"
else
  ok "server/.env already exists — kept as it is"
fi
set_env HOST 127.0.0.1
set_env NODE_ENV production
chown root:"$APP_USER" "$ENV_FILE"
chmod 640 "$ENV_FILE"

# Everyday command:  birthday status | logs | restart | update | go-live | test-mode | backup
{
  echo '#!/usr/bin/env bash'
  echo "APP_DIR='$APP_DIR'"
  echo "APP_USER='$APP_USER'"
  cat <<'EOF'
set -euo pipefail
ENV_FILE="$APP_DIR/server/.env"
pm2u() { sudo -u "$APP_USER" -H pm2 "$@"; }
case "${1:-help}" in
  status)   pm2u status ;;
  logs)     pm2u logs birthday-app --lines 100 ;;
  restart)  pm2u restart birthday-app --update-env ;;
  update)
    cd "$APP_DIR"
    git pull
    npm install --no-audit --no-fund
    npm run build
    chown -R "$APP_USER:$APP_USER" server/data
    pm2u restart birthday-app --update-env
    echo "✓ Updated and restarted." ;;
  go-live)
    echo "This switches on REAL WhatsApp sending (every day at 08:00 India time)."
    read -rp "Type LIVE to confirm: " answer
    [ "$answer" = "LIVE" ] || { echo "Cancelled."; exit 1; }
    sed -i 's/^DRY_RUN=.*/DRY_RUN=false/' "$ENV_FILE"
    pm2u restart birthday-app --update-env
    echo "✓ LIVE. Real wishes go out daily at 08:00. Check anytime with: birthday logs" ;;
  test-mode)
    sed -i 's/^DRY_RUN=.*/DRY_RUN=true/' "$ENV_FILE"
    pm2u restart birthday-app --update-env
    echo "✓ Test mode ON — nothing is sent." ;;
  backup)
    mkdir -p "/home/$APP_USER/backups"
    file="/home/$APP_USER/backups/birthday-$(date +%F-%H%M).db"
    sqlite3 "$APP_DIR/server/data/birthday.db" ".backup '$file'"
    chown "$APP_USER:$APP_USER" "$file"
    echo "✓ Backup saved: $file" ;;
  reset-password)
    shift
    cd "$APP_DIR/server"
    sudo -u "$APP_USER" -H node scripts/reset-password.js "$@" ;;
  *)
    cat <<'HELP'
birthday status            is the app running?
birthday logs              last 100 log lines (Ctrl+C to exit)
birthday restart           restart the app (after editing server/.env)
birthday update            get the newest code from GitHub and restart
birthday go-live           switch on REAL WhatsApp sending
birthday test-mode         switch back to test mode (nothing is sent)
birthday backup            make a database backup now
birthday reset-password "NewPassword123"   forgotten password
HELP
    ;;
esac
EOF
} > /usr/local/bin/birthday
chmod 755 /usr/local/bin/birthday

# Daily database backup, kept 30 days (21:30 server time = 03:00 India time on a UTC server)
cat > /etc/cron.d/birthday-backup <<EOF
30 21 * * * $APP_USER mkdir -p $APP_HOME/backups && sqlite3 $APP_DIR/server/data/birthday.db ".backup '$APP_HOME/backups/birthday-\$(date +\%F).db'" && find $APP_HOME/backups -name 'birthday-*.db' -mtime +30 -delete
EOF
ok "\"birthday\" command installed (type: birthday help) + daily backup"

# ---------------------------------------------------------------------
step "6/8 Starting the app with pm2"
sudo -u "$APP_USER" -H bash -c "cd '$APP_DIR' && pm2 startOrReload ecosystem.config.cjs --update-env && pm2 save"
pm2 startup systemd -u "$APP_USER" --hp "$APP_HOME" >/dev/null
for _ in $(seq 1 20); do
  curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && break
  sleep 1
done
curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 || die "The app did not start. Look at the reason with:  birthday logs"
ok "app is running (and will start again by itself after a reboot)"

# ---------------------------------------------------------------------
step "7/8 Connecting $DOMAIN with nginx"
if [ -f "$NGINX_SITE" ] && grep -q "ssl_certificate" "$NGINX_SITE"; then
  ok "nginx site already has HTTPS — left as it is"
else
  cat > "$NGINX_SITE" <<EOF
# Birthday Wishes app — nginx passes visitors to the app on 127.0.0.1:$PORT
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;
    client_max_body_size 12m;   # Excel/CSV uploads up to 10 MB

    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 120s;
    }
}
EOF
fi
ln -sf "$NGINX_SITE" /etc/nginx/sites-enabled/birthday-app
nginx -t
systemctl enable --now nginx >/dev/null 2>&1 || true
systemctl reload nginx
ok "nginx: $DOMAIN → app"

# ---------------------------------------------------------------------
step "8/8 Free HTTPS certificate"
SERVER_IPS="$(hostname -I || true)"
DNS_IP="$(getent ahostsv4 "$DOMAIN" | awk 'NR==1 {print $1}' || true)"
HTTPS=no
if grep -q "ssl_certificate" "$NGINX_SITE"; then
  ok "HTTPS already set up"
  HTTPS=yes
elif [ -z "$DNS_IP" ]; then
  warn "$DOMAIN does not point anywhere yet."
elif ! grep -qw "$DNS_IP" <<<"$SERVER_IPS"; then
  warn "$DOMAIN points to $DNS_IP, but this server's address is: $SERVER_IPS"
else
  echo "  certbot will ask for an email (for expiry warnings) and for you to accept Let's Encrypt's terms."
  if certbot --nginx -d "$DOMAIN" --redirect; then HTTPS=yes; fi
fi

echo
echo -e "\033[1;32m══════════════════ Setup finished ══════════════════\033[0m"
if [ "$HTTPS" = yes ]; then
  echo "  Open:  https://$DOMAIN   (log in as: admin)"
else
  echo "  HTTPS is not set up yet. Add/fix the DNS \"A\" record:"
  echo "      $DOMAIN  →  $(echo "$SERVER_IPS" | awk '{print $1}')"
  echo "  wait 5–30 minutes, then run:"
  echo "      certbot --nginx -d $DOMAIN --redirect"
fi
echo "  The app is in TEST MODE. After uploading the data and a test message:  birthday go-live"
echo "  Everyday commands:  birthday help"
