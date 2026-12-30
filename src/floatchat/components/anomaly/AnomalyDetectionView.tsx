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
}
interface Result {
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
}

export function AnomalyDetectionView({ profiles, profilesLoading, profilesError }: Props) {
  const [mode, setMode] = useState<Mode>("selected");
  const [floatId, setFloatId] = useState("");
  const [cycle, setCycle] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [limit, setLimit] = useState(5000);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);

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
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 md:p-6">
      <section className="rounded-2xl border border-[#D7E8F0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E7F5FA] text-[#087E8B]">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-semibold text-[#0F2238]">Isolation Forest analysis</h2>
              <p className="mt-0.5 text-xs text-slate-500">Screen real ARGO R-mode observations using pressure, temperature and salinity.</p>
            </div>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-medium text-slate-600">R-mode profiles</span>
        </div>

        <div className="mt-5 flex flex-wrap gap-2 border-b border-slate-100 pb-3">
          <button type="button" onClick={() => { setMode("selected"); setResult(null); setError(""); }}
            className={`rounded-lg px-3 py-2 text-sm font-medium transition ${mode === "selected" ? "bg-[#E5F5F2] text-[#087E8B]" : "text-slate-500 hover:bg-slate-50"}`}>
            Filter observations
          </button>
          <button type="button" onClick={() => { setMode("dataset"); setResult(null); setError(""); }}
            className={`rounded-lg px-3 py-2 text-sm font-medium transition ${mode === "dataset" ? "bg-[#E5F5F2] text-[#087E8B]" : "text-slate-500 hover:bg-slate-50"}`}>
            Dataset sample
          </button>
        </div>

        {mode === "selected" ? (
          <div className="grid gap-3 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-medium text-slate-600">Float ID
              <select value={floatId} onChange={(e) => setFloatId(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100">
                <option value="">Any float</option>
                {uniqueFloats.map((id) => <option key={id} value={id}>{id}</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">Cycle number
              <input type="number" min="0" value={cycle} onChange={(e) => setCycle(e.target.value)} placeholder="Any cycle" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100" />
            </label>
            <label className="text-xs font-medium text-slate-600">From
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100" />
            </label>
            <label className="text-xs font-medium text-slate-600">To
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} min={startDate || undefined} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100" />
            </label>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
            <p className="max-w-xl text-xs leading-relaxed text-slate-500">Run the model on a limited sample of eligible observations. Results may not represent the full database.</p>
            <label className="text-xs font-medium text-slate-600">Maximum observations
              <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} className="ml-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                <option value={500}>500</option><option value={1000}>1,000</option><option value={2500}>2,500</option><option value={5000}>5,000</option>
              </select>
            </label>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={runAnalysis} disabled={loading || profilesLoading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#087E8B] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#066A75] disabled:cursor-not-allowed disabled:opacity-50">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {loading ? "Analysing observations…" : "Run analysis"}
          </button>
          {profilesLoading && <span className="text-xs text-slate-500">Loading available floats…</span>}
          {profilesError && <span className="text-xs text-rose-700">Float list unavailable; date and cycle filters remain available.</span>}
        </div>
        {error && <div role="alert" className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
      </section>

      {result && (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ["Analysed", result.total_observations.toLocaleString()],
              ["Flagged", result.anomaly_count.toLocaleString()],
              ["Normal", result.normal_count.toLocaleString()],
              ["Anomaly rate", `${result.anomaly_percentage.toFixed(2)}%`],
            ].map(([label, value], index) => (
              <div key={label} className="rounded-xl border border-[#D7E8F0] bg-white px-4 py-3">
                <p className="text-xs font-medium text-slate-500">{label}</p>
                <p className={`mt-1 text-2xl font-semibold tabular-nums ${index === 1 ? "text-rose-700" : "text-[#0F2238]"}`}>{value}</p>
              </div>
            ))}
          </section>

          {result.capped && <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900"><AlertTriangle className="mr-1 inline h-4 w-4" />The scan reached its configured limit. These results are partial, not a complete dataset analysis.</div>}

          <section className="overflow-hidden rounded-2xl border border-[#D7E8F0] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
              <div>
                <h3 className="font-semibold text-[#0F2238]">Flagged observations</h3>
                <p className="mt-0.5 text-xs text-slate-500">Up to 200 observations with the strongest anomaly scores.</p>
              </div>
              <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">{result.anomaly_count.toLocaleString()} flagged</span>
            </div>
            {result.results.some((row) => row.prediction === "Anomaly") ? (
              <div className="max-h-[560px] overflow-auto">
                <table className="w-full min-w-[850px] text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-slate-500">
                    <tr>{["Float","Cycle","Date","PRES (dbar)","TEMP (°C)","PSAL","Model score","Profile"].map((h) => <th key={h} className="border-b border-slate-100 px-3 py-3 font-semibold">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {result.results.filter((row) => row.prediction === "Anomaly").slice(0, 200).map((row) => (
                      <tr key={row.measurement_id} className="border-b border-slate-50 last:border-0 hover:bg-[#F7FBFA]">
                        <td className="px-3 py-2.5 font-medium text-slate-800">{row.float_id}</td>
                        <td className="px-3 py-2.5">{row.cycle_number}</td>
                        <td className="px-3 py-2.5">{row.profile_time?.slice(0, 10) ?? "—"}</td>
                        <td className="px-3 py-2.5 tabular-nums">{row.PRES.toFixed(2)}</td>
                        <td className="px-3 py-2.5 tabular-nums">{row.TEMP.toFixed(3)}</td>
                        <td className="px-3 py-2.5 tabular-nums">{row.PSAL.toFixed(3)}</td>
                        <td className="px-3 py-2.5 font-medium tabular-nums text-rose-700">{row.anomaly_score.toFixed(5)}</td>
                        <td className="px-3 py-2.5 text-slate-500">{row.profile_id}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-6 text-sm text-slate-600"><Search className="mr-2 inline h-4 w-4" />{result.total_observations === 0 ? `No eligible measurements found. Float profiles found: ${result.matching_float_profile_count ?? 0} (${Object.entries(result.matching_float_profile_modes ?? {}).map(([mode, count]) => `${mode}: ${count}`).join(", ") || "no mode data"}). Available cycles: ${(result.available_cycle_numbers ?? []).join(", ") || "none"}.` : "No anomalous observations were detected in this scan."}</div>
            )}
          </section>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
            <span className="font-semibold text-slate-800">Interpreting anomaly scores.</span> The model identifies unusual combinations of pressure (PRES), temperature (TEMP) and salinity (PSAL). A score is not a probability. Flagged observations should be reviewed in context; they are not automatically sensor faults or confirmed ocean events.
          </div>
        </>
      )}
    </div>
  );
}
