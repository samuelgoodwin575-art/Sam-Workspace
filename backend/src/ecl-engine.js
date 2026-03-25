const { BUCKET_FIELDS } = require('./upload');

const BUCKET_NAMES = [
  'current', '1_30', '31_60', '61_90', '91_120', '121_150',
  '151_180', '181_210', '211_240', '241_270', '271_300',
  '301_330', '331_360', '361_720', '720_plus'
];

const WAA_MIDPOINTS = [0, 15, 45, 75, 105, 135, 165, 195, 225, 255, 285, 315, 345, 540, 900];

// GL code groupings for TB aggregation
const GL_GROSS_BILLED = ['1210001', '1220001', '1230001', '1250001', '1250002'];
const GL_BILLED_PROVISION = ['1240001', '1240002', '1240003'];
const GL_GROSS_UNBILLED = ['1410001', '1410002', '1410003'];
const GL_UNBILLED_PROVISION = ['1450005'];

/**
 * Get region for an entity_code from entity_index or AR data.
 */
function getEntityRegionMap(db) {
  const entities = db.prepare('SELECT entity_code, region, currency FROM entity_index').all();
  const map = {};
  for (const e of entities) {
    map[e.entity_code] = { region: e.region, currency: e.currency };
  }
  return map;
}

/**
 * Get FX rates as a map of currency -> rate.
 */
function getFxRateMap(db) {
  const rates = db.prepare('SELECT currency, rate FROM fx_rates').all();
  const map = {};
  for (const r of rates) {
    map[r.currency] = r.rate;
  }
  return map;
}

/**
 * Get ECL rate matrices as { billed_private: [rates], billed_public: [rates], ... }
 */
function getEclRateMatrices(db) {
  const rows = db.prepare('SELECT matrix_type, bucket_index, rate FROM ecl_rate_matrices ORDER BY matrix_type, bucket_index').all();
  const matrices = {};
  for (const r of rows) {
    if (!matrices[r.matrix_type]) matrices[r.matrix_type] = [];
    matrices[r.matrix_type][r.bucket_index] = r.rate;
  }
  return matrices;
}

/**
 * Convert a local currency amount to USD using fx_rate.
 */
function toUSD(amount, fxRate) {
  if (!fxRate || fxRate === 0) return amount;
  return amount / fxRate;
}

/**
 * Calculate ECL for all AR rows.
 */
