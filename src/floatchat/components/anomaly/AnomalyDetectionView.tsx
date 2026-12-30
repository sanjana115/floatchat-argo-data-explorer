import { useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, Loader2, Play, Search } from "lucide-react";
import type { ArgoProfile } from "../../types/argo";

type Mode = "selected" | "dataset";
interface ResultRow {
  measurement_id: number;
  profile_id: string;
  float_id: string;
  cycle_number: number;
  profile_time: string | null;
  latitude: number | null;
  longitude: number | null;
  PRES: number;
  TEMP: number;
  PSAL: number;
  prediction: "Anomaly" | "Normal";
  anomaly_score: number;
  data_mode?: string | null;
  pres_qc?: number | null;
  temp_qc?: number | null;
  psal_qc?: number | null;
}
interface Result {
  model_info?: { algorithm: string; contamination: string | number; n_estimators?: number; features: string[] };
  total_observations: number;
  anomaly_count: number;
  normal_count: number;
  anomaly_percentage: number;
  results: ResultRow[];
  capped: boolean;
  limit: number;
  batch_count: number;
  matching_profile_count?: number;
  matching_profile_modes?: Record<string, number>;
  matching_float_profile_count?: number;
  matching_float_profile_modes?: Record<string, number>;
  available_cycle_numbers?: number[];
}
interface Props {
  profiles: ArgoProfile[];
  profilesLoading: boolean;
  profilesError: string | null;
  onOpenProfileChart: (rows: Array<Record<string, unknown>>, title: string) => void;
}

