// Read endpoints for the map/dashboard. Argo tables and term definitions are only queried from server code.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { tallyQc } from "@/lib/floatchat/qc";
import { hasEligibleAnomalyQc, type AnomalyObservationFilters, type AnomalyObservation } from "@/lib/floatchat/anomaly";

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// Short cache so the dashboard does not re-scan every reading on each page load. Cleared after imports.
let statsCache: { at: number; value: Awaited<ReturnType<typeof computeStats>> } | null = null;
const STATS_TTL_MS = 60_000;
export function invalidateStatsCache() {
  statsCache = null;
}
export async function getStats() {
  if (statsCache && Date.now() - statsCache.at < STATS_TTL_MS) return statsCache.value;
  const value = await computeStats();
  statsCache = { at: Date.now(), value };
  return value;
}

async function computeStats() {
  const sb = supabaseAdmin;
  const [base, qc, regions] = await Promise.all([
    sb.rpc("floatchat_stats"),
    sb.rpc("floatchat_qc_summary"),
    sb.rpc("floatchat_region_summary"),
  ]);
  if (base.error) throw new Error(base.error.message);
  const s = base.data as Record<string, any>;
  const m = (s["measurements_by_mode"] ?? {}) as Record<string, number>;

  // QC tallies: missing flags count as "unknown". A failure here does not hide the base figures.
  let qcSummary: Record<string, unknown> | null = null;
  let qcError: string | null = null;
  if (qc.error) qcError = qc.error.message;
  else {
    const q = qc.data as { measurement_flags: Array<Record<string, number | null>>; position_flags: Array<Record<string, number | null>> };
    const mf = q.measurement_flags ?? [];
    qcSummary = {
      pres_qc: tallyQc(mf.map((r) => ({ flag: r["pres_qc"], n: r["n"] ?? 0 }))),
      temp_qc: tallyQc(mf.map((r) => ({ flag: r["temp_qc"], n: r["n"] ?? 0 }))),
      psal_qc: tallyQc(mf.map((r) => ({ flag: r["psal_qc"], n: r["n"] ?? 0 }))),
      position_qc: tallyQc((q.position_flags ?? []).map((r) => ({ flag: r["position_qc"], n: r["n"] ?? 0 }))),
    };
  }

  return {
    total_floats: s["total_floats"],
    total_cycles: s["total_cycles"],
    total_profiles: s["total_profiles"],
    total_measurements: s["total_measurements"],
    profiles_by_mode: s["profiles_by_mode"],
    profiles_by_source: s["profiles_by_source"],
    real_time_obs: m["R"] ?? 0,
    adjusted_obs: m["A"] ?? 0,
    delayed_mode_obs: m["D"] ?? 0,
    earliest_date: s["earliest_date"],
    latest_date: s["latest_date"],
    source_files: s["source_files"],
    qc: qcSummary,
    qc_error: qcError,
    regions: regions.error ? null : regions.data,
    regions_error: regions.error ? regions.error.message : null,
  };
}

export async function getMapProfiles() {
  const sb = supabaseAdmin;
  const out: unknown[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from("map_profiles")
      .select("*")
      .not("latitude", "is", null)
      .not("longitude", "is", null)
      .order("profile_time", { ascending: false })
      .order("profile_id", { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []).map((r) => ({ ...r, platform_type: r.platform_type ?? "unknown", country: r.country ?? "—" })));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function getFloatTrack(floatId: string) {
  const { data, error } = await supabaseAdmin
    .from("map_profiles")
    .select("cycle_number, profile_id, latitude, longitude, profile_time, data_mode")
    .eq("float_id", floatId)
    .order("cycle_number", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ ...r, cycle_date: r.profile_time }));
}

export async function getProfileDetails(profileId: string) {
  const sb = supabaseAdmin;
  const { data: profile, error } = await sb.from("map_profiles").select("*").eq("profile_id", profileId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!profile) return null;
  const { data: measurements, error: mErr } = await sb
    .from("measurements")
    .select("measurement_id, level_index, pressure, temperature, salinity, pres_qc, temp_qc, psal_qc, is_adjusted")
    .eq("profile_id", profileId)
    .order("pressure", { ascending: true })
    .limit(5000);
  if (mErr) throw new Error(mErr.message);
  return { profile, measurements: measurements ?? [] };
}

/**
 * Readings near one pressure for every profile of one float (for the time graphs). Returns raw readings
 * within the window plus profile meta; the nearest valid reading per cycle is picked in chartData.ts.
 */
export async function getFloatSeries(floatId: string, pressure: number, tolerance: number) {
  const sb = supabaseAdmin;
  const { data: profs, error } = await sb
    .from("map_profiles")
    .select("profile_id, cycle_number, profile_time, data_mode, data_source")
    .eq("float_id", floatId)
    .order("profile_time", { ascending: true })
    .limit(2000);
  if (error) throw new Error(error.message);
  const meta = new Map((profs ?? []).filter((p) => p.profile_id).map((p) => [p.profile_id as string, p]));
  if (meta.size === 0) return { floatId, pressure, tolerance, profiles: 0, readings: [] };
  const readings: Record<string, unknown>[] = [];
  const ids = [...meta.keys()];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error: mErr } = await sb
      .from("measurements")
      .select("profile_id, pressure, temperature, salinity, pres_qc, temp_qc, psal_qc")
      .in("profile_id", ids.slice(i, i + 200))
      .gte("pressure", pressure - tolerance)
      .lte("pressure", pressure + tolerance)
      .limit(10000);
    if (mErr) throw new Error(mErr.message);
    for (const m of data ?? []) readings.push({ ...meta.get(m.profile_id), ...m });
  }
  return { floatId, pressure, tolerance, profiles: meta.size, readings };
}

