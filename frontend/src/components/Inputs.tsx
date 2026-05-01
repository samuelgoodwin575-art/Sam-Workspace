import { useEffect, useState, useCallback, useRef } from 'react';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { getECLRates, updateECLRates, calculateECL, getFXRates, updateFXRates } from '../api';
import type { ECLRate, FXRate } from '../types';
import { Save, RefreshCw, Calculator, Download, Upload } from 'lucide-react';

const BUCKETS = [
  'Current', '1-30', '31-60', '61-90', '91-120', '121-150', '151-180',
  '181-210', '211-240', '241-270', '271-300', '301-330', '331-360', '361-720', '720+',
];

type TabKey = 'billed-private' | 'billed-public' | 'unbilled-private' | 'unbilled-public';

const TABS: { key: TabKey; label: string; type: 'billed' | 'unbilled'; sector: 'private' | 'public' }[] = [
  { key: 'billed-private', label: 'Billed - Private', type: 'billed', sector: 'private' },
  { key: 'billed-public', label: 'Billed - Public', type: 'billed', sector: 'public' },
  { key: 'unbilled-private', label: 'Unbilled - Private', type: 'unbilled', sector: 'private' },
  { key: 'unbilled-public', label: 'Unbilled - Public', type: 'unbilled', sector: 'public' },
];