function calculateECL(db) {
  const fxMap = getFxRateMap(db);
  const matrices = getEclRateMatrices(db);
  const entityMap = getEntityRegionMap(db);

  const billedRows = db.prepare('SELECT * FROM ar_billed').all();
  const unbilledRows = db.prepare('SELECT * FROM ar_unbilled').all();

  const detailedResults = [];
  const entitySummary = {};
  const regionSummary = {};
  const typeSummary = { Private: { gross: 0, ecl: 0 }, Public: { gross: 0, ecl: 0 } };

  function processRow(row, arType) {
    const custType = (row.customer_type || 'Private').trim();
    const isPublic = custType.toLowerCase() === 'public';
    const matrixKey = `${arType}_${isPublic ? 'public' : 'private'}`;
    const rates = matrices[matrixKey] || [];

    // Determine FX rate: use row's fx_rate, or look up from entity currency
    let fxRate = row.fx_rate || 1;
    if (fxRate === 1 && row.currency && row.currency !== 'USD') {
      fxRate = fxMap[row.currency] || 1;
    }

    // Determine region from entity_index or row
    let region = row.region || '';
    if (!region && row.entity_code && entityMap[row.entity_code]) {
      region = entityMap[row.entity_code].region;
    }

    let rowGrossUSD = 0;
    let rowEclUSD = 0;
    const bucketDetails = [];

    for (let i = 0; i < BUCKET_FIELDS.length; i++) {
      const localAmt = row[BUCKET_FIELDS[i]] || 0;
      const usdAmt = toUSD(localAmt, fxRate);
      const eclRate = (rates[i] || 0) / 100;
      const eclAmt = usdAmt * eclRate;

      rowGrossUSD += usdAmt;
      rowEclUSD += eclAmt;

      bucketDetails.push({
        bucket: BUCKET_NAMES[i],
        local_amount: localAmt,
        usd_amount: usdAmt,
        ecl_rate: rates[i] || 0,
        ecl_amount: eclAmt,
      });
    }

    const detail = {
      ar_type: arType,
      entity: row.entity,
      entity_code: row.entity_code,
      customer: row.customer,
      customer_type: custType,
      currency: row.currency,
      region: region,
      fx_rate: fxRate,
      gross_usd: rowGrossUSD,
      ecl_usd: rowEclUSD,
      ecl_pct: rowGrossUSD !== 0 ? (rowEclUSD / rowGrossUSD) * 100 : 0,
      buckets: bucketDetails,
    };

    detailedResults.push(detail);

    // Aggregate by entity
    const eKey = row.entity_code || row.entity || 'Unknown';
    if (!entitySummary[eKey]) {
      entitySummary[eKey] = { entity_code: eKey, entity: row.entity, region, gross_billed: 0, ecl_billed: 0, gross_unbilled: 0, ecl_unbilled: 0 };
    }
    if (arType === 'billed') {
      entitySummary[eKey].gross_billed += rowGrossUSD;
      entitySummary[eKey].ecl_billed += rowEclUSD;
    } else {
      entitySummary[eKey].gross_unbilled += rowGrossUSD;
      entitySummary[eKey].ecl_unbilled += rowEclUSD;
    }

    // Aggregate by region
    const rKey = region || 'Unknown';
    if (!regionSummary[rKey]) {
      regionSummary[rKey] = { region: rKey, gross_billed: 0, ecl_billed: 0, gross_unbilled: 0, ecl_unbilled: 0 };
    }
    if (arType === 'billed') {
      regionSummary[rKey].gross_billed += rowGrossUSD;
      regionSummary[rKey].ecl_billed += rowEclUSD;
    } else {
      regionSummary[rKey].gross_unbilled += rowGrossUSD;
      regionSummary[rKey].ecl_unbilled += rowEclUSD;
    }

    // Aggregate by customer type
    const tKey = isPublic ? 'Public' : 'Private';
    typeSummary[tKey].gross += rowGrossUSD;
    typeSummary[tKey].ecl += rowEclUSD;
  }

  for (const row of billedRows) {
    processRow(row, 'billed');
  }
  for (const row of unbilledRows) {
    processRow(row, 'unbilled');
  }

  return {
    detailed: detailedResults,
    by_entity: Object.values(entitySummary),
    by_region: Object.values(regionSummary),
    by_type: typeSummary,
    total_gross: detailedResults.reduce((s, r) => s + r.gross_usd, 0),
    total_ecl: detailedResults.reduce((s, r) => s + r.ecl_usd, 0),
    row_count: detailedResults.length,
  };
}

/**
 * Get TB amounts aggregated by entity_code for given GL codes.
 */
function getTBSum(db, glCodes, entityCode) {
  if (!entityCode) {
    const placeholders = glCodes.map(() => '?').join(',');
    const row = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM trial_balance WHERE gl_code IN (${placeholders})`).get(...glCodes);
    return row.total;
  }
  const placeholders = glCodes.map(() => '?').join(',');
  const row = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM trial_balance WHERE gl_code IN (${placeholders}) AND entity_code = ?`).get(...glCodes, entityCode);
  return row.total;
}

/**
 * Get TB amounts grouped by entity.
 */
function getTBByEntity(db, glCodes) {
  const placeholders = glCodes.map(() => '?').join(',');
  return db.prepare(`SELECT entity_code, COALESCE(SUM(amount), 0) as total FROM trial_balance WHERE gl_code IN (${placeholders}) GROUP BY entity_code`).all(...glCodes);
}

/**
 * Get Dashboard data with 3 sections.
 */