export function AnomalyDetectionView({ profiles, profilesLoading, profilesError, onOpenProfileChart }: Props) {
  const [mode, setMode] = useState<Mode>("selected");
  const [floatId, setFloatId] = useState("");
  const [cycle, setCycle] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [limit, setLimit] = useState(5000);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  const profileRows = result ? (() => {
    const grouped = new Map<string, { profile_id: string; float_id: string; cycle_number: number; profile_time: string | null; data_mode: string | null; flagged: ResultRow[] }>();
    for (const row of result.results) {
      if (row.prediction !== "Anomaly") continue;
      const key = row.profile_id || `${row.float_id}-${row.cycle_number}`;
      const current = grouped.get(key);
      if (current) current.flagged.push(row);
      else grouped.set(key, { profile_id: row.profile_id, float_id: row.float_id, cycle_number: row.cycle_number, profile_time: row.profile_time, data_mode: row.data_mode ?? null, flagged: [row] });
    }
    return [...grouped.values()].map((profile) => ({
      ...profile,
      flaggedLevels: profile.flagged.length,
      minPres: Math.min(...profile.flagged.map((row) => row.PRES)),
      maxPres: Math.max(...profile.flagged.map((row) => row.PRES)),
      worstScore: Math.min(...profile.flagged.map((row) => row.anomaly_score)),
      qcFlags: [...new Set(profile.flagged.flatMap((row) => [row.pres_qc, row.temp_qc, row.psal_qc]).filter((flag): flag is number => typeof flag === "number"))].sort().join(", ") || "—",
    })).sort((a, b) => a.worstScore - b.worstScore);
  })() : [];

  const uniqueFloats = [...new Set(profiles.filter((p) => p.data_source === "real" && p.data_mode === "R").map((p) => p.float_id))].sort();

  const runAnalysis = async () => {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const filters: Record<string, unknown> = { limit: mode === "dataset" ? limit : 5000 };
      if (mode === "selected") {
        if (floatId) filters.floatId = floatId;
        if (cycle.trim()) filters.cycleNumber = Number(cycle);
        if (startDate) filters.startDate = startDate;
        if (endDate) filters.endDate = endDate;
        if (!floatId && !cycle.trim() && !startDate && !endDate) {
          throw new Error("Choose a float, cycle or date range for selected analysis.");
        }
      }
      const response = await fetch("/api/anomaly/predict", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(filters),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) throw new Error(data?.error || `Analysis failed (HTTP ${response.status}).`);
      setResult(data as Result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Anomaly analysis failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 p-4 md:p-6">
      <section className="rounded-2xl border border-[#D7E8F0] bg-white p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E7F5FA] text-[#0284C7]">
            <Activity className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-semibold text-[#0F2238]">Isolation Forest anomaly detection</h2>
            <p className="mt-1 text-sm text-slate-500">Find statistically unusual pressure, temperature and salinity readings in real ARGO R-mode profiles.</p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={() => { setMode("selected"); setResult(null); setError(""); }} className={`rounded-xl border p-4 text-left transition ${mode === "selected" ? "border-teal-500 bg-teal-50 ring-1 ring-teal-500" : "border-slate-200 hover:border-slate-300"}`}>
            <span className="block text-sm font-semibold text-slate-900">Selected analysis</span>
            <span className="mt-1 block text-xs text-slate-500">Focus on a float, cycle or date range.</span>
          </button>
          <button type="button" onClick={() => { setMode("dataset"); setResult(null); setError(""); }} className={`rounded-xl border p-4 text-left transition ${mode === "dataset" ? "border-teal-500 bg-teal-50 ring-1 ring-teal-500" : "border-slate-200 hover:border-slate-300"}`}>
            <span className="block text-sm font-semibold text-slate-900">Broad dataset scan</span>
            <span className="mt-1 block text-xs text-slate-500">Scan up to 5,000 eligible observations across real R-mode profiles.</span>
          </button>
        </div>

        {mode === "selected" ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-medium text-slate-600">Float ID
              <select value={floatId} onChange={(e) => setFloatId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="">Any float</option>
                {uniqueFloats.map((id) => <option key={id} value={id}>{id}</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">Cycle number
              <input type="number" min="0" value={cycle} onChange={(e) => setCycle(e.target.value)} placeholder="Any cycle" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </label>
            <label className="text-xs font-medium text-slate-600">Start date
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </label>
            <label className="text-xs font-medium text-slate-600">End date
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </label>
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-sky-100 bg-sky-50 p-3 text-xs leading-relaxed text-sky-900">
            This first version scans up to 5,000 eligible observations. It does not yet claim to process every eligible row in the database; full-dataset pagination is still to be added.
            <label className="mt-3 block font-medium">Maximum observations
              <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} className="ml-2 rounded-lg border border-sky-200 bg-white px-2 py-1 text-sm">
                <option value={500}>500</option><option value={1000}>1,000</option><option value={2500}>2,500</option><option value={5000}>5,000</option>
              </select>
            </label>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={runAnalysis} disabled={loading || profilesLoading} className="inline-flex items-center gap-2 rounded-xl bg-[#087E8B] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#066A75] disabled:cursor-not-allowed disabled:opacity-50">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {loading ? "Analysing…" : "Run analysis"}
          </button>
          {profilesLoading && <span className="text-xs text-slate-500">Loading available profiles…</span>}
          {profilesError && <span className="text-xs text-rose-700">Profile list unavailable; you can still use date or cycle filters.</span>}
        </div>
        {error && <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
      </section>

      {result && (
        <>
          {result.model_info && (
            <section className="rounded-xl border border-[#D7E8F0] bg-white p-4 shadow-sm">
              <h3 className="text-sm font-semibold text-[#0F2238]">Model configuration</h3>
              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-600">
                <span><strong className="text-slate-800">Algorithm:</strong> {result.model_info.algorithm}</span>
                <span><strong className="text-slate-800">Contamination:</strong> {String(result.model_info.contamination)}</span>
                {result.model_info.n_estimators !== undefined && <span><strong className="text-slate-800">Estimators:</strong> {result.model_info.n_estimators}</span>}
                <span><strong className="text-slate-800">Features:</strong> {result.model_info.features.join(", ")}</span>
              </div>
            </section>
          )}
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ["Analysed observations", result.total_observations.toLocaleString()],
              ["Anomalies detected", result.anomaly_count.toLocaleString()],
              ["Normal observations", result.normal_count.toLocaleString()],
              ["Anomaly rate", `${result.anomaly_percentage.toFixed(2)}%`],
              ["Profiles affected", profileRows.length.toLocaleString()],
            ].map(([label, value]) => <div key={label} className="rounded-xl border border-[#D7E8F0] bg-white p-4 shadow-sm"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold tabular-nums text-[#0F2238]">{value}</p></div>)}
          </section>
          {result.capped && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><AlertTriangle className="mr-1 inline h-4 w-4" />The scan reached its configured limit. These results are partial, not a complete dataset analysis.</div>}
          <section className="overflow-hidden rounded-2xl border border-[#D7E8F0] bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 p-4">
              <div><h3 className="font-semibold text-[#0F2238]">Profiles with anomalous observations</h3><p className="text-xs text-slate-500">One row per affected profile, sorted by most negative anomaly score.</p></div>
              <CheckCircle2 className="h-5 w-5 text-teal-600" />
            </div>
            {profileRows.length > 0 ? <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-xs"><thead className="bg-slate-50 text-slate-500"><tr>{["Float","Cycle","Date","Flagged levels","Depth range (PRES)","Worst score","Data mode","Argo QC flags"].map((h) => <th key={h} className="px-3 py-3 font-semibold">{h}</th>)}</tr></thead><tbody>{profileRows.map((profile) => <tr key={profile.profile_id} onClick={() => onOpenProfileChart(result.results.filter((row) => row.profile_id === profile.profile_id).map((row) => ({ ...row, pressure: row.PRES, temperature: row.TEMP, salinity: row.PSAL })), `Float ${profile.float_id} · cycle ${profile.cycle_number}`)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpenProfileChart(result.results.filter((row) => row.profile_id === profile.profile_id).map((row) => ({ ...row, pressure: row.PRES, temperature: row.TEMP, salinity: row.PSAL })), `Float ${profile.float_id} · cycle ${profile.cycle_number}`); } }} tabIndex={0} role="button" aria-label={`Open temperature versus depth plot for float ${profile.float_id}, cycle ${profile.cycle_number}`} className="border-t border-slate-100 hover:bg-sky-50 cursor-pointer focus:outline-none focus:ring-2 focus:ring-inset focus:ring-teal-500"><td className="px-3 py-2 font-medium">{profile.float_id}</td><td className="px-3 py-2">{profile.cycle_number}</td><td className="px-3 py-2">{profile.profile_time?.slice(0, 10) ?? "—"}</td><td className="px-3 py-2 tabular-nums">{profile.flaggedLevels}</td><td className="px-3 py-2 tabular-nums">{profile.minPres.toFixed(2)}–{profile.maxPres.toFixed(2)}</td><td className="px-3 py-2 tabular-nums text-rose-700">{profile.worstScore.toFixed(5)}</td><td className="px-3 py-2">{profile.data_mode ?? "—"}</td><td className="px-3 py-2">{profile.qcFlags}</td></tr>)}</tbody></table></div> : <div className="p-5 text-sm text-slate-600"><Search className="mr-2 inline h-4 w-4" />{result.total_observations === 0 ? `No eligible measurements found. Float profiles found: ${result.matching_float_profile_count ?? 0} (${Object.entries(result.matching_float_profile_modes ?? {}).map(([mode, count]) => `${mode}: ${count}`).join(", ") || "no mode data"}). Available cycles: ${(result.available_cycle_numbers ?? []).join(", ") || "none"}.` : "No anomalous observations were detected in this scan."}</div>}
          </section>
          <p className="text-xs text-slate-500">Flagged observations are statistically unusual relative to this dataset. This is not confirmed sensor error; real extreme ocean conditions can also be flagged.</p>
        </>
      )}
    </div>
  );
}