/** Load a bounded batch of complete measurements from real profiles for the anomaly service. */
export async function getAnomalyObservations(filters: AnomalyObservationFilters) {
  const sb = supabaseAdmin;
  const matchingProfiles: Array<{
    profile_id: string | null;
    float_id: string | null;
    cycle_number: number | null;
    profile_time: string | null;
    latitude: number | null;
    longitude: number | null;
    data_mode: string | null;
  }> = [];

  for (let from = 0; from < 5000; from += 1000) {
    let query = sb
      .from("map_profiles")
      .select("profile_id, float_id, cycle_number, profile_time, latitude, longitude, data_mode")
      .eq("data_source", "real")
      .not("profile_id", "is", null)
      .order("profile_time", { ascending: false })
      .order("profile_id", { ascending: true });
    if (filters.floatId) query = query.eq("float_id", filters.floatId);
    if (filters.profileId) query = query.eq("profile_id", filters.profileId);
    if (filters.startDate) query = query.gte("profile_time", `${filters.startDate}T00:00:00.000Z`);
    if (filters.endDate) query = query.lte("profile_time", `${filters.endDate}T23:59:59.999Z`);
    if (filters.minLatitude !== undefined) query = query.gte("latitude", filters.minLatitude);
    if (filters.maxLatitude !== undefined) query = query.lte("latitude", filters.maxLatitude);
    if (filters.minLongitude !== undefined) query = query.gte("longitude", filters.minLongitude);
    if (filters.maxLongitude !== undefined) query = query.lte("longitude", filters.maxLongitude);
    const { data, error } = await query.range(from, from + 999);
    if (error) throw new Error(error.message);
    matchingProfiles.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }

  // Compare cycle numbers after retrieval so numeric/string representations in
  // the profile view cannot cause a valid cycle to be silently missed.
  const availableCycleNumbers = [...new Set(
    matchingProfiles.map((profile) => profile.cycle_number).filter((cycle): cycle is number => cycle !== null),
  )].sort((a, b) => a - b);
  const cycleMatchedProfiles = filters.cycleNumber === undefined
    ? matchingProfiles
    : matchingProfiles.filter((profile) => String(profile.cycle_number) === String(filters.cycleNumber));

  const profileModeCounts = cycleMatchedProfiles.reduce<Record<string, number>>((counts, profile) => {
    const mode = profile.data_mode ?? "Unknown";
    counts[mode] = (counts[mode] ?? 0) + 1;
    return counts;
  }, {});
  const allFloatProfileModeCounts = matchingProfiles.reduce<Record<string, number>>((counts, profile) => {
    const mode = profile.data_mode ?? "Unknown";
    counts[mode] = (counts[mode] ?? 0) + 1;
    return counts;
  }, {});
  const rModeProfiles = cycleMatchedProfiles.filter((profile) => profile.data_mode === "R");
  const profileMeta = new Map(
    rModeProfiles
      .filter((profile) => profile.profile_id && profile.float_id)
      .map((profile) => [profile.profile_id as string, profile]),
  );
  const profileIds = [...profileMeta.keys()];
  const observations: AnomalyObservation[] = [];
  const targetCount = filters.limit + 1;

  for (let i = 0; i < profileIds.length && observations.length < targetCount; i += 100) {
    const profileBatch = profileIds.slice(i, i + 100);
    for (let from = 0; from < targetCount && observations.length < targetCount; from += 1000) {
      const pageSize = Math.min(1000, targetCount - from);
      const { data, error } = await sb
        .from("measurements")
        .select("measurement_id, profile_id, pressure, temperature, salinity, pres_qc, temp_qc, psal_qc")
        .in("profile_id", profileBatch)
        .in("pres_qc", [1, 2])
        .in("temp_qc", [1, 2])
        .in("psal_qc", [1, 2])
        .not("pressure", "is", null)
        .not("temperature", "is", null)
        .not("salinity", "is", null)
        .order("measurement_id", { ascending: true })
        .range(from, from + pageSize - 1);
      if (error) throw new Error(error.message);
      for (const measurement of data ?? []) {
        const meta = profileMeta.get(measurement.profile_id);
        if (
          !meta?.float_id ||
          meta.cycle_number === null ||
          measurement.temperature === null ||
          measurement.salinity === null ||
          !hasEligibleAnomalyQc(measurement.pres_qc, measurement.temp_qc, measurement.psal_qc) ||
          !Number.isFinite(measurement.pressure) ||
          !Number.isFinite(measurement.temperature) ||
          !Number.isFinite(measurement.salinity)
        ) continue;
        observations.push({
          measurement_id: measurement.measurement_id,
          profile_id: measurement.profile_id,
          float_id: meta.float_id,
          cycle_number: meta.cycle_number,
          profile_time: meta.profile_time,
          latitude: meta.latitude,
          longitude: meta.longitude,
          pressure: measurement.pressure,
          temperature: measurement.temperature,
          salinity: measurement.salinity,
          data_mode: meta.data_mode,
          pres_qc: measurement.pres_qc,
          temp_qc: measurement.temp_qc,
          psal_qc: measurement.psal_qc,
        });
        if (observations.length >= targetCount) break;
      }
      if (!data || data.length < pageSize) break;
    }
  }

  const capped = observations.length > filters.limit;
  return {
    observations: observations.slice(0, filters.limit),
    limit: filters.limit,
    capped,
    // Keep lightweight counts so the UI/API can explain an empty selected scan.
    matching_profile_count: profileMeta.size,
    matching_profile_modes: profileModeCounts,
    matching_float_profile_count: matchingProfiles.length,
    matching_float_profile_modes: allFloatProfileModeCounts,
    available_cycle_numbers: availableCycleNumbers,
  };
}