function getDashboardData(db) {
  const eclResults = calculateECL(db);
  const entityMap = getEntityRegionMap(db);
  const fxMap = getFxRateMap(db);

  // --- Section A: ECL Review by Region ---
  const regions = ['UAE', 'Qatar', 'Saudi', 'SA', 'Morocco'];
  const eclReview = [];

  // Get TB provision by entity, then aggregate by region
  const tbBilledProv = getTBByEntity(db, GL_BILLED_PROVISION);
  const tbUnbilledProv = getTBByEntity(db, GL_UNBILLED_PROVISION);
  const tbGrossBilled = getTBByEntity(db, GL_GROSS_BILLED);
  const tbGrossUnbilled = getTBByEntity(db, GL_GROSS_UNBILLED);

  function aggregateByRegion(tbRows) {
    const result = {};
    for (const row of tbRows) {
      const info = entityMap[row.entity_code];
      const region = info ? info.region : 'Unknown';
      const currency = info ? info.currency : 'USD';
      const fxRate = fxMap[currency] || 1;
      const usdAmt = toUSD(row.total, fxRate);
      result[region] = (result[region] || 0) + usdAmt;
    }
    return result;
  }

  const tbBilledProvByRegion = aggregateByRegion(tbBilledProv);
  const tbUnbilledProvByRegion = aggregateByRegion(tbUnbilledProv);
  const tbGrossBilledByRegion = aggregateByRegion(tbGrossBilled);
  const tbGrossUnbilledByRegion = aggregateByRegion(tbGrossUnbilled);

  for (const region of regions) {
    const regionEcl = eclResults.by_region.find(r => r.region === region);
    const grossAR = (regionEcl ? regionEcl.gross_billed + regionEcl.gross_unbilled : 0);
    const modelEcl = (regionEcl ? regionEcl.ecl_billed + regionEcl.ecl_unbilled : 0);
    const tbProvision = Math.abs(tbBilledProvByRegion[region] || 0) + Math.abs(tbUnbilledProvByRegion[region] || 0);
    const overUnder = tbProvision - modelEcl;
    const overUnderPct = modelEcl !== 0 ? (overUnder / modelEcl) * 100 : 0;

    eclReview.push({
      region,
      gross_ar: grossAR,
      tb_provision: tbProvision,
      model_ecl: modelEcl,
      over_under: overUnder,
      over_under_pct: overUnderPct,
    });
  }

  // --- Section B: Private vs Public breakdown by region ---
  const privatePublic = [];
  for (const region of regions) {
    const regionDetail = eclResults.detailed.filter(d => d.region === region);
    const priv = regionDetail.filter(d => d.customer_type.toLowerCase() !== 'public');
    const pub = regionDetail.filter(d => d.customer_type.toLowerCase() === 'public');

    privatePublic.push({
      region,
      private_gross: priv.reduce((s, r) => s + r.gross_usd, 0),
      private_ecl: priv.reduce((s, r) => s + r.ecl_usd, 0),
      public_gross: pub.reduce((s, r) => s + r.gross_usd, 0),
      public_ecl: pub.reduce((s, r) => s + r.ecl_usd, 0),
    });
  }

  // --- Section C: Provision overstatement billed vs unbilled ---
  const billedDetail = eclResults.detailed.filter(d => d.ar_type === 'billed');
  const unbilledDetail = eclResults.detailed.filter(d => d.ar_type === 'unbilled');

  const provisionOverstatement = {
    billed: {
      gross: billedDetail.reduce((s, r) => s + r.gross_usd, 0),
      model_ecl: billedDetail.reduce((s, r) => s + r.ecl_usd, 0),
      tb_provision: Object.values(tbBilledProvByRegion).reduce((s, v) => s + Math.abs(v), 0),
    },
    unbilled: {
      gross: unbilledDetail.reduce((s, r) => s + r.gross_usd, 0),
      model_ecl: unbilledDetail.reduce((s, r) => s + r.ecl_usd, 0),
      tb_provision: Object.values(tbUnbilledProvByRegion).reduce((s, v) => s + Math.abs(v), 0),
    },
  };
  provisionOverstatement.billed.over_under = provisionOverstatement.billed.tb_provision - provisionOverstatement.billed.model_ecl;
  provisionOverstatement.unbilled.over_under = provisionOverstatement.unbilled.tb_provision - provisionOverstatement.unbilled.model_ecl;

  return {
    ecl_review: eclReview,
    private_public: privatePublic,
    provision_overstatement: provisionOverstatement,
    totals: {
      total_gross: eclResults.total_gross,
      total_ecl: eclResults.total_ecl,
      total_tb_provision: provisionOverstatement.billed.tb_provision + provisionOverstatement.unbilled.tb_provision,
    },
  };
}

/**
 * Get Reconciliation Data.
 */
