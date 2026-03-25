const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const ExcelJS = require('exceljs');

const { getDb, logAudit } = require('./database');
const { parseARBilled, parseARUnbilled, parseTrialBalance, parseFXRates, parseEntityIndex, BUCKET_FIELDS } = require('./upload');
const { calculateECL, getDashboardData, getReconData, getAgingData, getEclRateMatrices, BUCKET_NAMES } = require('./ecl-engine');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Multer configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${uuidv4().slice(0, 8)}${ext}`);
  },
});
const upload = multer({ storage });

// ==================== UPLOAD ROUTE ====================

app.post('/api/upload/:type', upload.single('file'), (req, res) => {
  try {
    const { type } = req.params;
    const validTypes = ['ar_billed', 'ar_unbilled', 'trial_balance', 'fx_rates', 'entity_index'];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ error: `Invalid type. Must be one of: ${validTypes.join(', ')}` });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const db = getDb();
    const filePath = req.file.path;
    const uploadId = uuidv4();
    let rowCount = 0;

    // Clear existing data of this type
    db.prepare(`DELETE FROM ${type}`).run();

    switch (type) {
      case 'ar_billed': {
        const rows = parseARBilled(filePath);
        rowCount = rows.length;
        const insert = db.prepare(`
          INSERT INTO ar_billed (entity, customer, customer_type, currency, current_amount, days_1_30, days_31_60, days_61_90, days_91_120, days_121_150, days_151_180, days_181_210, days_211_240, days_241_270, days_271_300, days_301_330, days_331_360, days_361_720, days_720_plus, entity_code, region, fx_rate, include_flag, upload_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const insertAll = db.transaction(() => {
          for (const r of rows) {
            insert.run(r.entity, r.customer, r.customer_type, r.currency, r.current_amount, r.days_1_30, r.days_31_60, r.days_61_90, r.days_91_120, r.days_121_150, r.days_151_180, r.days_181_210, r.days_211_240, r.days_241_270, r.days_271_300, r.days_301_330, r.days_331_360, r.days_361_720, r.days_720_plus, r.entity_code, r.region, r.fx_rate, r.include_flag, uploadId);
          }
        });
        insertAll();
        break;
      }
      case 'ar_unbilled': {
        const rows = parseARUnbilled(filePath);
        rowCount = rows.length;
        const insert = db.prepare(`
          INSERT INTO ar_unbilled (entity, customer, customer_type, currency, current_amount, days_1_30, days_31_60, days_61_90, days_91_120, days_121_150, days_151_180, days_181_210, days_211_240, days_241_270, days_271_300, days_301_330, days_331_360, days_361_720, days_720_plus, entity_code, region, fx_rate, include_flag, classification, upload_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const insertAll = db.transaction(() => {
          for (const r of rows) {
            insert.run(r.entity, r.customer, r.customer_type, r.currency, r.current_amount, r.days_1_30, r.days_31_60, r.days_61_90, r.days_91_120, r.days_121_150, r.days_151_180, r.days_181_210, r.days_211_240, r.days_241_270, r.days_271_300, r.days_301_330, r.days_331_360, r.days_361_720, r.days_720_plus, r.entity_code, r.region, r.fx_rate, r.include_flag, r.classification, uploadId);
          }
        });
        insertAll();
        break;
      }
      case 'trial_balance': {
        const rows = parseTrialBalance(filePath);
        rowCount = rows.length;
        const insert = db.prepare(`
          INSERT INTO trial_balance (entity_code, entity_name, gl_code, gl_name, amount, upload_id)
          VALUES (?, ?, ?, ?, ?, ?)
        `);
        const insertAll = db.transaction(() => {
          for (const r of rows) {
            insert.run(r.entity_code, r.entity_name, r.gl_code, r.gl_name, r.amount, uploadId);
          }
        });
        insertAll();
        break;
      }
      case 'fx_rates': {
        const rows = parseFXRates(filePath);
        rowCount = rows.length;
        const insert = db.prepare('INSERT OR REPLACE INTO fx_rates (currency, rate) VALUES (?, ?)');
        const insertAll = db.transaction(() => {
          for (const r of rows) {
            insert.run(r.currency, r.rate);
          }
        });
        insertAll();
        break;
      }
      case 'entity_index': {
        const rows = parseEntityIndex(filePath);
        rowCount = rows.length;
        const insert = db.prepare('INSERT OR REPLACE INTO entity_index (entity_code, entity_name, region, currency, scope, status) VALUES (?, ?, ?, ?, ?, ?)');
        const insertAll = db.transaction(() => {
          for (const r of rows) {
            insert.run(r.entity_code, r.entity_name, r.region, r.currency, r.scope, r.status);
          }
        });
        insertAll();
        break;
      }
    }

    // Record upload
    db.prepare('INSERT INTO uploads (id, file_type, filename, uploaded_at, row_count) VALUES (?, ?, ?, datetime(\'now\'), ?)').run(uploadId, type, req.file.originalname, rowCount);

    logAudit(db, 'upload', { type, filename: req.file.originalname, rows: rowCount, upload_id: uploadId });

    res.json({ success: true, upload_id: uploadId, type, filename: req.file.originalname, row_count: rowCount });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==================== GET DATA ====================

app.get('/api/data/:type', (req, res) => {
  try {
    const { type } = req.params;
    const validTypes = ['ar_billed', 'ar_unbilled', 'trial_balance', 'fx_rates', 'entity_index'];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ error: `Invalid type. Must be one of: ${validTypes.join(', ')}` });
    }

    const db = getDb();
    const rows = db.prepare(`SELECT * FROM ${type}`).all();
    const uploadInfo = db.prepare('SELECT * FROM uploads WHERE file_type = ? ORDER BY uploaded_at DESC LIMIT 1').get(type);

    res.json({ data: rows, upload_info: uploadInfo || null, count: rows.length });
  } catch (err) {
    console.error('Get data error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==================== DELETE DATA ====================

app.delete('/api/data/:type', (req, res) => {
  try {
    const { type } = req.params;
    const validTypes = ['ar_billed', 'ar_unbilled', 'trial_balance', 'fx_rates', 'entity_index'];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ error: `Invalid type. Must be one of: ${validTypes.join(', ')}` });
    }

    const db = getDb();
    const result = db.prepare(`DELETE FROM ${type}`).run();
    logAudit(db, 'clear_data', { type, rows_deleted: result.changes });

    res.json({ success: true, type, rows_deleted: result.changes });
  } catch (err) {
    console.error('Delete data error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==================== ECL RATES ====================

app.get('/api/ecl/rates', (req, res) => {
  try {
    const db = getDb();
    const matrices = getEclRateMatrices(db);
    res.json({ rates: matrices, bucket_names: BUCKET_NAMES });
  } catch (err) {
    console.error('Get ECL rates error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/ecl/rates', (req, res) => {
  try {
    const db = getDb();
    const { rates } = req.body;

    if (!rates || typeof rates !== 'object') {
      return res.status(400).json({ error: 'Request body must contain a "rates" object with matrix_type keys' });
    }

    const update = db.prepare('UPDATE ecl_rate_matrices SET rate = ? WHERE matrix_type = ? AND bucket_index = ?');
    const insert = db.prepare('INSERT OR REPLACE INTO ecl_rate_matrices (matrix_type, bucket_index, rate) VALUES (?, ?, ?)');

    const updateAll = db.transaction(() => {
      for (const [matrixType, rateArray] of Object.entries(rates)) {
        if (!Array.isArray(rateArray)) continue;
        for (let i = 0; i < rateArray.length; i++) {
          const result = update.run(rateArray[i], matrixType, i);
          if (result.changes === 0) {
            insert.run(matrixType, i, rateArray[i]);
          }
        }
      }
    });
    updateAll();

    logAudit(db, 'update_ecl_rates', { matrices_updated: Object.keys(rates) });

    const updatedMatrices = getEclRateMatrices(db);
    res.json({ success: true, rates: updatedMatrices, bucket_names: BUCKET_NAMES });
  } catch (err) {
    console.error('Update ECL rates error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==================== ECL CALCULATE ====================

app.get('/api/ecl/calculate', (req, res) => {
  try {
    const db = getDb();
    const results = calculateECL(db);
    logAudit(db, 'ecl_calculation', { rows_processed: results.row_count, total_ecl: results.total_ecl });
    res.json(results);
  } catch (err) {
    console.error('ECL calculation error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==================== DASHBOARD ====================

app.get('/api/dashboard', (req, res) => {
  try {
    const db = getDb();
    const dashboard = getDashboardData(db);
    res.json(dashboard);
  } catch (err) {
    console.error('Dashboard error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==================== RECONCILIATION ====================

app.get('/api/recon', (req, res) => {
  try {
    const db = getDb();
    const recon = getReconData(db);
    res.json(recon);
  } catch (err) {
    console.error('Recon error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==================== AGING ANALYTICS ====================

app.get('/api/aging', (req, res) => {
  try {
    const db = getDb();
    const aging = getAgingData(db);
    res.json(aging);
  } catch (err) {
    console.error('Aging error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==================== AUDIT LOG ====================

app.get('/api/audit', (req, res) => {
  try {
    const db = getDb();
    const logs = db.prepare('SELECT * FROM audit_log ORDER BY timestamp DESC LIMIT 200').all();
    res.json({ audit_log: logs });
  } catch (err) {
    console.error('Audit error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==================== EXPORT ====================

app.get('/api/export/xlsx', async (req, res) => {
  try {
    const db = getDb();
    const eclResults = calculateECL(db);
    const dashboard = getDashboardData(db);

    const workbook = new ExcelJS.Workbook();

    // Sheet 1: ECL Summary by Entity
    const summarySheet = workbook.addWorksheet('ECL Summary');
    summarySheet.columns = [
      { header: 'Entity Code', key: 'entity_code', width: 15 },
      { header: 'Entity', key: 'entity', width: 25 },
      { header: 'Region', key: 'region', width: 12 },
      { header: 'Gross Billed (USD)', key: 'gross_billed', width: 18 },
      { header: 'ECL Billed (USD)', key: 'ecl_billed', width: 18 },
      { header: 'Gross Unbilled (USD)', key: 'gross_unbilled', width: 18 },
      { header: 'ECL Unbilled (USD)', key: 'ecl_unbilled', width: 18 },
      { header: 'Total Gross (USD)', key: 'total_gross', width: 18 },
      { header: 'Total ECL (USD)', key: 'total_ecl', width: 18 },
    ];
    for (const e of eclResults.by_entity) {
      summarySheet.addRow({
        ...e,
        total_gross: e.gross_billed + e.gross_unbilled,
        total_ecl: e.ecl_billed + e.ecl_unbilled,
      });
    }

    // Sheet 2: ECL Detailed
    const detailSheet = workbook.addWorksheet('ECL Detail');
    const detailColumns = [
      { header: 'AR Type', key: 'ar_type', width: 10 },
      { header: 'Entity', key: 'entity', width: 25 },
      { header: 'Entity Code', key: 'entity_code', width: 15 },
      { header: 'Customer', key: 'customer', width: 30 },
      { header: 'Customer Type', key: 'customer_type', width: 12 },
      { header: 'Currency', key: 'currency', width: 8 },
      { header: 'Region', key: 'region', width: 12 },
      { header: 'FX Rate', key: 'fx_rate', width: 10 },
      { header: 'Gross USD', key: 'gross_usd', width: 15 },
      { header: 'ECL USD', key: 'ecl_usd', width: 15 },
      { header: 'ECL %', key: 'ecl_pct', width: 10 },
    ];
    detailSheet.columns = detailColumns;
    for (const d of eclResults.detailed) {
      detailSheet.addRow({
        ar_type: d.ar_type,
        entity: d.entity,
        entity_code: d.entity_code,
        customer: d.customer,
        customer_type: d.customer_type,
        currency: d.currency,
        region: d.region,
        fx_rate: d.fx_rate,
        gross_usd: d.gross_usd,
        ecl_usd: d.ecl_usd,
        ecl_pct: d.ecl_pct,
      });
    }

    // Sheet 3: Dashboard - ECL Review
    const dashSheet = workbook.addWorksheet('Dashboard');
    dashSheet.columns = [
      { header: 'Region', key: 'region', width: 12 },
      { header: 'Gross AR (USD)', key: 'gross_ar', width: 18 },
      { header: 'TB Provision (USD)', key: 'tb_provision', width: 18 },
      { header: 'Model ECL (USD)', key: 'model_ecl', width: 18 },
      { header: 'Over/(Under) (USD)', key: 'over_under', width: 18 },
      { header: 'Over/(Under) %', key: 'over_under_pct', width: 15 },
    ];
    for (const r of dashboard.ecl_review) {
      dashSheet.addRow(r);
    }

    // Sheet 4: ECL by Region
    const regionSheet = workbook.addWorksheet('By Region');
    regionSheet.columns = [
      { header: 'Region', key: 'region', width: 12 },
      { header: 'Gross Billed (USD)', key: 'gross_billed', width: 18 },
      { header: 'ECL Billed (USD)', key: 'ecl_billed', width: 18 },
      { header: 'Gross Unbilled (USD)', key: 'gross_unbilled', width: 18 },
      { header: 'ECL Unbilled (USD)', key: 'ecl_unbilled', width: 18 },
    ];
    for (const r of eclResults.by_region) {
      regionSheet.addRow(r);
    }

    logAudit(db, 'export_xlsx', { sheets: 4, detail_rows: eclResults.detailed.length });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=ecl_provision_report.xlsx');

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('Export error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==================== FX RATES ====================

app.get('/api/fx-rates', (req, res) => {
  try {
    const db = getDb();
    const rates = db.prepare('SELECT currency, rate FROM fx_rates').all();
    res.json(rates);
  } catch (err) {
    console.error('Get FX rates error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/fx-rates', (req, res) => {
  try {
    const db = getDb();
    const { rates } = req.body;
    if (!Array.isArray(rates)) return res.status(400).json({ error: 'rates must be an array' });

    const upsert = db.prepare('INSERT OR REPLACE INTO fx_rates (currency, rate) VALUES (?, ?)');
    db.transaction(() => {
      db.prepare('DELETE FROM fx_rates').run();
      for (const r of rates) {
        if (r.currency && r.rate) upsert.run(r.currency, r.rate);
      }
    })();

    logAudit(db, 'update_fx_rates', { count: rates.length });
    res.json({ success: true, message: 'FX rates updated' });
  } catch (err) {
    console.error('Update FX rates error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==================== FRONTEND-COMPATIBLE ROUTES ====================

// Alias routes for frontend API calls
app.get('/api/ecl-rates', (req, res) => {
  try {
    const db = getDb();
    const matrices = getEclRateMatrices(db);
    // Return as flat array for frontend
    const result = [];
    for (const [matrixType, rates] of Object.entries(matrices)) {
      const [type, sector] = matrixType.split('_');
      for (let i = 0; i < rates.length; i++) {
        result.push({ type, sector, bucket: BUCKET_NAMES[i], rate: rates[i] });
      }
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/ecl-rates', (req, res) => {
  try {
    const db = getDb();
    const { rates } = req.body;
    if (!Array.isArray(rates)) return res.status(400).json({ error: 'rates must be an array' });

    const update = db.prepare('UPDATE ecl_rate_matrices SET rate = ? WHERE matrix_type = ? AND bucket_index = ?');
    const insert = db.prepare('INSERT OR REPLACE INTO ecl_rate_matrices (matrix_type, bucket_index, rate) VALUES (?, ?, ?)');

    db.transaction(() => {
      for (const r of rates) {
        const matrixType = `${r.type}_${r.sector}`;
        const bucketIdx = BUCKET_NAMES.indexOf(r.bucket);
        if (bucketIdx === -1) continue;
        const result = update.run(r.rate, matrixType, bucketIdx);
        if (result.changes === 0) insert.run(matrixType, bucketIdx, r.rate);
      }
    })();

    logAudit(db, 'update_ecl_rates', { count: rates.length });
    res.json({ success: true, message: 'ECL rates updated' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/calculate', (req, res) => {
  try {
    const db = getDb();
    const results = calculateECL(db);
    logAudit(db, 'ecl_calculation', { rows_processed: results.row_count, total_ecl: results.total_ecl });
    res.json({ success: true, message: `ECL calculated for ${results.row_count} rows. Total ECL: $${results.total_ecl.toFixed(2)}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/upload/status', (req, res) => {
  try {
    const db = getDb();
    const types = ['ar_billed', 'ar_unbilled', 'trial_balance', 'fx_rates', 'entity_index'];
    const keyMap = { ar_billed: 'arBilled', ar_unbilled: 'arUnbilled', trial_balance: 'trialBalance', fx_rates: 'fxRates', entity_index: 'entityIndex' };

    const status = {};
    for (const type of types) {
      const upload = db.prepare('SELECT * FROM uploads WHERE file_type = ? ORDER BY uploaded_at DESC LIMIT 1').get(type);
      status[keyMap[type]] = upload
        ? { uploaded: true, fileName: upload.filename, rowCount: upload.row_count, uploadedAt: upload.uploaded_at }
        : { uploaded: false };
    }
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/data/all', (req, res) => {
  try {
    const db = getDb();
    const tables = ['ar_billed', 'ar_unbilled', 'trial_balance'];
    db.transaction(() => {
      for (const t of tables) db.prepare(`DELETE FROM ${t}`).run();
      db.prepare('DELETE FROM uploads').run();
    })();
    logAudit(db, 'clear_all_data', {});
    res.json({ success: true, message: 'All data cleared' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/export/xlsx', async (req, res) => {
  try {
    const db = getDb();
    const eclResults = calculateECL(db);
    const dashboard = getDashboardData(db);
    const workbook = new ExcelJS.Workbook();

    const summarySheet = workbook.addWorksheet('ECL Summary');
    summarySheet.columns = [
      { header: 'Entity Code', key: 'entity_code', width: 15 },
      { header: 'Entity', key: 'entity', width: 25 },
      { header: 'Region', key: 'region', width: 12 },
      { header: 'Gross Billed (USD)', key: 'gross_billed', width: 18 },
      { header: 'ECL Billed (USD)', key: 'ecl_billed', width: 18 },
      { header: 'Gross Unbilled (USD)', key: 'gross_unbilled', width: 18 },
      { header: 'ECL Unbilled (USD)', key: 'ecl_unbilled', width: 18 },
    ];
    for (const e of eclResults.by_entity) summarySheet.addRow(e);

    logAudit(db, 'export_xlsx', { rows: eclResults.detailed.length });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=ecl_provision_report.xlsx');
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/export/pdf', (req, res) => {
  res.status(501).json({ error: 'PDF export coming in Phase 3' });
});

// ==================== STATIC FILES ====================

const publicDir = path.join(__dirname, '..', 'public');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
  app.get('*', (req, res) => {
    if (!req.path.startsWith('/api')) {
      res.sendFile(path.join(publicDir, 'index.html'));
    }
  });
}

// ==================== START SERVER ====================

app.listen(PORT, () => {
  getDb();
  console.log(`ECL Provision Calculator backend running on port ${PORT}`);
});

module.exports = app;
