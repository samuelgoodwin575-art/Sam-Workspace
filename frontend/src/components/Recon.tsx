import { useEffect, useState } from 'react';
import { getRecon } from '../api';
import type { ReconData, ReconRow } from '../types';
import { RefreshCw, CheckCircle, AlertTriangle } from 'lucide-react';

const fmt = (n: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function MatchBadge({ matched }: { matched: boolean }) {
  if (matched) {
    return (
      <span className="inline-flex items-center gap-1 text-[#548235]">
        <CheckCircle size={14} />
        <span className="text-xs font-medium">Match</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-amber-600">
      <AlertTriangle size={14} />
      <span className="text-xs font-medium">Variance</span>
    </span>
  );
}

function ReconTable({
  title,
  rows,
  slLabel,
  tbLabel,
}: {
  title: string;
  rows: ReconRow[];
  slLabel: string;
  tbLabel: string;
}) {
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
      <h2 className="text-lg font-bold text-[#002060] mb-4">{title}</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-[#D6E4F0] text-[#002060]">
              <th className="text-left px-3 py-2 font-semibold">Entity</th>
              <th className="text-left px-3 py-2 font-semibold">Entity Name</th>
              <th className="text-right px-3 py-2 font-semibold">{slLabel}</th>
              <th className="text-right px-3 py-2 font-semibold">{tbLabel}</th>
              <th className="text-right px-3 py-2 font-semibold">Difference</th>
              <th className="text-center px-3 py-2 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.entity} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="px-3 py-2 font-mono text-xs">{row.entity}</td>
                <td className="px-3 py-2">{row.entityName}</td>
                <td className="px-3 py-2 text-right">{fmt(row.slAmount)}</td>
                <td className="px-3 py-2 text-right">{fmt(row.tbAmount)}</td>
                <td
                  className="px-3 py-2 text-right font-medium"
                  style={{ color: Math.abs(row.difference) > 1 ? '#C00000' : '#548235' }}
                >
                  {fmt(row.difference)}
                </td>
                <td className="px-3 py-2 text-center">
                  <MatchBadge matched={row.matched} />
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-gray-400">
                  No reconciliation data available.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function Recon() {
  const [data, setData] = useState<ReconData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const d = await getRecon();
      setData(d);
    } catch {
      setError('Failed to load reconciliation data. Please ensure data files are uploaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <RefreshCw className="animate-spin text-[#002060]" size={32} />
        <span className="ml-3 text-[#002060] font-medium">Loading reconciliation...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white rounded-lg p-8 text-center">
        <p className="text-[#C00000] mb-4">{error || 'No data available'}</p>
        <button
          onClick={load}
          className="px-4 py-2 bg-[#002060] text-white rounded hover:bg-[#003090] transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#002060]">Reconciliation</h1>
          <p className="text-sm text-gray-500 mt-1">SL to TB reconciliation by entity</p>
        </div>
        <button
          onClick={load}
          className="flex items-center gap-2 px-4 py-2 bg-[#002060] text-white rounded-lg hover:bg-[#003090] transition-colors text-sm"
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {/* Summary Statistics */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4">
          <p className="text-xs font-medium text-gray-500 uppercase">Total Entities</p>
          <p className="text-2xl font-bold text-[#002060] mt-1">{data.summary.totalEntities}</p>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4">
          <p className="text-xs font-medium text-gray-500 uppercase">Matched</p>
          <p className="text-2xl font-bold text-[#548235] mt-1">{data.summary.totalMatched}</p>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4">
          <p className="text-xs font-medium text-gray-500 uppercase">Mismatched</p>
          <p className="text-2xl font-bold text-[#C00000] mt-1">{data.summary.totalMismatched}</p>
        </div>
      </div>

      {/* Section 1: Gross AR Reconciliation */}
      <ReconTable
        title="Section 1: Gross AR - Sub-Ledger vs Trial Balance"
        rows={data.grossARRecon}
        slLabel="SL Amount"
        tbLabel="TB Amount"
      />

      {/* Section 2: ECL Calc vs TB Provision */}
      <ReconTable
        title="Section 2: ECL Calculation vs TB Provision"
        rows={data.eclRecon}
        slLabel="ECL Calc"
        tbLabel="TB Provision"
      />

      {/* Section 3: Net Receivable Reconciliation */}
      <ReconTable
        title="Section 3: Net Receivable Reconciliation"
        rows={data.netReceivableRecon}
        slLabel="SL Net Receivable"
        tbLabel="TB Net Receivable"
      />
    </div>
  );
}