function getReconData(db) {
  const entityMap = getEntityRegionMap(db);
  const fxMap = getFxRateMap(db);
  const eclResults = calculateECL(db);

  // (1) Gross AR from SL vs TB with match status
  const grossARRecon = [];
  const entities = [...new Set([
    ...eclResults.by_entity.map(e => e.entity_code),
    ...db.prepare('SELECT DISTINCT entity_code FROM trial_balance').all().map(r => r.entity_code),
  ])];

  for (const entityCode of entities) {
    const info = entityMap[entityCode] || {};
    const currency = info.currency || 'USD';
    const fxRate = fxMap[currency] || 1;

    // SL gross AR (from ECL calculation)
    const entityEcl = eclResults.by_entity.find(e => e.entity_code === entityCode);
    const slGross = entityEcl ? entityEcl.gross_billed + entityEcl.gross_unbilled : 0;

    // TB gross AR
    const tbGrossBilled = getTBSum(db, GL_GROSS_BILLED, entityCode);
    const tbGrossUnbilled = getTBSum(db, GL_GROSS_UNBILLED, entityCode);
    const tbGross = toUSD(tbGrossBilled + tbGrossUnbilled, fxRate);

    const diff = slGross - tbGross;
    const matched = Math.abs(diff) <= 1; // threshold $1

    grossARRecon.push({
      entity_code: entityCode,
      region: info.region || '',
      sl_gross_ar: slGross,
      tb_gross_ar: tbGross,
      difference: diff,
      status: matched ? 'Matched' : 'Unmatched',
    });
  }

  // (2) ECL calc vs TB provision
  const eclProvRecon = [];
  for (const entityCode of entities) {
    const info = entityMap[entityCode] || {};
    const currency = info.currency || 'USD';
    const fxRate = fxMap[currency] || 1;

    const entityEcl = eclResults.by_entity.find(e => e.entity_code === entityCode);
    const modelEcl = entityEcl ? entityEcl.ecl_billed + entityEcl.ecl_unbilled : 0;

    const tbBilledProv = toUSD(Math.abs(getTBSum(db, GL_BILLED_PROVISION, entityCode)), fxRate);
    const tbUnbilledProv = toUSD(Math.abs(getTBSum(db, GL_UNBILLED_PROVISION, entityCode)), fxRate);
    const tbProv = tbBilledProv + tbUnbilledProv;

    const diff = tbProv - modelEcl;

    eclProvRecon.push({
      entity_code: entityCode,
      region: info.region || '',
      model_ecl: modelEcl,
      tb_provision: tbProv,
      difference: diff,
      over_under: diff > 0 ? 'Over' : diff < 0 ? 'Under' : 'Match',
    });
  }

  // (3) Net receivable
  const netReceivable = [];
  for (const entityCode of entities) {
    const info = entityMap[entityCode] || {};
    const currency = info.currency || 'USD';
    const fxRate = fxMap[currency] || 1;

    const entityEcl = eclResults.by_entity.find(e => e.entity_code === entityCode);
    const grossAR = entityEcl ? entityEcl.gross_billed + entityEcl.gross_unbilled : 0;
    const modelEcl = entityEcl ? entityEcl.ecl_billed + entityEcl.ecl_unbilled : 0;

    netReceivable.push({
      entity_code: entityCode,
      region: info.region || '',
      gross_ar: grossAR,
      ecl_provision: modelEcl,
      net_receivable: grossAR - modelEcl,
    });
  }

  return {
    gross_ar_recon: grossARRecon,
    ecl_provision_recon: eclProvRecon,
    net_receivable: netReceivable,
  };
}

/**
 * Get Aging Analytics Data.
 */
