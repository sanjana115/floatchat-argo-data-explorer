import React from 'react';
import { AlertTriangle, RefreshCw, Inbox } from 'lucide-react';
import { DatabaseStats } from '../../types/argo';

interface MetricCardsProps {
  stats: DatabaseStats | null;
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export const MetricCards: React.FC<MetricCardsProps> = ({ stats, loading, error, onRetry }) => {
  if (error && !stats) {
    return (
      <div role="alert" className="bg-white rounded-xl px-4 py-3 border border-rose-200 flex items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-semibold text-[#0F2238]">Couldn't load the database figures</div>
            <div className="text-xs text-[#64748B]">{error}</div>
          </div>
        </div>
        {onRetry && <button onClick={onRetry} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#E1F5F0] text-[#0D5C52] hover:bg-[#D0EFE8]"><RefreshCw className="w-3.5 h-3.5" /> Try again</button>}
      </div>
    );
  }

  if (stats && stats.total_profiles === 0) {
    return (
      <div className="bg-white rounded-xl px-4 py-3 border border-[#E2EEF5] flex items-start gap-2.5">
        <Inbox className="w-4 h-4 text-[#64748B] shrink-0 mt-0.5" />
        <div>
          <div className="text-sm font-semibold text-[#0F2238]">No profiles in the database yet</div>
          <div className="text-xs text-[#64748B]">Load Argo NetCDF files to see floats, profiles and data-mode shares here.</div>
        </div>
      </div>
    );
  }

  const pct = (mode: 'R' | 'A' | 'D') => stats?.total_profiles
    ? Math.round(((stats.profiles_by_mode?.[mode] ?? 0) / stats.total_profiles) * 100)
    : null;
  const valueClass = `text-lg sm:text-xl font-semibold tracking-tight text-[#0F2238] ${loading ? 'opacity-50' : ''}`;

  return (
    <section aria-label="ARGO database summary" className="bg-white border border-[#E2EEF5] rounded-xl px-4 py-3">
      <div className="grid grid-cols-3 gap-3 sm:gap-6">
        <div>
          <div className="text-[11px] font-medium text-[#64748B]">Floats</div>
          <div className={valueClass}>{stats ? stats.total_floats.toLocaleString() : '—'}</div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-[#64748B]">Profiles</div>
          <div className={valueClass}>{stats ? stats.total_profiles.toLocaleString() : '—'}</div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-[#64748B]">Real-time profiles</div>
          <div className={valueClass}>{pct('R') === null ? '—' : `${pct('R')}%`}</div>
        </div>
      </div>
      <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-[#64748B]">
        <span className="font-medium text-[#475569]">Data modes</span>
        <span><span className="inline-block w-1.5 h-1.5 rounded-full bg-[#14B8A6] mr-1.5" />R {pct('R') === null ? '—' : `${pct('R')}%`}</span>
        <span><span className="inline-block w-1.5 h-1.5 rounded-full bg-[#0284C7] mr-1.5" />A {pct('A') === null ? '—' : `${pct('A')}%`}</span>
        <span><span className="inline-block w-1.5 h-1.5 rounded-full bg-[#9333EA] mr-1.5" />D {pct('D') === null ? '—' : `${pct('D')}%`}</span>
        {stats && <span className="ml-auto text-[#94A3B8]">{stats.source_files.length} source file{stats.source_files.length === 1 ? '' : 's'}</span>}
      </div>
    </section>
  );
};
