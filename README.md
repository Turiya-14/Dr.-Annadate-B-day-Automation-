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
├── deploy/setup-vps.sh      ← one-command VPS setup (see section 4)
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

It works like putting a website online, with one difference: this app is a **program that keeps
running** (it sends the wishes at 08:00 every day). The setup script installs what that needs
(its own Node.js 24 in `/opt/birthday-node`, its own pm2, one nginx site, HTTPS) and is made for a
**shared server**: other websites, the system's Node.js and other pm2 apps are not changed, and
programs that are already installed (nginx, certbot …) are not upgraded.

You type the commands in the VPS **web console** (hPanel → VPS → Browser terminal), as root.

### 4.1 Code on GitHub
Repository: https://github.com/Turiya-14/Dr.-Annadate-B-day-Automation- (public is fine: `.env`,
the database, the Excel files and `node_modules` are never uploaded — see `.gitignore`).
After changing code on your PC: `git add .` → `git commit -m "…"` → `git push`, then `birthday update` on the VPS.

### 4.2 DNS record
In your domain's DNS add an **A record**: `birthdays` → `<VPS IP>` (takes 5–30 minutes).
On **Cloudflare**, set the record to **DNS only (grey cloud)**, otherwise HTTPS cannot be set up.
No domain? Use the VPS's free Hostinger name `srvXXXXXX.hstgr.cloud` (hPanel → VPS → Overview).

### 4.3 Download the code (once)
```bash
apt update && apt install -y git
git clone https://github.com/Turiya-14/Dr.-Annadate-B-day-Automation-.git /var/www/birthday-app
cd /var/www/birthday-app
```

### 4.4 Only if the repository is made private later
The VPS then needs a read-only "deploy key" for `birthday update` to keep working:
```bash
ssh-keygen -t ed25519 -N "" -C "vps-deploy" -f ~/.ssh/birthday_deploy
cat ~/.ssh/birthday_deploy.pub
```
Copy the line it prints → GitHub repo → **Settings → Deploy keys → Add deploy key** (title `vps`,
leave "Allow write access" **off**) → **Add key**. Then:
```bash
cd /var/www/birthday-app
git config core.sshCommand "ssh -i ~/.ssh/birthday_deploy -o IdentitiesOnly=yes"
git remote set-url origin git@github.com:Turiya-14/Dr.-Annadate-B-day-Automation-.git
```

### 4.5 Run the setup script
```bash
bash deploy/setup-vps.sh birthdays.yourdomain.com
```
It asks for three things: a **password for the app**, the **Turiya API key**, the **WABA number**.
It finishes in **test mode** (nothing is sent). If the DNS record already works it also gets the
free HTTPS certificate (certbot asks for an email and to accept Let's Encrypt's terms); if not, it
prints the one `certbot` command to run later. Running the script again is safe: if a run was
interrupted (for example the browser page was refreshed), just run it again — it asks for whatever
is still missing. **Don't refresh the web console page while it runs.**

### 4.6 Load the data and test
1. Open **https://birthdays.yourdomain.com** and log in (`admin` + the password you chose).
2. **Upload** → choose `112-Vaijapur_for_app.xlsx` → **Check File** → **Add**.
3. **Settings → Check Turiya Connection** → must say "Connected … template found".
4. **Settings → Test Message** → your number → **Send for real** → check WhatsApp.

### 4.7 Go live
Only when the test arrived **and the copy on your PC is not running** (two copies = double wishes):
```bash
birthday go-live
```

### 4.8 Install on phones
- **Android (Chrome):** open the address → ⋮ menu → **Install app**.
- **iPhone (Safari):** open the address → **Share** → **Add to Home Screen** → Add.

---

## 5. Everyday commands on the VPS (web console)

| Task | Command |
|---|---|
| Is it running? | `birthday status` |
| What did it do? (logs) | `birthday logs` |
| Restart (after editing `server/.env`) | `birthday restart` |
| Get new code from GitHub | `birthday update` |
| Real sending on / off | `birthday go-live` / `birthday test-mode` |
| Backup now | `birthday backup` |
| Forgot the app password | `birthday reset-password "NewPassword123"` |

A database backup also runs **automatically every night** (kept 30 days in `/home/birthday/backups`).
Also: **Settings → Export All People (CSV)** for a copy on your phone or PC.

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
| Website shows "502 Bad Gateway" | The app is not running: `birthday status`, then `birthday logs` for the reason. |
| Wishes didn't go out at 08:00 | `birthday logs` — look for `[job]` lines. Still in test mode? Run `birthday go-live`. |
| Phone shows old version | Close and reopen the app (it updates itself automatically). |

Secrets live only in `server/.env` (never committed — see `.gitignore`).
