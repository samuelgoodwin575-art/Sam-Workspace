const XLSX = require('xlsx');
const Papa = require('papaparse');
const fs = require('fs');
const path = require('path');

const BUCKET_FIELDS = [
  'current_amount', 'days_1_30', 'days_31_60', 'days_61_90', 'days_91_120',
  'days_121_150', 'days_151_180', 'days_181_210', 'days_211_240', 'days_241_270',
  'days_271_300', 'days_301_330', 'days_331_360', 'days_361_720', 'days_720_plus'
];

/**
 * Normalize a header string to a standard bucket field name.
 */
function normalizeHeader(h) {
  if (!h) return '';
  const s = String(h).trim().toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');

  // Direct matches
  const map = {
    'current': 'current_amount',
    'current_amount': 'current_amount',
    'not_due': 'current_amount',
    'not_yet_due': 'current_amount',
    '1_30': 'days_1_30', '1_30_days': 'days_1_30', 'days_1_30': 'days_1_30',
    '31_60': 'days_31_60', '31_60_days': 'days_31_60', 'days_31_60': 'days_31_60',
    '61_90': 'days_61_90', '61_90_days': 'days_61_90', 'days_61_90': 'days_61_90',
    '91_120': 'days_91_120', '91_120_days': 'days_91_120', 'days_91_120': 'days_91_120',
    '121_150': 'days_121_150', '121_150_days': 'days_121_150', 'days_121_150': 'days_121_150',
    '151_180': 'days_151_180', '151_180_days': 'days_151_180', 'days_151_180': 'days_151_180',
    '181_210': 'days_181_210', '181_210_days': 'days_181_210', 'days_181_210': 'days_181_210',
    '211_240': 'days_211_240', '211_240_days': 'days_211_240', 'days_211_240': 'days_211_240',
    '241_270': 'days_241_270', '241_270_days': 'days_241_270', 'days_241_270': 'days_241_270',
    '271_300': 'days_271_300', '271_300_days': 'days_271_300', 'days_271_300': 'days_271_300',
    '301_330': 'days_301_330', '301_330_days': 'days_301_330', 'days_301_330': 'days_301_330',
    '331_360': 'days_331_360', '331_360_days': 'days_331_360', 'days_331_360': 'days_331_360',
    '361_720': 'days_361_720', '361_720_days': 'days_361_720', 'days_361_720': 'days_361_720',
    '720_plus': 'days_720_plus', '720_days': 'days_720_plus', 'days_720_plus': 'days_720_plus',
    'over_720': 'days_720_plus', 'above_720': 'days_720_plus',
    'entity': 'entity', 'entity_name': 'entity',
    'customer': 'customer', 'customer_name': 'customer',
    'customer_type': 'customer_type', 'type': 'customer_type',
    'currency': 'currency', 'ccy': 'currency',
    'entity_code': 'entity_code', 'code': 'entity_code',
    'region': 'region',
    'fx_rate': 'fx_rate',
    'include': 'include_flag', 'include_flag': 'include_flag', 'included': 'include_flag',
    'classification': 'classification',
  };

  if (map[s]) return map[s];

  // Fuzzy bucket matching: look for numeric range patterns
  const rangeMatch = s.match(/(\d+)\D+(\d+)/);
  if (rangeMatch) {
    const key = `days_${rangeMatch[1]}_${rangeMatch[2]}`;
    if (BUCKET_FIELDS.includes(key)) return key;
  }

  // 720+ pattern
  if (/720/.test(s) && /plus|over|above|\+/.test(s)) return 'days_720_plus';

  return s;
}

function isIncluded(val) {
  if (val === undefined || val === null) return false;
  const s = String(val).trim().toLowerCase();
  return ['yes', 'y', 'true', '1'].includes(s);
}

function toNum(val) {
  if (val === undefined || val === null || val === '') return 0;
  const n = Number(val);
  return isNaN(n) ? 0 : n;
}

/**
 * Parse AR Billed file. Header at row 12 (0-indexed row 11), data starts row 13.
 */
function parseARBilled(filePath) {
  const workbook = XLSX.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];

  // Get all data as array of arrays
  const allRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  if (allRows.length < 13) {
    throw new Error('AR Billed file must have at least 13 rows (header at row 12, data from row 13)');
  }

  // Header is at row index 11 (row 12 in 1-based)
  const headerRow = allRows[11];
  const headers = headerRow.map(h => normalizeHeader(h));

  const results = [];
  for (let i = 12; i < allRows.length; i++) {
    const row = allRows[i];
    if (!row || row.every(cell => cell === '' || cell === null || cell === undefined)) continue;

    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      const key = headers[j];
      if (key) obj[key] = row[j] !== undefined ? row[j] : '';
    }

    // Filter: only include rows where include_flag is truthy
    if (!isIncluded(obj.include_flag)) continue;

    // Normalize bucket values to numbers
    const record = {
      entity: String(obj.entity || ''),
      customer: String(obj.customer || ''),
      customer_type: String(obj.customer_type || 'Private'),
      currency: String(obj.currency || 'USD'),
      entity_code: String(obj.entity_code || ''),
      region: String(obj.region || ''),
      fx_rate: toNum(obj.fx_rate) || 1,
      include_flag: String(obj.include_flag || ''),
    };

    for (const field of BUCKET_FIELDS) {
      record[field] = toNum(obj[field]);
    }

    results.push(record);
  }

  return results;
}