export default function Inputs() {
  const [rates, setRates] = useState<ECLRate[]>([]);
  const [fxRates, setFxRates] = useState<FXRate[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>('billed-private');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [message, setMessage] = useState('');
  const [reportingDate, setReportingDate] = useState('2026-03-25');
  const [reportingCurrency, setReportingCurrency] = useState('USD');
  const fxFileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, fx] = await Promise.all([getECLRates(), getFXRates()]);
      setRates(r);
      setFxRates(fx);
    } catch {
      setMessage('Failed to load rates.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const currentTab = TABS.find((t) => t.key === activeTab)!;
  const tabRates = rates.filter(
    (r) => r.type === currentTab.type && r.sector === currentTab.sector
  );

  const getRateForBucket = (bucket: string): string => {
    const found = tabRates.find((r) => r.bucket === bucket);
    return found ? String(found.rate) : '0';
  };

  const setRateForBucket = (bucket: string, value: string) => {
    const numVal = parseFloat(value) || 0;
    setRates((prev) => {
      const existing = prev.find(
        (r) => r.type === currentTab.type && r.sector === currentTab.sector && r.bucket === bucket
      );
      if (existing) {
        return prev.map((r) =>
          r === existing ? { ...r, rate: numVal } : r
        );
      }
      return [
        ...prev,
        { type: currentTab.type, sector: currentTab.sector, bucket, rate: numVal },
      ];
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage('');
    try {
      await updateECLRates(rates);
      setMessage('Rates saved successfully.');
    } catch {
      setMessage('Failed to save rates.');
    } finally {
      setSaving(false);
    }
  };

  const handleCalculate = async () => {
    setCalculating(true);
    setMessage('');
    try {
      const res = await calculateECL();
      setMessage(res.message || 'ECL recalculated successfully.');
    } catch {
      setMessage('Failed to calculate ECL.');
    } finally {
      setCalculating(false);
    }
  };

  const handleFxChange = (index: number, field: 'currency' | 'rate', value: string) => {
    setFxRates((prev) =>
      prev.map((fx, i) =>
        i === index
          ? { ...fx, [field]: field === 'rate' ? parseFloat(value) || 0 : value }
          : fx
      )
    );
  };

  const handleSaveFx = async () => {
    setSaving(true);
    setMessage('');
    try {
      await updateFXRates(fxRates);
      setMessage('FX rates saved successfully.');
    } catch {
      setMessage('Failed to save FX rates.');
    } finally {
      setSaving(false);
    }
  };

  const addFxRow = () => {
    setFxRates((prev) => [...prev, { currency: '', rate: 1, asOfDate: reportingDate }]);
  };

  const removeFxRow = (index: number) => {
    setFxRates((prev) => prev.filter((_, i) => i !== index));
  };

  const handleExportFx = () => {
    setMessage('');
    try {
      const data = fxRates.map((fx) => ({
        Currency: fx.currency,
        Rate: fx.rate,
        AsOfDate: fx.asOfDate || reportingDate,
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'FX Rates');
      const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([buf], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      saveAs(blob, `FX_Rates_${new Date().toISOString().slice(0, 10)}.xlsx`);
      setMessage('FX rates exported successfully.');
    } catch {
      setMessage('Failed to export FX rates.');
    }
  };

  const handleImportFxClick = () => {
    fxFileInputRef.current?.click();
  };

  const handleImportFxFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMessage('');
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
      const imported: FXRate[] = rows
        .map((r) => {
          const currency = String(
            r.Currency ?? r.currency ?? r.CURRENCY ?? ''
          ).trim().toUpperCase();
          const rate = parseFloat(String(r.Rate ?? r.rate ?? r.RATE ?? '0'));
          const asOfDate = r.AsOfDate ?? r.asOfDate ?? r.AsOfDATE ?? r['As Of Date'];
          return {
            currency,
            rate: isNaN(rate) ? 0 : rate,
            asOfDate: asOfDate ? String(asOfDate) : reportingDate,
          };
        })
        .filter((fx) => fx.currency.length > 0);
      if (imported.length === 0) {
        setMessage('No valid FX rates found in file. Expected columns: Currency, Rate.');
      } else {
        setFxRates(imported);
        setMessage(`Imported ${imported.length} FX rate(s). Click "Save FX Rates" to persist.`);
      }
    } catch {
      setMessage('Failed to import FX rates. Please check the file format.');
    } finally {
      if (fxFileInputRef.current) fxFileInputRef.current.value = '';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <RefreshCw className="animate-spin text-[#002060]" size={32} />
        <span className="ml-3 text-[#002060] font-medium">Loading rates...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#002060]">ECL Rate Configuration</h1>
          <p className="text-sm text-gray-500 mt-1">Manage ECL rates by type, sector, and aging bucket</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 bg-[#548235] text-white rounded-lg hover:bg-[#436b2a] transition-colors text-sm disabled:opacity-50"
          >
            <Save size={14} />
            {saving ? 'Saving...' : 'Save Rates'}
          </button>
          <button
            onClick={handleCalculate}
            disabled={calculating}
            className="flex items-center gap-2 px-4 py-2 bg-[#002060] text-white rounded-lg hover:bg-[#003090] transition-colors text-sm disabled:opacity-50"
          >
            <Calculator size={14} />
            {calculating ? 'Calculating...' : 'Recalculate ECL'}
          </button>
        </div>
      </div>

      {message && (
        <div
          className={`px-4 py-3 rounded-lg text-sm ${
            message.includes('Failed') ? 'bg-red-50 text-[#C00000]' : 'bg-green-50 text-[#548235]'
          }`}
        >
          {message}
        </div>
      )}

      {/* Reporting settings */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <h2 className="text-sm font-semibold text-[#002060] mb-3">Reporting Settings</h2>
        <div className="flex gap-6">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Reporting Date</label>
            <input
              type="date"
              value={reportingDate}
              onChange={(e) => setReportingDate(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#002060]/20 focus:border-[#002060]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Reporting Currency</label>
            <select
              value={reportingCurrency}
              onChange={(e) => setReportingCurrency(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#002060]/20 focus:border-[#002060]"
            >
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
              <option value="AED">AED</option>
              <option value="SAR">SAR</option>
            </select>
          </div>
        </div>
      </div>

      {/* ECL Rate Tabs */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100">
        <div className="flex border-b border-gray-200">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-6 py-3 text-sm font-medium transition-colors cursor-pointer ${
                activeTab === tab.key
                  ? 'text-[#002060] border-b-2 border-[#002060] bg-[#D6E4F0]/30'
                  : 'text-gray-500 hover:text-[#002060]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#D6E4F0] text-[#002060]">
                {BUCKETS.map((b) => (
                  <th key={b} className="px-2 py-2 text-center font-semibold text-xs whitespace-nowrap">
                    {b}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                {BUCKETS.map((bucket) => (
                  <td key={bucket} className="px-1 py-2">
                    <div className="relative">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        value={getRateForBucket(bucket)}
                        onChange={(e) => setRateForBucket(bucket, e.target.value)}
                        className="w-20 px-2 py-1.5 border border-gray-300 rounded text-center text-sm focus:outline-none focus:ring-2 focus:ring-[#002060]/20 focus:border-[#002060]"
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                        %
                      </span>
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* FX Rates Editor */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-[#002060]">FX Rates</h2>
          <div className="flex gap-3">
            <input
              ref={fxFileInputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleImportFxFile}
              className="hidden"
            />
            <button
              onClick={handleImportFxClick}
              className="flex items-center gap-2 px-3 py-1.5 text-sm border border-[#002060] text-[#002060] rounded-lg hover:bg-[#D6E4F0] transition-colors"
            >
              <Upload size={14} />
              Import
            </button>
            <button
              onClick={handleExportFx}
              disabled={fxRates.length === 0}
              className="flex items-center gap-2 px-3 py-1.5 text-sm border border-[#002060] text-[#002060] rounded-lg hover:bg-[#D6E4F0] transition-colors disabled:opacity-50"
            >
              <Download size={14} />
              Export
            </button>
            <button
              onClick={addFxRow}
              className="px-3 py-1.5 text-sm border border-[#002060] text-[#002060] rounded-lg hover:bg-[#D6E4F0] transition-colors"
            >
              + Add Currency
            </button>
            <button
              onClick={handleSaveFx}
              disabled={saving}
              className="flex items-center gap-2 px-3 py-1.5 bg-[#548235] text-white rounded-lg hover:bg-[#436b2a] transition-colors text-sm disabled:opacity-50"
            >
              <Save size={14} />
              Save FX Rates
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#D6E4F0] text-[#002060]">
                <th className="text-left px-3 py-2 font-semibold">Currency</th>
                <th className="text-right px-3 py-2 font-semibold">Rate (to {reportingCurrency})</th>
                <th className="text-center px-3 py-2 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {fxRates.map((fx, index) => (
                <tr key={index} className="border-b border-gray-100">
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={fx.currency}
                      onChange={(e) => handleFxChange(index, 'currency', e.target.value)}
                      className="px-2 py-1 border border-gray-300 rounded text-sm w-24 focus:outline-none focus:ring-2 focus:ring-[#002060]/20"
                      placeholder="e.g. EUR"
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <input
                      type="number"
                      step="0.0001"
                      value={fx.rate}
                      onChange={(e) => handleFxChange(index, 'rate', e.target.value)}
                      className="px-2 py-1 border border-gray-300 rounded text-sm w-32 text-right focus:outline-none focus:ring-2 focus:ring-[#002060]/20"
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button
                      onClick={() => removeFxRow(index)}
                      className="text-[#C00000] hover:text-red-700 text-xs font-medium"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
              {fxRates.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-3 py-6 text-center text-gray-400">
                    No FX rates configured. Click "Add Currency" to add one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
