export interface ARRow {
  id?: number;
  entity: string;
  entityName?: string;
  region: string;
  customerName: string;
  customerNumber: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  dueDate?: string;
  agingBucket: string;
  amount: number;
  currency: string;
  amountUSD: number;
  type: 'billed' | 'unbilled';
  sector: 'private' | 'public';
}

export interface ECLRate {
  id?: number;
  type: 'billed' | 'unbilled';
  sector: 'private' | 'public';
  bucket: string;
  rate: number;
}

export interface FXRate {
  id?: number;
  currency: string;
  rate: number;
  asOfDate?: string;
}

export interface EntityIndex {
  id?: number;
  entityCode: string;
  entityName: string;
  region: string;
  sector: 'private' | 'public';
  reportingCurrency: string;
}

export interface DashboardData {
  totalGrossAR: number;
  totalECLProvision: number;
  coverageRatio: number;
  totalOverUnder: number;
  billedAR: number;
  unbilledAR: number;
  eclReview: ECLReviewRow[];
  sectorBreakdown: SectorBreakdownRow[];
  provisionOverstatement: ProvisionOverstatement;
  eclByRegion: RegionECL[];
}

export interface ECLReviewRow {
  type: 'billed' | 'unbilled';
  region: string;
  grossAR: number;
  tbProvision: number;
  modelECL: number;
  overUnder: number;
  overUnderPct: number;
}

export interface SectorBreakdownRow {
  region: string;
  privateGrossAR: number;
  privateECL: number;
  publicGrossAR: number;
  publicECL: number;
}

export interface ProvisionOverstatement {
  billedGrossAR: number;
  billedTBProvision: number;
  billedModelECL: number;
  billedOverUnder: number;
  unbilledGrossAR: number;
  unbilledTBProvision: number;
  unbilledModelECL: number;
  unbilledOverUnder: number;
}

export interface RegionECL {
  region: string;
  modelECL: number;
  tbProvision: number;
}

export interface ReconData {
  grossARRecon: ReconRow[];
  eclRecon: ReconRow[];
  netReceivableRecon: ReconRow[];
  summary: {
    totalMatched: number;
    totalMismatched: number;
    totalEntities: number;
  };
}

export interface ReconRow {
  entity: string;
  entityName: string;
  slAmount: number;
  tbAmount: number;
  difference: number;
  matched: boolean;
}

export interface AgingData {
  regionBuckets: RegionBucketData[];
  entityHeatmap: EntityHeatmapData[];
  weightedAvgAge: WeightedAvgAge[];
  coverageByRegion: CoverageByRegion[];
  topCustomers: TopCustomer[];
  sectorComparison: SectorComparison[];
  hhiIndex: number;
}

export interface RegionBucketData {
  region: string;
  [bucket: string]: string | number;
}

export interface EntityHeatmapData {
  entity: string;
  buckets: { bucket: string; amount: number; intensity: number }[];
}

export interface WeightedAvgAge {
  region: string;
  waa: number;
}

export interface CoverageByRegion {
  region: string;
  coverageRatio: number;
  grossAR: number;
  ecl: number;
}

export interface TopCustomer {
  customerName: string;
  totalAR: number;
  percentage: number;
}

export interface SectorComparison {
  region: string;
  privateAR: number;
  publicAR: number;
  privateECL: number;
  publicECL: number;
}

export interface UploadStatus {
  arBilled: FileStatus;
  arUnbilled: FileStatus;
  trialBalance: FileStatus;
  fxRates: FileStatus;
  entityIndex: FileStatus;
}

export interface FileStatus {
  uploaded: boolean;
  fileName?: string;
  rowCount?: number;
  uploadedAt?: string;
}

export interface AuditEntry {
  id: number;
  timestamp: string;
  action: string;
  user: string;
  details: string;
  category: string;
}
