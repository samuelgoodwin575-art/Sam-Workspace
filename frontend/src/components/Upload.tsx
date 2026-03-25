import { useEffect, useState, useCallback, useRef } from 'react';
import { uploadFile, getUploadStatus, clearAllData } from '../api';
import type { UploadStatus, FileStatus } from '../types';
import { RefreshCw, CheckCircle, Clock, FileSpreadsheet, Trash2, UploadCloud } from 'lucide-react';

interface UploadSection {
  key: string;
  label: string;
  apiType: string;
  accepts: string;
  fileTypeLabel: string;
  statusKey: keyof UploadStatus;
}

const SECTIONS: UploadSection[] = [
  {
    key: 'arBilled',
    label: 'AR Billed',
    apiType: 'ar-billed',
    accepts: '.csv,.xlsx',
    fileTypeLabel: 'CSV / XLSX',
    statusKey: 'arBilled',
  },
  {
    key: 'arUnbilled',
    label: 'AR Unbilled',
    apiType: 'ar-unbilled',
    accepts: '.csv,.xlsx',
    fileTypeLabel: 'CSV / XLSX',
    statusKey: 'arUnbilled',
  },
  {
    key: 'trialBalance',
    label: 'Trial Balance',
    apiType: 'trial-balance',
    accepts: '.csv,.xlsx',
    fileTypeLabel: 'CSV / XLSX',
    statusKey: 'trialBalance',
  },
  {
    key: 'fxRates',
    label: 'FX Rates',
    apiType: 'fx-rates',
    accepts: '.csv,.xlsx',
    fileTypeLabel: 'CSV / XLSX',
    statusKey: 'fxRates',
  },
  {
    key: 'entityIndex',
    label: 'Entity Index',
    apiType: 'entity-index',
    accepts: '.csv,.xlsx',
    fileTypeLabel: 'CSV / XLSX',
    statusKey: 'entityIndex',
  },
];

function DropZone({
  section,
  status,
  onUpload,
}: {
  section: UploadSection;
  status: FileStatus | undefined;
  onUpload: (apiType: string, file: File) => Promise<void>;
}) {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setUploading(true);
    setError('');
    setProgress(0);
    // Simulate progress
    const interval = setInterval(() => {
      setProgress((p) => Math.min(p + 15, 90));
    }, 200);
    try {
      await onUpload(section.apiType, file);
      setProgress(100);
    } catch {
      setError('Upload failed. Please try again.');
    } finally {
      clearInterval(interval);
      setUploading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(true);
  };

  const isUploaded = status?.uploaded;

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-5">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <FileSpreadsheet size={18} className="text-[#002060]" />
          <h3 className="font-semibold text-[#002060]">{section.label}</h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs px-2 py-0.5 rounded-full bg-[#D6E4F0] text-[#002060] font-medium">
            {section.fileTypeLabel}
          </span>
          {isUploaded ? (
            <span className="inline-flex items-center gap-1 text-[#548235] text-xs font-medium">
              <CheckCircle size={14} />
              Uploaded
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-amber-500 text-xs font-medium">
              <Clock size={14} />
              Pending
            </span>
          )}
        </div>
      </div>

      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={() => setDragging(false)}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${
          dragging
            ? 'border-[#002060] bg-[#D6E4F0]/30'
            : isUploaded
            ? 'border-[#548235]/30 bg-green-50/30'
            : 'border-gray-300 hover:border-[#002060]/50 hover:bg-[#D6E4F0]/10'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={section.accepts}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
            e.target.value = '';
          }}
        />
        <UploadCloud size={28} className={`mx-auto mb-2 ${dragging ? 'text-[#002060]' : 'text-gray-400'}`} />
        <p className="text-sm text-gray-600">
          {uploading ? 'Uploading...' : 'Drag & drop or click to browse'}
        </p>
        {uploading && (
          <div className="mt-3 w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-[#002060] h-2 rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>

      {error && <p className="text-[#C00000] text-xs mt-2">{error}</p>}

      {isUploaded && status && (
        <div className="mt-3 text-xs text-gray-500 space-y-0.5">
          {status.fileName && <p>File: <span className="font-medium text-gray-700">{status.fileName}</span></p>}
          {status.rowCount !== undefined && (
            <p>Rows: <span className="font-medium text-gray-700">{status.rowCount.toLocaleString()}</span></p>
          )}
          {status.uploadedAt && (
            <p>Uploaded: <span className="font-medium text-gray-700">{new Date(status.uploadedAt).toLocaleString()}</span></p>
          )}
        </div>
      )}
    </div>
  );
}

export default function UploadPage() {
  const [uploadStatus, setUploadStatus] = useState<UploadStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState('');

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const s = await getUploadStatus();
      setUploadStatus(s);
    } catch {
      // Status not available yet
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleUpload = async (apiType: string, file: File) => {
    setMessage('');
    try {
      const result = await uploadFile(apiType, file);
      setMessage(`${file.name} uploaded successfully. ${result.rowCount} rows processed.`);
      await loadStatus();
    } catch {
      throw new Error('Upload failed');
    }
  };

  const handleClearAll = async () => {
    if (!confirm('Are you sure you want to clear all uploaded data? This cannot be undone.')) return;
    setClearing(true);
    setMessage('');
    try {
      await clearAllData();
      setMessage('All data cleared successfully.');
      await loadStatus();
    } catch {
      setMessage('Failed to clear data.');
    } finally {
      setClearing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <RefreshCw className="animate-spin text-[#002060]" size={32} />
        <span className="ml-3 text-[#002060] font-medium">Loading upload status...</span>
      </div>
    );
  }

  const uploadedCount = uploadStatus
    ? Object.values(uploadStatus).filter((s: FileStatus) => s.uploaded).length
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#002060]">Data Upload</h1>
          <p className="text-sm text-gray-500 mt-1">
            Upload source data files ({uploadedCount}/5 uploaded)
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={loadStatus}
            className="flex items-center gap-2 px-4 py-2 bg-[#002060] text-white rounded-lg hover:bg-[#003090] transition-colors text-sm"
          >
            <RefreshCw size={14} />
            Refresh
          </button>
          <button
            onClick={handleClearAll}
            disabled={clearing}
            className="flex items-center gap-2 px-4 py-2 bg-[#C00000] text-white rounded-lg hover:bg-red-700 transition-colors text-sm disabled:opacity-50"
          >
            <Trash2 size={14} />
            {clearing ? 'Clearing...' : 'Clear All Data'}
          </button>
        </div>
      </div>

      {message && (
        <div
          className={`px-4 py-3 rounded-lg text-sm ${
            message.includes('Failed') || message.includes('failed')
              ? 'bg-red-50 text-[#C00000]'
              : 'bg-green-50 text-[#548235]'
          }`}
        >
          {message}
        </div>
      )}

      {/* Progress Bar */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-[#002060]">Upload Progress</span>
          <span className="text-sm font-bold text-[#002060]">{uploadedCount}/5</span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-3">
          <div
            className="bg-[#002060] h-3 rounded-full transition-all duration-500"
            style={{ width: `${(uploadedCount / 5) * 100}%` }}
          />
        </div>
      </div>

      {/* Upload Sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {SECTIONS.map((section) => (
          <DropZone
            key={section.key}
            section={section}
            status={uploadStatus ? uploadStatus[section.statusKey] : undefined}
            onUpload={handleUpload}
          />
        ))}
      </div>
    </div>
  );
}
