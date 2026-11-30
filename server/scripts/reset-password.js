// Forgot the admin password? On the server run:
//   npm run reset-password -- "MyNewPassword123"
// (optionally a new username as 2nd value). All logged-in phones are logged out.
import { setPassword, MIN_PASSWORD_LENGTH } from '../src/auth.js';

const [newPassword, username] = process.argv.slice(2);
if (!newPassword || newPassword.length < MIN_PASSWORD_LENGTH) {
  console.error(`Usage: npm run reset-password -- "<new password, at least ${MIN_PASSWORD_LENGTH} characters>" [username]`);
  process.exit(1);
}
const admin = setPassword(newPassword, username);
console.log(`Password updated for "${admin.username}". Log in again on every phone.`);
