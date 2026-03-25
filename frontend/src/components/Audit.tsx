import { useEffect, useState, useMemo } from 'react';
import { getAudit } from '../api';
import type { AuditEntry } from '../types';
import { RefreshCw, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';

type SortField = 'id' | 'timestamp' | 'action' | 'user' | 'category';
type SortDir = 'asc' | 'desc';

export default function Audit() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sortField, setSortField] = useState<SortField>('timestamp');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [filterCategory, setFilterCategory] = useState('');
  const [search, setSearch] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getAudit();
      setEntries(data);
    } catch {
      setError('Failed to load audit trail.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const categories = useMemo(
    () => [...new Set(entries.map((e) => e.category))].filter(Boolean).sort(),
    [entries]
  );

  const sorted = useMemo(() => {
    let filtered = entries;
    if (filterCategory) {
      filtered = filtered.filter((e) => e.category === filterCategory);
    }
    if (search) {
      const s = search.toLowerCase();
      filtered = filtered.filter(
        (e) =>
          e.action.toLowerCase().includes(s) ||
          e.details.toLowerCase().includes(s) ||
          e.user.toLowerCase().includes(s)
      );
    }
    return [...filtered].sort((a, b) => {
      const aVal = a[sortField];
      const bVal = b[sortField];
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return sortDir === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortDir === 'asc' ? aVal - bVal : bVal - aVal;
      }
      return 0;
    });
  }, [entries, sortField, sortDir, filterCategory, search]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ArrowUpDown size={12} className="text-gray-400" />;
    return sortDir === 'asc' ? (
      <ArrowUp size={12} className="text-[#002060]" />
    ) : (
      <ArrowDown size={12} className="text-[#002060]" />
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <RefreshCw className="animate-spin text-[#002060]" size={32} />
        <span className="ml-3 text-[#002060] font-medium">Loading audit trail...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-lg p-8 text-center">
        <p className="text-[#C00000] mb-4">{error}</p>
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
          <h1 className="text-2xl font-bold text-[#002060]">Audit Trail</h1>
          <p className="text-sm text-gray-500 mt-1">{entries.length} total entries</p>
        </div>
        <button
          onClick={load}
          className="flex items-center gap-2 px-4 py-2 bg-[#002060] text-white rounded-lg hover:bg-[#003090] transition-colors text-sm"
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4 flex items-center gap-4">
        <div className="flex-1">
          <input
            type="text"
            placeholder="Search actions, details, users..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#002060]/20 focus:border-[#002060]"
          />
        </div>
        <div>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#002060]/20 focus:border-[#002060]"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#D6E4F0] text-[#002060]">
                {(
                  [
                    { field: 'id' as SortField, label: 'ID' },
                    { field: 'timestamp' as SortField, label: 'Timestamp' },
                    { field: 'action' as SortField, label: 'Action' },
                    { field: 'user' as SortField, label: 'User' },
                    { field: 'category' as SortField, label: 'Category' },
                  ] as const
                ).map(({ field, label }) => (
                  <th
                    key={field}
                    onClick={() => toggleSort(field)}
                    className="text-left px-3 py-2.5 font-semibold cursor-pointer hover:bg-[#c5d6e8] select-none"
                  >
                    <span className="inline-flex items-center gap-1">
                      {label}
                      <SortIcon field={field} />
                    </span>
                  </th>
                ))}
                <th className="text-left px-3 py-2.5 font-semibold">Details</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((entry) => (
                <tr key={entry.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-3 py-2.5 text-gray-500 font-mono text-xs">{entry.id}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-xs">
                    {new Date(entry.timestamp).toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 font-medium">{entry.action}</td>
                  <td className="px-3 py-2.5">{entry.user}</td>
                  <td className="px-3 py-2.5">
                    <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-[#D6E4F0] text-[#002060]">
                      {entry.category}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-gray-600 max-w-xs truncate">{entry.details}</td>
                </tr>
              ))}
              {sorted.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-12 text-center text-gray-400">
                    No audit entries found.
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
