import React from 'react';
import { Search } from 'lucide-react';

interface HeaderProps {
  pageTitle?: string;
  pageSubtitle?: string;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onOpenImportModal?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  pageTitle = 'Explore ARGO observations',
  pageSubtitle = 'Explore floats, profiles and ocean conditions across the Indian Ocean.',
  searchQuery,
  onSearchChange,
}) => (
  <header className="w-full flex flex-wrap items-center justify-between gap-4 py-1">
    <div className="min-w-0">
      <h2 className="text-xl font-semibold text-slate-900 tracking-tight">{pageTitle}</h2>
      <p className="text-sm text-slate-500 mt-1">{pageSubtitle}</p>
    </div>
    <label className="relative w-full sm:w-64 lg:w-72 shrink-0">
      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="Search float ID or cycle"
        aria-label="Search float ID or cycle"
        className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
      />
    </label>
  </header>
);