function getAgingData(db) {
  const eclResults = calculateECL(db);
  const matrices = getEclRateMatrices(db);

  // Stacked bar data: aging by region
  const regionBuckets = {};
  for (const detail of eclResults.detailed) {
    const region = detail.region || 'Unknown';
    if (!regionBuckets[region]) {
      regionBuckets[region] = BUCKET_NAMES.map(() => 0);
    }
    for (let i = 0; i < BUCKET_NAMES.length; i++) {
      regionBuckets[region][i] += detail.buckets[i].usd_amount;
    }
  }

  const stackedBarData = Object.entries(regionBuckets).map(([region, buckets]) => ({
    region,
    buckets: BUCKET_NAMES.map((name, i) => ({ bucket: name, amount: buckets[i] })),
  }));

  // Heatmap data: ECL rates by customer_type and bucket
  const heatmapData = {
    billed_private: (matrices.billed_private || []).map((rate, i) => ({ bucket: BUCKET_NAMES[i], rate })),
    billed_public: (matrices.billed_public || []).map((rate, i) => ({ bucket: BUCKET_NAMES[i], rate })),
    unbilled_private: (matrices.unbilled_private || []).map((rate, i) => ({ bucket: BUCKET_NAMES[i], rate })),
    unbilled_public: (matrices.unbilled_public || []).map((rate, i) => ({ bucket: BUCKET_NAMES[i], rate })),
  };

  // WAA (Weighted Average Age) by entity
  const entityWAA = {};
  for (const detail of eclResults.detailed) {
    const key = detail.entity_code || detail.entity || 'Unknown';
    if (!entityWAA[key]) {
      entityWAA[key] = { entity_code: key, weighted_sum: 0, total: 0 };
    }
    for (let i = 0; i < BUCKET_FIELDS.length; i++) {
      const usdAmt = detail.buckets[i].usd_amount;
      entityWAA[key].weighted_sum += usdAmt * WAA_MIDPOINTS[i];
      entityWAA[key].total += usdAmt;
    }
  }

  const waaData = Object.values(entityWAA).map(e => ({
    entity_code: e.entity_code,
    waa: e.total !== 0 ? e.weighted_sum / e.total : 0,
    total_ar: e.total,
  }));

  // Coverage: ECL rate / gross for each entity
  const coverageData = eclResults.by_entity.map(e => {
    const totalGross = e.gross_billed + e.gross_unbilled;
    const totalEcl = e.ecl_billed + e.ecl_unbilled;
    return {
      entity_code: e.entity_code,
      gross_ar: totalGross,
      ecl: totalEcl,
      coverage_pct: totalGross !== 0 ? (totalEcl / totalGross) * 100 : 0,
    };
  });

  // Top 20 customers by gross AR
  const customerTotals = {};
  for (const detail of eclResults.detailed) {
    const key = detail.customer || 'Unknown';
    if (!customerTotals[key]) {
      customerTotals[key] = { customer: key, customer_type: detail.customer_type, gross: 0, ecl: 0 };
    }
    customerTotals[key].gross += detail.gross_usd;
    customerTotals[key].ecl += detail.ecl_usd;
  }
  const top20 = Object.values(customerTotals)
    .sort((a, b) => b.gross - a.gross)
    .slice(0, 20)
    .map(c => ({
      ...c,
      ecl_pct: c.gross !== 0 ? (c.ecl / c.gross) * 100 : 0,
    }));

  // Private vs Public split
  const privatePublicSplit = {
    private: { count: 0, gross: 0, ecl: 0 },
    public: { count: 0, gross: 0, ecl: 0 },
  };
  for (const detail of eclResults.detailed) {
    const key = detail.customer_type.toLowerCase() === 'public' ? 'public' : 'private';
    privatePublicSplit[key].count += 1;
    privatePublicSplit[key].gross += detail.gross_usd;
    privatePublicSplit[key].ecl += detail.ecl_usd;
  }

  // HHI (Herfindahl-Hirschman Index) - concentration measure
  const totalGross = eclResults.total_gross;
  let hhi = 0;
  if (totalGross > 0) {
    for (const c of Object.values(customerTotals)) {
      const share = (c.gross / totalGross) * 100;
      hhi += share * share;
    }
  }

  return {
    stacked_bar: stackedBarData,
    heatmap: heatmapData,
    waa: waaData,
    coverage: coverageData,
    top_20_customers: top20,
    private_public_split: privatePublicSplit,
    hhi: Math.round(hhi),
    bucket_names: BUCKET_NAMES,
    waa_midpoints: WAA_MIDPOINTS,
  };
}

module.exports = {
  calculateECL,
  getDashboardData,
  getReconData,
  getAgingData,
  getEclRateMatrices,
  BUCKET_NAMES,
  WAA_MIDPOINTS,
};
