#!/usr/bin/env bash
# =====================================================================
#  Birthday Wishes app — VPS setup for Ubuntu. Safe to run again.
#
#  Run as root from inside the downloaded project folder:
#      bash deploy/setup-vps.sh birthdays.yourdomain.com
#
#  What it does (each step prints what it is doing):
#   1. checks the server (and that nginx's current settings are healthy)
#   2. installs only MISSING system programs (nothing already there is upgraded)
#      and a private Node.js 24 used by this app alone (/opt/birthday-node)
#   3. creates a user "birthday" that runs the app (not root = safer)
#   4. installs + builds the app and runs its tests
#   5. creates server/.env — asks for the app password, Turiya key, WABA number
#   6. starts the app with its own pm2 (starts again by itself after a reboot)
#   7. adds ONE nginx site for your address (switched off again if nginx rejects it)
#   8. gets a free HTTPS certificate for that address only
#   + installs the "birthday" command and a daily database backup
#
#  Made for shared servers: other websites, the system's Node.js and
#  other pm2 apps are not changed.
# =====================================================================
set -euo pipefail

DOMAIN="${1:-}"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_USER="birthday"
APP_HOME="/home/$APP_USER"
PORT="${PORT:-3007}"
ENV_FILE="$APP_DIR/server/.env"
NGINX_SITE="/etc/nginx/sites-available/birthday-app"
NGINX_LINK="/etc/nginx/sites-enabled/birthday-app"
NODE_MAJOR_WANTED=24
NODE_DIR="/opt/birthday-node"   # this app's own Node.js; the system's Node.js is left alone
APP_PATH="$NODE_DIR/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/snap/bin"
PM2_UNIT="/etc/systemd/system/pm2-$APP_USER.service"

step() { echo; echo -e "\033[1;34m▶ $*\033[0m"; }
ok()   { echo -e "  \033[1;32m✓\033[0m $*"; }
warn() { echo -e "  \033[1;33m!\033[0m $*"; }
die()  { echo; echo -e "\033[1;31m✗ $*\033[0m"; exit 1; }

# Run a command as the app's user, with the app's own Node.js and pm2 first in PATH.
as_app() { sudo -u "$APP_USER" -H env PATH="$APP_PATH" "$@"; }

