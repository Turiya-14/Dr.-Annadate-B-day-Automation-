// Saves the Turiya API key into server/.env WITHOUT showing it on screen.
//   npm run set-key        (from the server folder)
// Paste the key (Ctrl+V or right-click) and press Enter. It is shown as • dots.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envPath = process.env.ENV_FILE || path.join(serverRoot, '.env');

function problemWith(key) {
  if (!key) return 'Nothing was pasted.';
  if (/[*•]/.test(key)) return 'The key contains * or • — that looks like a hidden key. Copy the real key.';
  if (/[\s"']/.test(key)) return 'The key contains spaces or quotes. Copy only the key itself.';
  if (key.length < 8) return 'This is too short to be an API key.';
  return null;
}

function save(raw) {
  const key = raw.trim();
  const problem = problemWith(key);
  if (problem) {
    console.log(`\n✗ Not saved: ${problem}\n  Run "npm run set-key" again.`);
    process.exit(1);
  }
  if (!fs.existsSync(envPath)) {
    console.log(`\n✗ ${envPath} not found. Create it from .env.example first.`);
    process.exit(1);
  }
  let text = fs.readFileSync(envPath, 'utf8');
  if (/^TURIYA_API_KEY=.*$/m.test(text)) text = text.replace(/^TURIYA_API_KEY=.*$/m, () => `TURIYA_API_KEY=${key}`);
  else text += `${text.endsWith('\n') ? '' : '\n'}TURIYA_API_KEY=${key}\n`;
  fs.writeFileSync(envPath, text);
  console.log(`\n✓ Saved the Turiya API key (${key.length} characters) into server/.env.`);
  console.log('  Now tell Claude "key saved" — the app will be restarted and the connection checked.');
  process.exit(0);
}

console.log('Paste the FULL Turiya API key and press Enter (it will show as • dots):');

if (!process.stdin.isTTY) {
  // Not a real terminal (e.g. piped input): read the first line.
  let data = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (c) => (data += c));
  process.stdin.on('end', () => save(data.split(/\r?\n/)[0] || ''));
} else {
  let key = '';
  process.stdin.setRawMode(true);
  process.stdin.setEncoding('utf8');
  process.stdin.resume();
  process.stdin.on('data', (chunk) => {
    for (const ch of chunk) {
      if (ch === '\r' || ch === '\n') {
        process.stdin.setRawMode(false);
        return save(key);
      }
      if (ch === '\u0003') {
        console.log('\nCancelled.');
        process.exit(1);
      }
      if (ch === '\u007f' || ch === '\b') {
        if (key) {
          key = key.slice(0, -1);
          process.stdout.write('\b \b');
        }
        continue;
      }
      if (ch >= ' ') {
        key += ch;
        process.stdout.write('•');
      }
    }
  });
}
