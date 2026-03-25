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
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { getAging } from '../api';
import type { AgingData } from '../types';
import { RefreshCw } from 'lucide-react';

const COLORS = ['#002060', '#548235', '#C00000', '#D6E4F0', '#FF8042', '#8884D8', '#82CA9D'];
const BUCKET_COLORS: Record<string, string> = {
  Current: '#002060',
  '1-30': '#1a3a7a',
  '31-60': '#2d5499',
  '61-90': '#406eb8',
  '91-120': '#5488d7',
  '121-150': '#6da1e0',
  '151-180': '#87bbe9',
  '181-210': '#a0d4f2',
  '211-240': '#C00000',
  '241-270': '#d42a2a',
  '271-300': '#e85454',
  '301-330': '#f07e7e',
  '331-360': '#f5a8a8',
  '361-720': '#8B4513',
  '720+': '#FF0000',
};

const fmt = (n: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtK = (v: number) => `$${(v / 1000).toFixed(0)}K`;

const PIE_COLORS = ['#002060', '#548235', '#C00000', '#FF8042', '#8884D8'];

export default function Analytics() {
  const [data, setData] = useState<AgingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const d = await getAging();
      setData(d);
    } catch {
      setError('Failed to load analytics data.');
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
        <span className="ml-3 text-[#002060] font-medium">Loading analytics...</span>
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

  // Get all bucket keys from data
  const allBuckets = data.regionBuckets.length > 0
    ? Object.keys(data.regionBuckets[0]).filter((k) => k !== 'region')
    : [];

  // HHI interpretation
  const hhiLevel =
    data.hhiIndex < 1500 ? 'Low Concentration' : data.hhiIndex < 2500 ? 'Moderate Concentration' : 'High Concentration';
  const hhiColor =
    data.hhiIndex < 1500 ? '#548235' : data.hhiIndex < 2500 ? '#FF8042' : '#C00000';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#002060]">Aging Analytics</h1>
          <p className="text-sm text-gray-500 mt-1">Detailed aging analysis and concentration metrics</p>
        </div>
        <button
          onClick={load}
          className="flex items-center gap-2 px-4 py-2 bg-[#002060] text-white rounded-lg hover:bg-[#003090] transition-colors text-sm"
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {/* Chart 1: Stacked Bar - AR by Region x Aging Bucket */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <h2 className="text-lg font-bold text-[#002060] mb-4">AR by Region and Aging Bucket</h2>
        <ResponsiveContainer width="100%" height={400}>
          <BarChart data={data.regionBuckets} margin={{ top: 10, right: 30, left: 20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
            <XAxis dataKey="region" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={fmtK} />
            <Tooltip
              formatter={(value, name) => [`$${fmt(Number(value))}`, String(name)]}
              contentStyle={{ borderRadius: 8, border: '1px solid #E5E7EB', fontSize: 12 }}
            />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {allBuckets.map((bucket) => (
              <Bar
                key={bucket}
                dataKey={bucket}
                stackId="a"
                fill={BUCKET_COLORS[bucket] || COLORS[allBuckets.indexOf(bucket) % COLORS.length]}
                name={bucket}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Chart 2: Heatmap - Entity x Bucket Intensity */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <h2 className="text-lg font-bold text-[#002060] mb-4">Entity Aging Heatmap</h2>
        {data.entityHeatmap.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="text-xs w-full">
              <thead>
                <tr>
                  <th className="text-left px-2 py-1.5 font-semibold text-[#002060] bg-[#D6E4F0] sticky left-0">
                    Entity
                  </th>
                  {data.entityHeatmap[0]?.buckets.map((b) => (
                    <th
                      key={b.bucket}
                      className="text-center px-2 py-1.5 font-semibold text-[#002060] bg-[#D6E4F0] whitespace-nowrap"
                    >
                      {b.bucket}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.entityHeatmap.map((row) => (
                  <tr key={row.entity}>
                    <td className="px-2 py-1 font-mono font-medium text-gray-700 sticky left-0 bg-white border-b border-gray-50">
                      {row.entity}
                    </td>
                    {row.buckets.map((b) => {
                      const r = Math.round(0 + (192 * b.intensity));
                      const g = Math.round(32 + (32 * (1 - b.intensity)));
                      const bl = Math.round(96 + (96 * (1 - b.intensity)));
                      const bg = b.intensity === 0
                        ? '#F9FAFB'
                        : `rgb(${r}, ${g}, ${bl})`;
                      const textColor = b.intensity > 0.5 ? 'white' : '#333';
                      return (
                        <td
                          key={b.bucket}
                          className="px-2 py-1 text-center border-b border-gray-50"
                          style={{ backgroundColor: bg, color: textColor }}
                          title={`$${fmt(b.amount)}`}
                        >
                          {b.amount > 0 ? fmtK(b.amount) : '-'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-gray-400 text-center py-8">No heatmap data available.</p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 3: WAA Bar */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
          <h2 className="text-lg font-bold text-[#002060] mb-4">Weighted Average Age (Days)</h2>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={data.weightedAvgAge} layout="vertical" margin={{ top: 5, right: 30, left: 60, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis type="number" tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="region" tick={{ fontSize: 11 }} width={80} />
              <Tooltip
                formatter={(value) => [`${Number(value).toFixed(0)} days`, 'WAA']}
                contentStyle={{ borderRadius: 8, border: '1px solid #E5E7EB' }}
              />
              <Bar dataKey="waa" fill="#002060" radius={[0, 4, 4, 0]} barSize={24}>
                {data.weightedAvgAge.map((_, index) => (
                  <Cell key={index} fill={COLORS[index % COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Chart 4: Coverage Donut */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
          <h2 className="text-lg font-bold text-[#002060] mb-4">ECL Coverage by Region</h2>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={data.coverageByRegion}
                dataKey="ecl"
                nameKey="region"
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={110}
                label={({ region, coverageRatio }: any) =>
                  `${region}: ${Number(coverageRatio).toFixed(1)}%`
                }
                labelLine={{ strokeWidth: 1 }}
              >
                {data.coverageByRegion.map((_, index) => (
                  <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value, name) => [`$${fmt(Number(value))}`, String(name)]}
                contentStyle={{ borderRadius: 8, border: '1px solid #E5E7EB' }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 5: Top 20 Customers */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <h2 className="text-lg font-bold text-[#002060] mb-4">Top 20 Customers by AR</h2>
        {data.topCustomers.length > 0 ? (
          <ResponsiveContainer width="100%" height={Math.max(400, data.topCustomers.length * 28)}>
            <BarChart
              data={data.topCustomers}
              layout="vertical"
              margin={{ top: 5, right: 30, left: 150, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={fmtK} />
              <YAxis type="category" dataKey="customerName" tick={{ fontSize: 10 }} width={140} />
              <Tooltip
                formatter={(value) => [`$${fmt(Number(value))}`, 'Total AR']}
                contentStyle={{ borderRadius: 8, border: '1px solid #E5E7EB' }}
              />
              <Bar dataKey="totalAR" fill="#002060" radius={[0, 4, 4, 0]} barSize={18} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="text-gray-400 text-center py-8">No customer data available.</p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 6: Private vs Public */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
          <h2 className="text-lg font-bold text-[#002060] mb-4">Private vs Public Comparison</h2>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={data.sectorComparison} margin={{ top: 10, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="region" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={fmtK} />
              <Tooltip
                formatter={(value, name) => [`$${fmt(Number(value))}`, String(name)]}
                contentStyle={{ borderRadius: 8, border: '1px solid #E5E7EB' }}
              />
              <Legend />
              <Bar dataKey="privateAR" name="Private AR" fill="#002060" radius={[4, 4, 0, 0]} />
              <Bar dataKey="publicAR" name="Public AR" fill="#548235" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Chart 7: HHI Concentration */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
          <h2 className="text-lg font-bold text-[#002060] mb-4">HHI Concentration Index</h2>
          <div className="flex flex-col items-center justify-center h-64">
            <div className="w-full max-w-xs">
              <div className="flex justify-between text-xs text-gray-500 mb-1">
                <span>0</span>
                <span>2,500</span>
                <span>5,000</span>
                <span>10,000</span>
              </div>
              <div className="w-full h-6 bg-gray-200 rounded-full overflow-hidden relative">
                {/* Gradient background */}
                <div
                  className="absolute inset-0 rounded-full"
                  style={{
                    background: 'linear-gradient(to right, #548235, #FF8042 50%, #C00000)',
                  }}
                />
                {/* Indicator */}
                <div
                  className="absolute top-0 h-full w-1 bg-white shadow-lg"
                  style={{ left: `${Math.min((data.hhiIndex / 10000) * 100, 100)}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-gray-400 mt-1">
                <span>Low</span>
                <span>Moderate</span>
                <span>High</span>
              </div>
            </div>
            <div className="mt-6 text-center">
              <p className="text-4xl font-bold" style={{ color: hhiColor }}>
                {data.hhiIndex.toLocaleString()}
              </p>
              <p className="text-sm font-medium mt-1" style={{ color: hhiColor }}>
                {hhiLevel}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
