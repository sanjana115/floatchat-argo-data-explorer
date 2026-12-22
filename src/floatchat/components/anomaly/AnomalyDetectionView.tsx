import { Activity } from "lucide-react";
import type { ArgoProfile } from "../../types/argo";

interface AnomalyDetectionViewProps {
  profiles: ArgoProfile[];
  profilesLoading: boolean;
  profilesError: string | null;
}

export function AnomalyDetectionView({ profilesLoading, profilesError }: AnomalyDetectionViewProps) {
  return (
    <section className="space-y-4 rounded-2xl border border-[#D7E8F0] bg-white p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E7F5FA] text-[#0284C7]">
          <Activity className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="font-semibold text-[#0F2238]">Isolation Forest analysis</h2>
          <p className="text-sm text-slate-500">Anomaly results require a connected model service.</p>
        </div>
      </div>
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950" role="status">
        No anomaly results are available yet. This view will only show detections returned by a configured FastAPI service.
      </div>
      {profilesLoading ? (
        <p className="text-sm text-slate-500">Checking available profile data…</p>
      ) : profilesError ? (
        <p className="text-sm text-rose-700" role="alert">Profile data could not be loaded.</p>
      ) : null}
    </section>
  );
}