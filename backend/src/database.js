const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'ecl_provision.db');

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initTables(db);
    seedDefaults(db);
  }
  return db;
}

function initTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ar_billed (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity TEXT,
      customer TEXT,
      customer_type TEXT,
      currency TEXT,
      current_amount REAL DEFAULT 0,
      days_1_30 REAL DEFAULT 0,
      days_31_60 REAL DEFAULT 0,
      days_61_90 REAL DEFAULT 0,
      days_91_120 REAL DEFAULT 0,
      days_121_150 REAL DEFAULT 0,
      days_151_180 REAL DEFAULT 0,
      days_181_210 REAL DEFAULT 0,
      days_211_240 REAL DEFAULT 0,
      days_241_270 REAL DEFAULT 0,
      days_271_300 REAL DEFAULT 0,
      days_301_330 REAL DEFAULT 0,
      days_331_360 REAL DEFAULT 0,
      days_361_720 REAL DEFAULT 0,
      days_720_plus REAL DEFAULT 0,
      entity_code TEXT,
      region TEXT,
      fx_rate REAL DEFAULT 1,
      include_flag TEXT,
      upload_id TEXT
    );

    CREATE TABLE IF NOT EXISTS ar_unbilled (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity TEXT,
      customer TEXT,
      customer_type TEXT,
      currency TEXT,
      current_amount REAL DEFAULT 0,
      days_1_30 REAL DEFAULT 0,
      days_31_60 REAL DEFAULT 0,
      days_61_90 REAL DEFAULT 0,
      days_91_120 REAL DEFAULT 0,
      days_121_150 REAL DEFAULT 0,
      days_151_180 REAL DEFAULT 0,
      days_181_210 REAL DEFAULT 0,
      days_211_240 REAL DEFAULT 0,
      days_241_270 REAL DEFAULT 0,
      days_271_300 REAL DEFAULT 0,
      days_301_330 REAL DEFAULT 0,
      days_331_360 REAL DEFAULT 0,
      days_361_720 REAL DEFAULT 0,
      days_720_plus REAL DEFAULT 0,
      entity_code TEXT,
      region TEXT,
      fx_rate REAL DEFAULT 1,
      include_flag TEXT,
      classification TEXT,
      upload_id TEXT
    );

    CREATE TABLE IF NOT EXISTS trial_balance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_code TEXT,
      entity_name TEXT,
      gl_code TEXT,
      gl_name TEXT,
      amount REAL DEFAULT 0,
      upload_id TEXT
    );

    CREATE TABLE IF NOT EXISTS fx_rates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      currency TEXT UNIQUE,
      rate REAL
    );

    CREATE TABLE IF NOT EXISTS entity_index (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_code TEXT UNIQUE,
      entity_name TEXT,
      region TEXT,
      currency TEXT,
      scope TEXT,
      status TEXT
    );

    CREATE TABLE IF NOT EXISTS ecl_rate_matrices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      matrix_type TEXT,
      bucket_index INTEGER,
      rate REAL,
      UNIQUE(matrix_type, bucket_index)
    );

    CREATE TABLE IF NOT EXISTS uploads (
      id TEXT PRIMARY KEY,
      file_type TEXT,
      filename TEXT,
      uploaded_at TEXT,
      row_count INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT,
      details TEXT,
      timestamp TEXT DEFAULT (datetime('now'))
    );
  `);
}

function seedDefaults(db) {
  // Seed ECL rate matrices if empty
  const count = db.prepare('SELECT COUNT(*) as cnt FROM ecl_rate_matrices').get();
  if (count.cnt === 0) {
    const privateRates = [0, 0, 2.5, 5, 7.5, 10, 25, 75, 100, 100, 100, 100, 100, 100, 100];
    const publicRates = [0, 0, 0, 0, 0, 0, 5, 7.5, 10, 12.5, 15, 17.5, 25, 50, 85];

    const insert = db.prepare(
      'INSERT INTO ecl_rate_matrices (matrix_type, bucket_index, rate) VALUES (?, ?, ?)'
    );

    const insertAll = db.transaction(() => {
      const types = [
        { key: 'billed_private', rates: privateRates },
        { key: 'billed_public', rates: publicRates },
        { key: 'unbilled_private', rates: privateRates },
        { key: 'unbilled_public', rates: publicRates },
      ];
      for (const t of types) {
        for (let i = 0; i < t.rates.length; i++) {
          insert.run(t.key, i, t.rates[i]);
        }
      }
    });
    insertAll();
  }

  // Seed default FX rates if empty
  const fxCount = db.prepare('SELECT COUNT(*) as cnt FROM fx_rates').get();
  if (fxCount.cnt === 0) {
    const defaultFx = [
      { currency: 'AED', rate: 3.6729 },
      { currency: 'QAR', rate: 3.641 },
      { currency: 'SAR', rate: 3.7508 },
      { currency: 'MAD', rate: 9.12 },
      { currency: 'ZAR', rate: 16.57 },
      { currency: 'USD', rate: 1.0 },
    ];
    const insertFx = db.prepare(
      'INSERT OR IGNORE INTO fx_rates (currency, rate) VALUES (?, ?)'
    );
    const insertAllFx = db.transaction(() => {
      for (const fx of defaultFx) {
        insertFx.run(fx.currency, fx.rate);
      }
    });
    insertAllFx();
  }
}

function logAudit(db, action, details) {
  db.prepare('INSERT INTO audit_log (action, details, timestamp) VALUES (?, ?, datetime(\'now\'))').run(
    action,
    typeof details === 'string' ? details : JSON.stringify(details)
  );
}

module.exports = { getDb, logAudit };
