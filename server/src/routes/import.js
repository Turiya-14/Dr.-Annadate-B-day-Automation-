// /api/import — upload a CSV / Excel file.
//   ?commit=false → only CHECK the file and show what would happen
//   ?commit=true  → really save the good rows
import { Router } from 'express';
import multer from 'multer';
import { importFile, ImportError } from '../lib/importer.js';

const router = Router();

// Keep the upload in memory (never written to disk), max 10 MB.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });

// Browsers send file names as UTF-8, but some multer versions read them as latin1.
// Repair Marathi file names when that happened.
function fixFileName(name) {
  if (/[^\u0000-ÿ]/.test(name)) return name; // already proper Unicode
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return decoded.includes('�') ? name : decoded;
}

router.post('/', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Please choose a file first' });
  const commit = String(req.query.commit ?? req.body?.commit ?? 'false') === 'true';
  const fileName = fixFileName(req.file.originalname);
  try {
    res.json(importFile(req.file.buffer, fileName, { commit }));
  } catch (err) {
    if (err instanceof ImportError) return res.status(400).json({ error: err.message });
    throw err;
  }
});

export default router;