[ "$(id -u)" -eq 0 ] || die "Please run as root:  sudo bash deploy/setup-vps.sh $DOMAIN"
[[ "$DOMAIN" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || die "Give the web address, e.g.:  bash deploy/setup-vps.sh birthdays.yourdomain.com"
[ -f "$APP_DIR/ecosystem.config.cjs" ] || die "Run this from inside the downloaded project folder."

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
if command -v nginx >/dev/null 2>&1; then
  if ! NGINX_TEST="$(nginx -t 2>&1)"; then
    echo "$NGINX_TEST"
    die "nginx's current settings already have an error (above) — nothing was changed. Fix that first, or send this screen to Claude."
  fi
  ok "nginx settings are healthy"
  OTHER_SITES="$(grep -RlsFw -- "$DOMAIN" /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null | grep -v '/birthday-app$' || true)"
  [ -z "$OTHER_SITES" ] || die "Another nginx site already uses $DOMAIN ($OTHER_SITES). Choose another address, or ask Claude."
  ok "no other website uses $DOMAIN"
fi
APP_RUNNING=no
if id "$APP_USER" &>/dev/null && [ -x "$NODE_DIR/bin/pm2" ]; then
  PM2_LIST="$(as_app pm2 jlist 2>/dev/null || true)"
  [[ "$PM2_LIST" == *'"name":"birthday-app"'* ]] && APP_RUNNING=yes
fi
if [ -f "$ENV_FILE" ] && [ -n "$(get_env PORT)" ]; then PORT="$(get_env PORT)"; fi
LISTENING="$(ss -ltn 2>/dev/null | awk '{print $4}' || true)"
if [ "$APP_RUNNING" = no ] && grep -qE "[:.]$PORT\$" <<<"$LISTENING"; then
  die "Port $PORT is already used by another program. Run again with another port:  PORT=3017 bash deploy/setup-vps.sh $DOMAIN"
fi
ok "the app will use port $PORT (reachable only from this server)"

# ---------------------------------------------------------------------
step "2/8 System programs (only missing ones are added; nothing is upgraded)"
export DEBIAN_FRONTEND=noninteractive
PKGS=()
need() { command -v "$1" >/dev/null 2>&1 || PKGS+=("$2"); }
need curl curl
need git git
need nginx nginx
need sqlite3 sqlite3
need xz xz-utils
need python3 python3
need make build-essential
need g++ build-essential
[ -f /etc/ssl/certs/ca-certificates.crt ] || PKGS+=(ca-certificates)
if ! command -v certbot >/dev/null 2>&1; then
  PKGS+=(certbot python3-certbot-nginx)
elif dpkg -s certbot >/dev/null 2>&1 && ! dpkg -s python3-certbot-nginx >/dev/null 2>&1; then
  PKGS+=(python3-certbot-nginx)
fi
if [ "${#PKGS[@]}" -gt 0 ]; then
  echo "  adding: ${PKGS[*]}"
  apt-get update -y
  apt-get install -y --no-upgrade "${PKGS[@]}"
fi
ok "system programs ready (the ones already installed were kept as they are)"

SYSTEM_NODE="$(command -v node >/dev/null 2>&1 && node -v || echo "none")"
if [ -x "$NODE_DIR/bin/node" ] && [ "$("$NODE_DIR/bin/node" -p 'process.versions.node.split(".")[0]')" = "$NODE_MAJOR_WANTED" ]; then
  ok "this app's Node.js is already in $NODE_DIR"
else
  case "$(uname -m)" in
    x86_64)  NODE_ARCH=x64 ;;
    aarch64) NODE_ARCH=arm64 ;;
    *) die "Unknown processor type: $(uname -m). Ask Claude." ;;
  esac
  NODE_BASE="https://nodejs.org/dist/latest-v$NODE_MAJOR_WANTED.x"
  SUMS="$(curl -fsSL "$NODE_BASE/SHASUMS256.txt")" || die "Could not reach nodejs.org. Check the internet connection and run the script again."
  NODE_FILE="$(awk -v re="^node-v[0-9.]+-linux-$NODE_ARCH[.]tar[.]xz\$" '$2 ~ re { print $2; exit }' <<<"$SUMS")"
  NODE_SUM="$(awk -v f="$NODE_FILE" '$2 == f { print $1; exit }' <<<"$SUMS")"
  [ -n "$NODE_FILE" ] && [ -n "$NODE_SUM" ] || die "Could not find Node.js $NODE_MAJOR_WANTED for this server on nodejs.org."
  TMP_DIR="$(mktemp -d)"
  echo "  downloading $NODE_FILE from nodejs.org …"
  curl -fsSL "$NODE_BASE/$NODE_FILE" -o "$TMP_DIR/$NODE_FILE"
  echo "$NODE_SUM  $TMP_DIR/$NODE_FILE" | sha256sum -c --status - \
    || { rm -rf "$TMP_DIR"; die "The Node.js download is damaged (checksum does not match). Run the script again."; }
  mkdir -p "$TMP_DIR/node"
  tar -xJf "$TMP_DIR/$NODE_FILE" -C "$TMP_DIR/node" --strip-components=1
  chown -R root:root "$TMP_DIR/node"
  chmod 755 "$TMP_DIR/node"
  rm -rf "$NODE_DIR"
  mv "$TMP_DIR/node" "$NODE_DIR"
  rm -rf "$TMP_DIR"
fi
export PATH="$NODE_DIR/bin:$PATH"
ok "Node.js $(node -v) for this app only (the system's Node.js, $SYSTEM_NODE, is not changed)"
if [ ! -x "$NODE_DIR/bin/pm2" ]; then
  npm install -g --prefix "$NODE_DIR" pm2 --no-audit --no-fund
