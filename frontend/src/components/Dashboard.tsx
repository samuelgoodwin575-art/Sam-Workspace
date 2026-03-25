import { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { getDashboard } from '../api';
import type { DashboardData } from '../types';
import { RefreshCw } from 'lucide-react';

const fmt = (n: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtPct = (n: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';

const overUnderColor = (v: number) => (v >= 0 ? '#548235' : '#C00000');

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const d = await getDashboard();
      setData(d);
    } catch {
      setError('Failed to load dashboard data. Please upload data files first.');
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
        <span className="ml-3 text-[#002060] font-medium">Loading dashboard...</span>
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

  const kpis = [
    { label: 'Total Gross AR', value: `$${fmt(data.totalGrossAR)}`, color: '#002060' },
    { label: 'Total ECL Provision', value: `$${fmt(data.totalECLProvision)}`, color: '#002060' },
    { label: 'Coverage Ratio', value: fmtPct(data.coverageRatio), color: '#002060' },
    {
      label: 'Total Over/(Under)',
      value: `$${fmt(data.totalOverUnder)}`,
      color: overUnderColor(data.totalOverUnder),
    },
    { label: 'Billed AR', value: `$${fmt(data.billedAR)}`, color: '#002060' },
    { label: 'Unbilled AR', value: `$${fmt(data.unbilledAR)}`, color: '#002060' },
  ];

  const billedRows = data.eclReview.filter((r) => r.type === 'billed');
  const unbilledRows = data.eclReview.filter((r) => r.type === 'unbilled');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#002060]">CFO Dashboard</h1>
          <p className="text-sm text-gray-500 mt-1">ECL Provision Overview</p>
        </div>
        <button
          onClick={load}
          className="flex items-center gap-2 px-4 py-2 bg-[#002060] text-white rounded-lg hover:bg-[#003090] transition-colors text-sm"
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white rounded-lg shadow-sm border border-gray-100 p-4"
          >
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              {kpi.label}
            </p>
            <p className="text-lg font-bold mt-2" style={{ color: kpi.color }}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Section A: ECL Review */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <h2 className="text-lg font-bold text-[#002060] mb-4">
          Section A: ECL Review - Billed & Unbilled by Region
        </h2>

        {/* Billed */}
        <h3 className="text-sm font-semibold text-gray-700 mb-2">Billed AR</h3>
        <div className="overflow-x-auto mb-6">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#D6E4F0] text-[#002060]">
                <th className="text-left px-3 py-2 font-semibold">Region</th>
                <th className="text-right px-3 py-2 font-semibold">Gross AR</th>
                <th className="text-right px-3 py-2 font-semibold">TB Provision</th>
                <th className="text-right px-3 py-2 font-semibold">Model ECL</th>
                <th className="text-right px-3 py-2 font-semibold">Over/(Under)</th>
                <th className="text-right px-3 py-2 font-semibold">%</th>
              </tr>
            </thead>
            <tbody>
              {billedRows.map((row) => (
                <tr key={row.region} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-3 py-2 font-medium">{row.region}</td>
                  <td className="px-3 py-2 text-right">{fmt(row.grossAR)}</td>
                  <td className="px-3 py-2 text-right">{fmt(row.tbProvision)}</td>
                  <td className="px-3 py-2 text-right">{fmt(row.modelECL)}</td>
                  <td
                    className="px-3 py-2 text-right font-semibold"
                    style={{ color: overUnderColor(row.overUnder) }}
                  >
                    {fmt(row.overUnder)}
                  </td>
                  <td
                    className="px-3 py-2 text-right font-semibold"
                    style={{ color: overUnderColor(row.overUnder) }}
                  >
                    {fmtPct(row.overUnderPct)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Unbilled */}
        <h3 className="text-sm font-semibold text-gray-700 mb-2">Unbilled AR</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#D6E4F0] text-[#002060]">
                <th className="text-left px-3 py-2 font-semibold">Region</th>
                <th className="text-right px-3 py-2 font-semibold">Gross AR</th>
                <th className="text-right px-3 py-2 font-semibold">TB Provision</th>
                <th className="text-right px-3 py-2 font-semibold">Model ECL</th>
                <th className="text-right px-3 py-2 font-semibold">Over/(Under)</th>
                <th className="text-right px-3 py-2 font-semibold">%</th>
              </tr>
            </thead>
            <tbody>
              {unbilledRows.map((row) => (
                <tr key={row.region} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-3 py-2 font-medium">{row.region}</td>
                  <td className="px-3 py-2 text-right">{fmt(row.grossAR)}</td>
                  <td className="px-3 py-2 text-right">{fmt(row.tbProvision)}</td>
                  <td className="px-3 py-2 text-right">{fmt(row.modelECL)}</td>
                  <td
                    className="px-3 py-2 text-right font-semibold"
                    style={{ color: overUnderColor(row.overUnder) }}
                  >
                    {fmt(row.overUnder)}
                  </td>
                  <td
                    className="px-3 py-2 text-right font-semibold"
                    style={{ color: overUnderColor(row.overUnder) }}
                  >
                    {fmtPct(row.overUnderPct)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section B: Private vs Public Breakdown */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <h2 className="text-lg font-bold text-[#002060] mb-4">
          Section B: Private vs Public Breakdown by Region
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#D6E4F0] text-[#002060]">
                <th className="text-left px-3 py-2 font-semibold">Region</th>
                <th className="text-right px-3 py-2 font-semibold">Private Gross AR</th>
                <th className="text-right px-3 py-2 font-semibold">Private ECL</th>
                <th className="text-right px-3 py-2 font-semibold">Public Gross AR</th>
                <th className="text-right px-3 py-2 font-semibold">Public ECL</th>
              </tr>
            </thead>
            <tbody>
              {data.sectorBreakdown.map((row) => (
                <tr key={row.region} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-3 py-2 font-medium">{row.region}</td>
                  <td className="px-3 py-2 text-right">{fmt(row.privateGrossAR)}</td>
                  <td className="px-3 py-2 text-right">{fmt(row.privateECL)}</td>
                  <td className="px-3 py-2 text-right">{fmt(row.publicGrossAR)}</td>
                  <td className="px-3 py-2 text-right">{fmt(row.publicECL)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section C: Provision Overstatement */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <h2 className="text-lg font-bold text-[#002060] mb-4">
          Section C: Provision Overstatement Summary
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#D6E4F0] text-[#002060]">
                <th className="text-left px-3 py-2 font-semibold">Type</th>
                <th className="text-right px-3 py-2 font-semibold">Gross AR</th>
                <th className="text-right px-3 py-2 font-semibold">TB Provision</th>
                <th className="text-right px-3 py-2 font-semibold">Model ECL</th>
                <th className="text-right px-3 py-2 font-semibold">Over/(Under)</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-gray-100 hover:bg-gray-50">
                <td className="px-3 py-2 font-medium">Billed</td>
                <td className="px-3 py-2 text-right">{fmt(data.provisionOverstatement.billedGrossAR)}</td>
                <td className="px-3 py-2 text-right">{fmt(data.provisionOverstatement.billedTBProvision)}</td>
                <td className="px-3 py-2 text-right">{fmt(data.provisionOverstatement.billedModelECL)}</td>
                <td
                  className="px-3 py-2 text-right font-semibold"
                  style={{ color: overUnderColor(data.provisionOverstatement.billedOverUnder) }}
                >
                  {fmt(data.provisionOverstatement.billedOverUnder)}
                </td>
              </tr>
              <tr className="border-b border-gray-100 hover:bg-gray-50">
                <td className="px-3 py-2 font-medium">Unbilled</td>
                <td className="px-3 py-2 text-right">{fmt(data.provisionOverstatement.unbilledGrossAR)}</td>
                <td className="px-3 py-2 text-right">{fmt(data.provisionOverstatement.unbilledTBProvision)}</td>
                <td className="px-3 py-2 text-right">{fmt(data.provisionOverstatement.unbilledModelECL)}</td>
                <td
                  className="px-3 py-2 text-right font-semibold"
                  style={{ color: overUnderColor(data.provisionOverstatement.unbilledOverUnder) }}
                >
                  {fmt(data.provisionOverstatement.unbilledOverUnder)}
                </td>
              </tr>
              <tr className="bg-gray-50 font-bold">
                <td className="px-3 py-2">Total</td>
                <td className="px-3 py-2 text-right">
                  {fmt(data.provisionOverstatement.billedGrossAR + data.provisionOverstatement.unbilledGrossAR)}
                </td>
                <td className="px-3 py-2 text-right">
                  {fmt(data.provisionOverstatement.billedTBProvision + data.provisionOverstatement.unbilledTBProvision)}
                </td>
                <td className="px-3 py-2 text-right">
                  {fmt(data.provisionOverstatement.billedModelECL + data.provisionOverstatement.unbilledModelECL)}
                </td>
                <td
                  className="px-3 py-2 text-right"
                  style={{
                    color: overUnderColor(
                      data.provisionOverstatement.billedOverUnder + data.provisionOverstatement.unbilledOverUnder
                    ),
                  }}
                >
                  {fmt(data.provisionOverstatement.billedOverUnder + data.provisionOverstatement.unbilledOverUnder)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* ECL by Region Bar Chart */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <h2 className="text-lg font-bold text-[#002060] mb-4">ECL by Region</h2>
        <ResponsiveContainer width="100%" height={350}>
          <BarChart data={data.eclByRegion} margin={{ top: 10, right: 30, left: 20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
            <XAxis dataKey="region" tick={{ fontSize: 12 }} />
            <YAxis
              tick={{ fontSize: 12 }}
              tickFormatter={(v: number) => `$${(v / 1000).toFixed(0)}K`}
            />
            <Tooltip
              formatter={(value, name) => [`$${fmt(Number(value))}`, String(name)]}
              contentStyle={{ borderRadius: 8, border: '1px solid #E5E7EB' }}
            />
            <Legend />
            <Bar dataKey="modelECL" name="Model ECL" fill="#002060" radius={[4, 4, 0, 0]} />
            <Bar dataKey="tbProvision" name="TB Provision" fill="#548235" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
