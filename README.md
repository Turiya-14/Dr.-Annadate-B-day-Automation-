# 🎂 Birthday WhatsApp App — Dr. Amol Annadate

Sends a WhatsApp birthday wish (Turiya API, template `mar_birthday`) to every person
whose birthday is today — automatically at **08:00 India time** every day.
Comes with a phone app (installable on Android and iPhone) to manage people,
upload Excel/CSV lists, see the message log and send test messages.

```
B'day_automation/
├── server/                 ← backend (Node.js + Express + SQLite + node-cron)
│   ├── src/
│   │   ├── index.js        ← START HERE: starts the web server + the 08:00 scheduler
│   │   ├── config.js       ← reads all settings from server/.env
│   │   ├── db.js           ← database tables (SQLite file: server/data/birthday.db)
│   │   ├── auth.js         ← admin login (hashed password + JWT token)
│   │   ├── scheduler.js    ← the daily 08:00 alarm clock
│   │   ├── services/
│   │   │   ├── birthdays.js← finds today's birthdays and sends the wishes
│   │   │   └── turiya.js   ← talks to the Turiya WhatsApp API (or DRY_RUN)
│   │   ├── lib/            ← helpers: mobile numbers, dates, CSV/Excel import
│   │   └── routes/         ← the /api/... addresses the phone app calls
│   ├── test/               ← automated tests (npm test)
│   ├── .env.example        ← settings template (copy to .env)
│   └── scripts/reset-password.js
├── client/                 ← the phone app (React + Vite, installable PWA)
│   ├── src/pages/          ← Login, Dashboard, People, Upload, Messages, Settings
│   └── public/             ← icons + sample_birthdays.csv
├── sample-data/sample_birthdays.csv
├── deploy/nginx-birthday.conf
└── ecosystem.config.cjs    ← pm2 settings for the VPS
```

---

## 1. Run it on your computer

You need **Node.js 22 or newer** (check with `node --version`). Get it from https://nodejs.org (LTS).

Open a terminal in the project folder and run:

```bash
# 1. Install everything (server + client) — one command
npm install

# 2. Create your settings file
cd server
copy .env.example .env      # Windows   (Mac/Linux: cp .env.example .env)
cd ..
```

Open `server/.env` in a text editor and set at least:

| Setting | What to put |
|---|---|
| `JWT_SECRET` | a long random string. Make one with: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `ADMIN_PASSWORD` | the password you will log in with (min. 8 characters) |
| `DRY_RUN` | keep `true` until the Turiya API key arrives |

```bash
# 3. Build the phone app and start the server
npm run build
npm start
```

Open **http://localhost:3000** and log in with user `admin` and your `ADMIN_PASSWORD`.

> The admin user is created the **first** time the app starts. After that the password lives
> (hashed) in the database — change it in **Settings → Change password**. You can then delete
> the `ADMIN_PASSWORD` line from `.env`.

**Developer mode** (auto-reload while you edit code): `npm run dev`, then open http://localhost:5173.

**Run the tests:** `npm test` (24 tests: mobile numbers, dates, 29 Feb, import, sending, login…).

### Try it on your phone (same Wi-Fi)
1. On the computer run `ipconfig` and note the IPv4 address, e.g. `192.168.1.20`.
2. On the phone open `http://192.168.1.20:3000`.
   (Windows may ask to allow Node.js through the firewall — allow on *Private* networks.)

"Install app" only appears on a real **https://** address, so phone installation works after
deployment (section 4).

---

## 2. Going live (when the Turiya API key arrives)