fi
ok "pm2 ready (this app's own copy; other pm2 apps are not touched)"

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
npm ci --no-audit --no-fund
npm run build
npm test
ok "app built — all tests passed"
mkdir -p "$APP_DIR/server/data"
chown -R "$APP_USER:$APP_USER" "$APP_DIR/server/data"

# ---------------------------------------------------------------------
step "5/8 Settings file (server/.env)"
# Every answer that is still missing is asked for — also when an earlier run was interrupted.
if [ ! -f "$ENV_FILE" ]; then
  cp "$APP_DIR/server/.env.example" "$ENV_FILE"
  set_env DRY_RUN true
  ok "server/.env created — TEST MODE is on (nothing is sent until you run: birthday go-live)"
else
  ok "server/.env exists — only missing answers are asked for"
fi
chown root:"$APP_USER" "$ENV_FILE"
chmod 640 "$ENV_FILE"
set_env PORT "$PORT"
set_env HOST 127.0.0.1
set_env NODE_ENV production
JWT_NOW="$(get_env JWT_SECRET)"
if [ "${#JWT_NOW}" -lt 32 ] || [[ "$JWT_NOW" == *change-me* ]]; then
  set_env JWT_SECRET "$(node -e 'console.log(require("crypto").randomBytes(48).toString("hex"))')"
fi
unset JWT_NOW

PW_NOW="$(get_env ADMIN_PASSWORD)"
if [ -z "$PW_NOW" ] || [[ "$PW_NOW" == *change-me* ]]; then
  echo "  Choose the password for logging in to the app (at least 8 characters, typing is hidden):"
  while true; do
    read -rsp "    Password: " P1; echo
    read -rsp "    Again:    " P2; echo
    if [ "${#P1}" -ge 8 ] && [ "$P1" = "$P2" ] && [[ "$P1" != *"'"* ]] && [[ "$P1" != *change-me* ]]; then break; fi
    warn "the two passwords differ, are shorter than 8 characters, or contain the ' character — try again"
  done
  set_env ADMIN_PASSWORD "$P1"
  # Also store it in the app's database, in case the app already started once with the sample password.
  printf '%s' "$P1" | (cd "$APP_DIR/server" && as_app node scripts/reset-password.js --stdin) >/dev/null \
    || die "Could not store the password in the app's database. Send this screen to Claude."
  unset P1 P2
  ok "app password set (user name: admin)"
fi
unset PW_NOW

if [ -z "$(get_env TURIYA_API_KEY)" ]; then
  while true; do
    read -rsp "  Paste the Turiya API key (hidden), then press Enter: " TKEY; echo
    if [ "${#TKEY}" -ge 8 ]; then break; fi
    warn "that looks too short — paste the key again"
  done
  set_env TURIYA_API_KEY "$TKEY"; unset TKEY
  ok "Turiya API key saved"
fi

if [ -z "$(get_env WABA_NUMBER)" ]; then
  while true; do
    read -rp "  WhatsApp Business (WABA) number — digits with 91, e.g. 919876543210: " WABA
    if [[ "$WABA" =~ ^[0-9]{10,15}$ ]]; then break; fi
    warn "digits only, with country code"
  done
  set_env WABA_NUMBER "$WABA"
  ok "WABA number saved"
fi

# Everyday command:  birthday status | logs | restart | update | go-live | test-mode | backup
{
  echo '#!/usr/bin/env bash'
  echo "APP_DIR='$APP_DIR'"
  echo "APP_USER='$APP_USER'"
  echo "export PATH='$NODE_DIR/bin':\"\$PATH\""
  cat <<'EOF'
set -euo pipefail
ENV_FILE="$APP_DIR/server/.env"
pm2u() { sudo -u "$APP_USER" -H env PATH="$PATH" pm2 "$@"; }
case "${1:-help}" in
  status)   pm2u status ;;
  logs)     pm2u logs birthday-app --lines 100 ;;
  restart)  pm2u restart birthday-app --update-env ;;
  update)
    cd "$APP_DIR"
    git pull --ff-only
    npm ci --no-audit --no-fund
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
    sudo -u "$APP_USER" -H env PATH="$PATH" node scripts/reset-password.js "$@" ;;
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
as_app bash -c "cd '$APP_DIR' && pm2 startOrReload ecosystem.config.cjs --update-env && pm2 save"
# Start again after a reboot: the same service file "pm2 startup" makes, written here so that
# root's own pm2 (if other apps use it) is never contacted.
cat > "$PM2_UNIT" <<EOF
[Unit]
Description=pm2 for the Birthday Wishes app (user $APP_USER)
After=network.target

