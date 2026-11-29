// Consistent online backups with retention. Uses SQLite's VACUUM INTO, so it is safe while the server runs.
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

function backupDatabase({ dbPath, backupDir, keep = 14 }) {
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = path.join(backupDir, `desk-${stamp}.sqlite`);
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    db.prepare('VACUUM INTO ?').run(target);
  } finally {
    db.close();
  }
  const files = fs.readdirSync(backupDir)
    .filter((name) => /^desk-.*\.sqlite$/.test(name))
    .map((name) => ({ name, time: fs.statSync(path.join(backupDir, name)).mtimeMs }))
    .sort((a, b) => b.time - a.time);
  files.slice(keep).forEach((file) => fs.unlinkSync(path.join(backupDir, file.name)));
  return { target, kept: Math.min(files.length, keep), removed: Math.max(0, files.length - keep) };
}

module.exports = { backupDatabase };

if (require.main === module) {
  const dbPath = process.env.DB_PATH || path.join(__dirname, '..', 'database.sqlite');
  const backupDir = process.env.BACKUP_DIR || path.join(__dirname, '..', 'backups', 'scheduled');
  const result = backupDatabase({ dbPath, backupDir, keep: Number(process.env.BACKUP_KEEP || 14) });
  console.log(`Backup written: ${result.target} (kept ${result.kept}, removed ${result.removed})`);
}