1. In `server/.env` fill in:
   ```ini
   TURIYA_BASE_URL=https://app.turiyainfotech.com   # from Turiya's "API Information" page
   TURIYA_API_KEY=...                 # the "Key" on that page — secret!
   WABA_NUMBER=91XXXXXXXXXX           # the WhatsApp Business number
   TEMPLATE_NAME=mar_birthday
   TEMPLATE_LANG=mr                   # must match the approved template's language
   ```
   (The old address `cpaasreseller.notify24x7.com` in Turiya's Postman file no longer exists.)
2. Keep `DRY_RUN=true`, restart, then **Settings → Check Turiya Connection**. This only
   reads your template list (no message is sent) and tells you whether the key works and
   whether `mar_birthday` is there and approved. The request format (`"to"`, `type: template`,
   `language.policy: deterministic`) matches Turiya's own Postman example.
3. Set `DRY_RUN=false`, restart (`pm2 restart birthday-app` on the VPS).
4. **Settings → Send a test message** to your own number. Check WhatsApp and the reply in
   the log.
5. If you imported the sample file, delete those people (**Settings → Danger zone**) —
   the sample uses fake `90000000xx` numbers.
6. Upload the real data (**Upload** tab).

What gets sent to Turiya:

```http
POST {TURIYA_BASE_URL}/REST/directApi/message
key: {TURIYA_API_KEY}
wabaNumber: {WABA_NUMBER}
content-type: application/json

{
  "messaging_product": "whatsapp",
  "to": "919876543210",
  "type": "template",
  "template": {
    "name": "mar_birthday",
    "language": { "policy": "deterministic", "code": "mr" },
    "components": [
      { "type": "body", "parameters": [ { "type": "text", "text": "आरव पाटील" } ] }
    ]
  }
}
```

A send counts as **failed** if the HTTP status is not 2xx, or the reply contains `error`,
`errors`, `success: false` or `status: "error"/"failed"`. The full reply is saved in the log.

---

## 3. Uploading birthday data

**Upload** tab → choose file → **Check file** (nothing is saved yet) → **Add N people**.

- File types: `.xlsx`, `.xls`, `.csv`
- Columns (first row): `mobile, name, date, month, year` — in any order. Also understood:
  `Mobile No`, `Phone`, `Patient Name`, `DOB`, `मोबाईल`, `नाव`, `जन्मतारीख` …
- **mobile**: any style — `98765 43210`, `+91-98765-43210`, `09876543210`, Marathi digits.
  Stored as `919876543210`. Only Indian mobiles (starting 6–9) are accepted.
- **date / month / year**: `15 / 8 / 2018`, or month as `Aug` / `August` / `ऑगस्ट`.
  Year is optional. A full date (`15/08/2018`, `2018-08-15`, `15-Aug-18`, Excel date cell)
  in the date column works too. Dates are read as **DD/MM** (Indian style).
- **Duplicates** = same mobile **and** same name. Siblings sharing one phone number are kept
  as separate people (each gets their own wish).
- Rows with problems are skipped and listed with their Excel row number and the reason.

**Excel tips:** save CSVs as **"CSV UTF-8"** so Marathi names survive. If numbers show as
`9.87654E+09`, format the column as *Text* (or *Number, 0 decimals*) before exporting.

---

## 4. Deploy to the Hostinger VPS (Ubuntu)

You need: the VPS IP address, SSH access (root password or key from Hostinger hPanel),
and a (sub)domain, e.g. `birthdays.yourdomain.com`.

### 4.1 Point the domain at the VPS
In your domain's DNS add an **A record**: `birthdays` → `<VPS IP>`. (Takes 5–30 minutes.)

### 4.2 Log in and install the tools
```bash
ssh root@<VPS IP>

# a normal user for the app (safer than running as root)
adduser appuser            # choose a password
usermod -aG sudo appuser
su - appuser

# Node.js 24 LTS, git, nginx, build tools
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt-get install -y nodejs git nginx build-essential python3 sqlite3
node --version             # should print v24.x
sudo npm install -g pm2
```

### 4.3 Put the code on the VPS
First create the app folder (on the VPS):
```bash
sudo mkdir -p /var/www/birthday-app && sudo chown appuser:appuser /var/www/birthday-app
```
**Option A — GitHub (recommended):** push this folder to a **private** GitHub repo, then on the VPS:
```bash
git clone https://github.com/<you>/<repo>.git /var/www/birthday-app
```
**Option B — upload from Windows.** In PowerShell, in the project folder on your PC. This packs the
code but **leaves out** `node_modules` (Windows-only files), the built app, your `.env` and the database:
```powershell
tar --exclude=node_modules --exclude=dist --exclude=.env --exclude=data -czf birthday-app.tgz server client sample-data deploy package.json package-lock.json ecosystem.config.cjs README.md
scp birthday-app.tgz appuser@<VPS IP>:~/
```
then on the VPS: `tar -xzf ~/birthday-app.tgz -C /var/www/birthday-app && rm ~/birthday-app.tgz`

### 4.4 Install, configure, build
```bash
cd /var/www/birthday-app
npm install                       # installs server + client
cp server/.env.example server/.env
nano server/.env                  # edit, then Ctrl+O Enter (save), Ctrl+X (exit)
```
In `server/.env` on the VPS set: `HOST=127.0.0.1`, `NODE_ENV=production`, a new random
`JWT_SECRET`, your `ADMIN_PASSWORD`, `DRY_RUN`, and the Turiya values. Then:
```bash
chmod 600 server/.env             # only you can read the secrets
npm run build
npm test                          # optional: should say "pass 24"
```

### 4.5 Start it with pm2 (keeps it running 24/7)
```bash
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup                       # prints a command — copy it and run it (starts the app after reboots)
pm2 logs birthday-app             # should show "running on http://127.0.0.1:3000" — Ctrl+C to exit
```
⚠️ Never run more than **one** copy (`instances: 1`) — two copies would send every wish twice.

### 4.6 nginx (makes the app reachable on your domain)
```bash
sudo cp deploy/nginx-birthday.conf /etc/nginx/sites-available/birthday
sudo nano /etc/nginx/sites-available/birthday     # replace birthdays.example.com with your domain
sudo ln -s /etc/nginx/sites-available/birthday /etc/nginx/sites-enabled/
sudo nginx -t                                     # must say "syntax is ok"
sudo systemctl reload nginx
```

### 4.7 Firewall
```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
```
(Port 3000 stays closed to the internet — only nginx talks to the app.)

### 4.8 Free HTTPS certificate (certbot)
```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d birthdays.yourdomain.com  # choose "redirect" if asked
sudo certbot renew --dry-run                      # checks auto-renewal works
```
Open **https://birthdays.yourdomain.com** → log in. 🎉

### 4.9 Install on phones
- **Android (Chrome):** open the address → ⋮ menu → **Install app** (or Settings → Install app).
- **iPhone (Safari):** open the address → **Share** → **Add to Home Screen** → Add.

---

## 5. Everyday commands on the VPS

| Task | Command |
|---|---|
| Is it running? | `pm2 status` |
| See the logs | `pm2 logs birthday-app` |
| Restart (after editing `.env`) | `pm2 restart birthday-app` |
| Forgot the password | `cd /var/www/birthday-app/server && npm run reset-password -- "NewPassword123"` |
| Update to new code | `cd /var/www/birthday-app && git pull && npm install && npm run build && pm2 restart birthday-app` |

### Backups (important — the database holds all the data)
Everything is in one file: `server/data/birthday.db`. Daily backup at 02:00, keep 30 days:
```bash
mkdir -p ~/backups
crontab -e        # add this ONE line at the bottom:
0 2 * * * sqlite3 /var/www/birthday-app/server/data/birthday.db ".backup '/home/appuser/backups/birthday-$(date +\%F).db'" && find /home/appuser/backups -name 'birthday-*.db' -mtime +30 -delete
```
Also: **Settings → Download all people (CSV)** for a copy on your phone/PC.

---

## 6. How it works (short)

- **08:00 every day (Asia/Kolkata)** node-cron runs the birthday job. The VPS timezone does not matter.
- It picks people with `opted_in = 1` whose `dob_day`/`dob_month` is today.
- **29 Feb** birthdays are wished on **28 Feb** in non-leap years (and on 29 Feb in leap years).
- **No double messages:** a person who already got a successful wish today is skipped — even
  if "Send now" is pressed again or the server restarts. **Failed** sends are retried by "Send now".
- **Missed 08:00?** (server was off) — on start-up the app catches up, but only until 21:00.
- Messages go one by one with a 1-second pause (`SEND_DELAY_MS`).
- **DRY_RUN=true**: nothing is sent; the log shows exactly what *would* have been sent.
  Dry-run messages don't block real sends later the same day.
- Login: one admin user, bcrypt-hashed password, JWT token valid 30 days, max 10 wrong
  attempts per 15 minutes. Changing the password logs out all phones.

### API (all need `Authorization: Bearer <token>` except login and health)

| Method | Address | What |
|---|---|---|
| POST | `/api/auth/login` | `{username, password}` → `{token}` |
| POST | `/api/auth/change-password` | `{currentPassword, newPassword}` |
| GET | `/api/people?q=&status=&sort=&page=` | list / search |
| POST / PUT / PATCH / DELETE | `/api/people[/:id]` | add / edit / opt-out / delete |
| GET | `/api/people/export` | CSV download |
| POST | `/api/import?commit=false\|true` | upload file (field `file`) |
| GET | `/api/dashboard` | today + next 7 days |
| GET | `/api/stats` | counts |
| POST | `/api/run-today-now` | send today's wishes now |
| GET | `/api/run-status` | progress of the current run |
| POST | `/api/send-test` | `{mobile, name}` |
| GET | `/api/messages?status=&kind=&date=&q=` | message log |
| GET | `/api/settings` | setup (no secrets) |
| GET | `/api/health` | `{ok: true}` (no login) |

---

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| Server won't start: "JWT_SECRET must be…" | Put a long random `JWT_SECRET` in `server/.env`. |
| "No admin user yet" | Put `ADMIN_PASSWORD` in `server/.env` (first start only). |
| Messages "Failed" | Message log → tap the message → read Turiya's reply. Common: wrong API key / WABA number, template name or language not approved, number not on WhatsApp. |
| Marathi names look like `à¤…` | The CSV was not UTF-8. In Excel: *Save As → CSV UTF-8*. Or upload the `.xlsx` directly. |
| Website shows "502 Bad Gateway" | The app is not running: `pm2 status`, `pm2 logs birthday-app`. |
| Wishes didn't go out at 08:00 | `pm2 logs birthday-app` — look for `[job]` lines. Check `DRY_RUN` in `.env`. |
| Phone shows old version | Close and reopen the app (it updates itself automatically). |

Secrets live only in `server/.env` (never committed — see `.gitignore`).