[Service]
Type=forking
User=$APP_USER
LimitNOFILE=infinity
LimitNPROC=infinity
LimitCORE=infinity
Environment=PATH=$APP_PATH
Environment=PM2_HOME=$APP_HOME/.pm2
PIDFile=$APP_HOME/.pm2/pm2.pid
Restart=on-failure
ExecStart=$NODE_DIR/bin/pm2 resurrect
ExecReload=$NODE_DIR/bin/pm2 reload all
ExecStop=$NODE_DIR/bin/pm2 kill

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable "pm2-$APP_USER" >/dev/null 2>&1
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
ln -sf "$NGINX_SITE" "$NGINX_LINK"
if ! NGINX_TEST="$(nginx -t 2>&1)"; then
  echo "$NGINX_TEST"
  rm -f "$NGINX_LINK"
  die "nginx did not accept the new site, so it was switched off again — the other websites are not affected. Send this screen to Claude."
fi
systemctl is-active --quiet nginx || systemctl enable --now nginx
systemctl reload nginx
ok "nginx: $DOMAIN → app (other websites unchanged)"

# ---------------------------------------------------------------------
step "8/8 Free HTTPS certificate"
SERVER_IPS="$(hostname -I || true)"
DNS_IP="$(getent ahostsv4 "$DOMAIN" | awk 'NR==1 {print $1}' || true)"
HTTPS=no
CERTBOT_FAILED=no
if grep -q "ssl_certificate" "$NGINX_SITE"; then
  ok "HTTPS already set up"
  HTTPS=yes
elif [ -z "$DNS_IP" ]; then
  warn "$DOMAIN does not point anywhere yet."
elif ! grep -qw "$DNS_IP" <<<"$SERVER_IPS"; then
  warn "$DOMAIN points to $DNS_IP, but this server's address is: $SERVER_IPS"
  warn "(on Cloudflare the record must be grey-cloud \"DNS only\")"
else
  # Only one certbot may run at a time (e.g. the server's automatic renewal) — wait up to 3 minutes.
  if pgrep -x certbot >/dev/null 2>&1; then
    echo "  another certbot run on this server is busy — waiting for it to finish …"
    for _ in $(seq 1 36); do pgrep -x certbot >/dev/null 2>&1 || break; sleep 5; done
  fi
  echo "  certbot may ask for an email (for expiry warnings) and to accept Let's Encrypt's terms."
  if certbot --nginx -d "$DOMAIN" --redirect; then HTTPS=yes; else CERTBOT_FAILED=yes; fi
fi

echo
echo -e "\033[1;32m══════════════════ Setup finished ══════════════════\033[0m"
if [ "$HTTPS" = yes ]; then
  echo "  Open:  https://$DOMAIN   (log in as: admin)"
elif [ "$CERTBOT_FAILED" = yes ]; then
  echo "  HTTPS is not set up yet: certbot stopped (its reason is printed above)."
  echo "  The DNS record is fine. Try again in a few minutes with:"
  echo "      certbot --nginx -d $DOMAIN --redirect"
  echo "  Until then, do not log in (the password would travel unencrypted)."
else
  echo "  HTTPS is not set up yet. Add/fix the DNS \"A\" record:"
  echo "      $DOMAIN  →  $(echo "$SERVER_IPS" | awk '{print $1}')"
  echo "  wait 5–30 minutes, then run:"
  echo "      certbot --nginx -d $DOMAIN --redirect"
fi
echo "  The app is in TEST MODE. After uploading the data and a test message:  birthday go-live"
echo "  Everyday commands:  birthday help"
