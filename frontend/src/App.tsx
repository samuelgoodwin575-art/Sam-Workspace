import { useState } from 'react';
import {
  BarChart3,
  Settings,
  Search,
  TrendingUp,
  Upload,
  ClipboardList,
  Download,
} from 'lucide-react';
import Dashboard from './components/Dashboard';
import Inputs from './components/Inputs';
import Recon from './components/Recon';
import Analytics from './components/Analytics';
import UploadPage from './components/Upload';
import Audit from './components/Audit';
import Export from './components/Export';
import './index.css';

type Page = 'dashboard' | 'inputs' | 'recon' | 'analytics' | 'upload' | 'audit' | 'export';

const navItems: { key: Page; label: string; icon: React.ReactNode }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: <BarChart3 size={20} /> },
  { key: 'inputs', label: 'Inputs', icon: <Settings size={20} /> },
  { key: 'recon', label: 'Recon', icon: <Search size={20} /> },
  { key: 'analytics', label: 'Analytics', icon: <TrendingUp size={20} /> },
  { key: 'upload', label: 'Upload', icon: <Upload size={20} /> },
  { key: 'audit', label: 'Audit', icon: <ClipboardList size={20} /> },
  { key: 'export', label: 'Export', icon: <Download size={20} /> },
];

function App() {
  const [activePage, setActivePage] = useState<Page>('dashboard');

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard': return <Dashboard />;
      case 'inputs': return <Inputs />;
      case 'recon': return <Recon />;
      case 'analytics': return <Analytics />;
      case 'upload': return <UploadPage />;
      case 'audit': return <Audit />;
      case 'export': return <Export />;
    }
  };

  return (
    <div className="flex h-screen bg-[#F2F2F2]">
      {/* Sidebar */}
      <aside className="w-60 bg-[#002060] text-white flex flex-col shrink-0">
        <div className="px-5 py-6 border-b border-white/10">
          <h1 className="text-lg font-bold tracking-wide">ECL Provision</h1>
          <p className="text-xs text-blue-200 mt-0.5">Calculator</p>
        </div>
        <nav className="flex-1 py-4">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={() => setActivePage(item.key)}
              className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-medium transition-colors cursor-pointer ${
                activePage === item.key
                  ? 'bg-white/15 text-white border-r-3 border-white'
                  : 'text-blue-200 hover:bg-white/5 hover:text-white'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>
        <div className="px-5 py-4 border-t border-white/10 text-xs text-blue-300">
          v1.0.0
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        <div className="p-6">{renderPage()}</div>
      </main>
    </div>
  );
}

export default App;
