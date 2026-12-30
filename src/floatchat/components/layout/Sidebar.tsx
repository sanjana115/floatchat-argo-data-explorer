import React from 'react';
import { Map, MessageSquare, BarChart2, Layers, Activity, Bookmark, Info, Settings } from 'lucide-react';

export type NavTab = 'explore' | 'chat' | 'analytics' | 'anomaly' | 'floats' | 'history' | 'queries' | 'about' | 'settings';

interface SidebarProps {
  currentTab: NavTab;
  onTabChange: (tab: NavTab) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ currentTab, onTabChange }) => {
  const primary = [
    { id: 'explore' as NavTab, label: 'Explore map', icon: Map },
    { id: 'chat' as NavTab, label: 'Ask FloatChat', icon: MessageSquare },
    { id: 'floats' as NavTab, label: 'Float profiles', icon: Layers },
    { id: 'analytics' as NavTab, label: 'Analytics', icon: BarChart2 },
    { id: 'anomaly' as NavTab, label: 'Anomaly detection', icon: Activity },
  ];
  const secondary = [
    { id: 'queries' as NavTab, label: 'Saved queries', icon: Bookmark },
    { id: 'about' as NavTab, label: 'About', icon: Info },
    { id: 'settings' as NavTab, label: 'Settings', icon: Settings },
  ];

  const renderItem = (item: typeof primary[number]) => {
    const Icon = item.icon;
    const active = currentTab === item.id || (item.id === 'chat' && currentTab === 'history');
    return (
      <button key={item.id} onClick={() => onTabChange(item.id)}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${active ? 'bg-[#E8F4F5] text-[#126B68] font-semibold' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>
        <Icon className="w-4 h-4 shrink-0" />
        <span>{item.label}</span>
      </button>
    );
  };

  return (
    <aside className="w-60 bg-white border border-slate-200 rounded-2xl flex flex-col shrink-0 overflow-hidden">
      <div className="px-5 py-5 border-b border-slate-100">
        <div className="text-xl font-semibold tracking-tight text-slate-900">FloatChat</div>
        <div className="text-[10px] uppercase tracking-[0.16em] text-slate-500 mt-1">ARGO data explorer</div>
      </div>
      <nav className="flex-1 px-3 py-4 space-y-1">
        {primary.map(renderItem)}
        <div className="border-t border-slate-100 mt-4 pt-4 space-y-1">
          {secondary.map(renderItem)}
        </div>
      </nav>
      <div className="px-5 py-3 border-t border-slate-100 text-[11px] text-slate-400">
        Indian Ocean · ARGO observations
      </div>
    </aside>
  );
};