/**
 * Parse AR Unbilled file. Header at row 1, all rows included.
 */
function parseARUnbilled(filePath) {
  const workbook = XLSX.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];

  const allRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  if (allRows.length < 2) {
    throw new Error('AR Unbilled file must have at least 2 rows');
  }

  // Header at row index 0 (row 1)
  const headerRow = allRows[0];
  const headers = headerRow.map(h => normalizeHeader(h));

  const results = [];
  for (let i = 1; i < allRows.length; i++) {
    const row = allRows[i];
    if (!row || row.every(cell => cell === '' || cell === null || cell === undefined)) continue;

    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      const key = headers[j];
      if (key) obj[key] = row[j] !== undefined ? row[j] : '';
    }

    const record = {
      entity: String(obj.entity || ''),
      customer: String(obj.customer || ''),
      customer_type: String(obj.customer_type || 'Private'),
      currency: String(obj.currency || 'USD'),
      entity_code: String(obj.entity_code || ''),
      region: String(obj.region || ''),
      fx_rate: toNum(obj.fx_rate) || 1,
      include_flag: 'Yes',
      classification: String(obj.classification || ''),
    };

    for (const field of BUCKET_FIELDS) {
      record[field] = toNum(obj[field]);
    }

    results.push(record);
  }

  return results;
}

/**
 * Parse Trial Balance cross-tab.
 * First column = GL code, second = GL name, remaining columns = entity codes.
 */
function parseTrialBalance(filePath) {
  const workbook = XLSX.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];

  const allRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  if (allRows.length < 2) {
    throw new Error('Trial Balance file must have at least 2 rows');
  }

  const headerRow = allRows[0];
  // Columns 0 = GL code, 1 = GL name, 2+ = entity codes
  const entityCodes = headerRow.slice(2).map(h => String(h).trim());

  const results = [];
  for (let i = 1; i < allRows.length; i++) {
    const row = allRows[i];
    if (!row || (row[0] === '' && row[1] === '')) continue;

    const glCode = String(row[0] || '').trim();
    const glName = String(row[1] || '').trim();

    for (let j = 2; j < row.length && j - 2 < entityCodes.length; j++) {
      const amount = toNum(row[j]);
      if (amount === 0) continue; // Skip zero amounts to save space
      results.push({
        entity_code: entityCodes[j - 2],
        entity_name: '', // Will be enriched from entity_index
        gl_code: glCode,
        gl_name: glName,
        amount: amount,
      });
    }
  }

  return results;
}

/**
 * Parse FX Rates from CSV or XLSX with currency,rate columns.
 */
function parseFXRates(filePath) {
  const ext = path.extname(filePath).toLowerCase();

  let rows;
  if (ext === '.csv') {
    const content = fs.readFileSync(filePath, 'utf-8');
    const parsed = Papa.parse(content, { header: true, skipEmptyLines: true });
    rows = parsed.data;
  } else {
    const workbook = XLSX.readFile(filePath);
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  }

  return rows.map(r => {
    // Try various key names
    const currency = String(r.currency || r.Currency || r.CCY || r.ccy || '').trim().toUpperCase();
    const rate = toNum(r.rate || r.Rate || r.FX_Rate || r.fx_rate);
    return { currency, rate };
  }).filter(r => r.currency && r.rate > 0);
}

/**
 * Parse Entity Index from CSV or XLSX.
 */
function parseEntityIndex(filePath) {
  const ext = path.extname(filePath).toLowerCase();

  let rows;
  if (ext === '.csv') {
    const content = fs.readFileSync(filePath, 'utf-8');
    const parsed = Papa.parse(content, { header: true, skipEmptyLines: true });
    rows = parsed.data;
  } else {
    const workbook = XLSX.readFile(filePath);
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  }

  return rows.map(r => {
    return {
      entity_code: String(r.entity_code || r['Entity Code'] || r.code || '').trim(),
      entity_name: String(r.entity_name || r['Entity Name'] || r.name || '').trim(),
      region: String(r.region || r.Region || '').trim(),
      currency: String(r.currency || r.Currency || r.CCY || '').trim().toUpperCase(),
      scope: String(r.scope || r.Scope || '').trim(),
      status: String(r.status || r.Status || '').trim(),
    };
  }).filter(r => r.entity_code);
}

module.exports = {
  parseARBilled,
  parseARUnbilled,
  parseTrialBalance,
  parseFXRates,
  parseEntityIndex,
  BUCKET_FIELDS,
};
