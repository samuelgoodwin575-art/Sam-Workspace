import { useState } from 'react';
import { saveAs } from 'file-saver';
import { exportXlsx, exportPdf } from '../api';
import { Download, FileSpreadsheet, FileText, RefreshCw } from 'lucide-react';

const SECTIONS = [
  { key: 'dashboard', label: 'Dashboard Summary', description: 'KPI cards and ECL review tables' },
  { key: 'ecl-review', label: 'ECL Review', description: 'Billed & Unbilled ECL analysis by region' },
  { key: 'sector-breakdown', label: 'Sector Breakdown', description: 'Private vs Public breakdown' },
  { key: 'provision-overstatement', label: 'Provision Overstatement', description: 'Billed vs Unbilled provision summary' },
  { key: 'reconciliation', label: 'Reconciliation', description: 'SL vs TB reconciliation by entity' },
  { key: 'aging-analysis', label: 'Aging Analysis', description: 'AR aging buckets by region and entity' },
  { key: 'top-customers', label: 'Top Customers', description: 'Top 20 customers by AR exposure' },
  { key: 'ecl-rates', label: 'ECL Rates', description: 'Current ECL rate configuration' },
  { key: 'audit-trail', label: 'Audit Trail', description: 'Complete audit log' },
];

export default function Export() {
  const [selected, setSelected] = useState<Set<string>>(new Set(SECTIONS.map((s) => s.key)));
  const [exporting, setExporting] = useState<'xlsx' | 'pdf' | null>(null);
  const [message, setMessage] = useState('');

  const toggleSection = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const selectAll = () => setSelected(new Set(SECTIONS.map((s) => s.key)));
  const deselectAll = () => setSelected(new Set());

  const handleExportXlsx = async () => {
    setExporting('xlsx');
    setMessage('');
    try {
      const blob = await exportXlsx(Array.from(selected));
      saveAs(blob, `ECL_Provision_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
      setMessage('XLSX exported successfully.');
    } catch {
      setMessage('Failed to export XLSX. Please try again.');
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    setExporting('pdf');
    setMessage('');
    try {
      const blob = await exportPdf(Array.from(selected));
      saveAs(blob, `ECL_Provision_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
      setMessage('PDF exported successfully.');
    } catch {
      setMessage('Failed to export PDF. Please try again.');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#002060]">Export Report</h1>
        <p className="text-sm text-gray-500 mt-1">
          Select sections to include and export as XLSX or PDF
        </p>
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

      {/* Export Buttons */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          onClick={handleExportXlsx}
          disabled={exporting !== null || selected.size === 0}
          className="flex items-center justify-center gap-3 p-6 bg-white rounded-lg shadow-sm border-2 border-[#548235] hover:bg-green-50 transition-colors disabled:opacity-50 disabled:hover:bg-white"
        >
          {exporting === 'xlsx' ? (
            <RefreshCw size={24} className="animate-spin text-[#548235]" />
          ) : (
            <FileSpreadsheet size={24} className="text-[#548235]" />
          )}
          <div className="text-left">
            <p className="font-bold text-[#548235]">Export as XLSX</p>
            <p className="text-xs text-gray-500">Microsoft Excel format</p>
          </div>
          <Download size={18} className="ml-auto text-[#548235]" />
        </button>

        <button
          onClick={handleExportPdf}
          disabled={exporting !== null || selected.size === 0}
          className="flex items-center justify-center gap-3 p-6 bg-white rounded-lg shadow-sm border-2 border-[#C00000] hover:bg-red-50 transition-colors disabled:opacity-50 disabled:hover:bg-white"
        >
          {exporting === 'pdf' ? (
            <RefreshCw size={24} className="animate-spin text-[#C00000]" />
          ) : (
            <FileText size={24} className="text-[#C00000]" />
          )}
          <div className="text-left">
            <p className="font-bold text-[#C00000]">Export as PDF</p>
            <p className="text-xs text-gray-500">Portable Document Format</p>
          </div>
          <Download size={18} className="ml-auto text-[#C00000]" />
        </button>
      </div>

      {/* Section Selection */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-[#002060]">
            Sections to Include ({selected.size}/{SECTIONS.length})
          </h2>
          <div className="flex gap-2">
            <button
              onClick={selectAll}
              className="px-3 py-1.5 text-xs font-medium border border-[#002060] text-[#002060] rounded-lg hover:bg-[#D6E4F0] transition-colors"
            >
              Select All
            </button>
            <button
              onClick={deselectAll}
              className="px-3 py-1.5 text-xs font-medium border border-gray-300 text-gray-500 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Deselect All
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {SECTIONS.map((section) => {
            const isSelected = selected.has(section.key);
            return (
              <label
                key={section.key}
                className={`flex items-start gap-3 p-4 rounded-lg border-2 cursor-pointer transition-colors ${
                  isSelected
                    ? 'border-[#002060] bg-[#D6E4F0]/20'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => toggleSection(section.key)}
                  className="mt-0.5 accent-[#002060]"
                />
                <div>
                  <p className={`text-sm font-medium ${isSelected ? 'text-[#002060]' : 'text-gray-700'}`}>
                    {section.label}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">{section.description}</p>
                </div>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}
