import axios from 'axios';
import type {
  ECLRate,
  DashboardData,
  ReconData,
  AgingData,
  AuditEntry,
  UploadStatus,
  FXRate,
} from './types';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : '/api',
  headers: { 'Content-Type': 'application/json' },
});

export async function uploadFile(type: string, file: File): Promise<{ rowCount: number; message: string }> {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await api.post(`/upload/${type}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function getData(type: string): Promise<unknown[]> {
  const { data } = await api.get(`/data/${type}`);
  return data;
}

export async function getECLRates(): Promise<ECLRate[]> {
  const { data } = await api.get('/ecl-rates');
  return data;
}

export async function updateECLRates(rates: ECLRate[]): Promise<{ message: string }> {
  const { data } = await api.put('/ecl-rates', { rates });
  return data;
}

export async function getFXRates(): Promise<FXRate[]> {
  const { data } = await api.get('/fx-rates');
  return data;
}

export async function updateFXRates(rates: FXRate[]): Promise<{ message: string }> {
  const { data } = await api.put('/fx-rates', { rates });
  return data;
}

export async function calculateECL(): Promise<{ message: string }> {
  const { data } = await api.post('/calculate');
  return data;
}

export async function getDashboard(): Promise<DashboardData> {
  const { data } = await api.get('/dashboard');
  return data;
}

export async function getRecon(): Promise<ReconData> {
  const { data } = await api.get('/recon');
  return data;
}

export async function getAging(): Promise<AgingData> {
  const { data } = await api.get('/aging');
  return data;
}

export async function getAudit(): Promise<AuditEntry[]> {
  const { data } = await api.get('/audit');
  return data;
}

export async function exportXlsx(sections?: string[]): Promise<Blob> {
  const { data } = await api.post('/export/xlsx', { sections }, { responseType: 'blob' });
  return data;
}

export async function exportPdf(sections?: string[]): Promise<Blob> {
  const { data } = await api.post('/export/pdf', { sections }, { responseType: 'blob' });
  return data;
}

export async function getUploadStatus(): Promise<UploadStatus> {
  const { data } = await api.get('/upload/status');
  return data;
}

export async function clearAllData(): Promise<{ message: string }> {
  const { data } = await api.delete('/data/all');
  return data;
}
