export const ANOMALY_LIMITS = [500, 1000, 2500, 5000] as const;

export type AnomalyParameter = "PRES" | "TEMP" | "PSAL";
export type AnomalyLabel = "Anomaly" | "Normal";

export interface AnomalyObservationFilters {
  floatId?: string;
  cycleNumber?: number;
  profileId?: string;
  startDate?: string;
  endDate?: string;
  minLatitude?: number;
  maxLatitude?: number;
  minLongitude?: number;
  maxLongitude?: number;
  limit: number;
}

export interface AnomalyObservation {
  measurement_id: number;
  profile_id: string;
  float_id: string;
  cycle_number: number;
  profile_time: string | null;
  latitude: number | null;
  longitude: number | null;
  pressure: number;
  temperature: number;
  salinity: number;
  data_mode?: string | null;
  pres_qc?: number | null;
  temp_qc?: number | null;
  psal_qc?: number | null;
}

export interface AnomalyModelResult {
  PRES: number;
  TEMP: number;
  PSAL: number;
  prediction: AnomalyLabel;
  anomaly_score: number;
}

export interface AnomalyModelInfo {
  algorithm: string;
  contamination: string | number;
  n_estimators?: number;
  features: string[];
}

export interface AnomalyModelResponse {
  total_observations: number;
  anomaly_count: number;
  normal_count: number;
  model_info?: AnomalyModelInfo;
  results: AnomalyModelResult[];
}

export interface AnomalyResultRow extends AnomalyObservation {
  PRES: number;
  TEMP: number;
  PSAL: number;
  prediction: AnomalyLabel;
  anomaly_score: number;
}

export interface AnomalyPredictionResponse {
  total_observations: number;
  anomaly_count: number;
  normal_count: number;
  anomaly_percentage: number;
  results: AnomalyResultRow[];
  capped: boolean;
  limit: number;
  batch_count: number;
}

export function hasEligibleAnomalyQc(presQc: unknown, tempQc: unknown, psalQc: unknown): boolean {
  return [presQc, tempQc, psalQc].every((flag) => flag === 1 || flag === 2);
}

export function parseAnomalyFilters(value: unknown):
  | { ok: true; filters: AnomalyObservationFilters }
  | { ok: false; error: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, error: "Choose valid anomaly filters." };
  }
  const input = value as Record<string, unknown>;
  const filters: AnomalyObservationFilters = { limit: 1000 };

  const floatId = input["floatId"];
  if (floatId !== undefined && floatId !== "") {
    if (typeof floatId !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(floatId.trim())) {
      return { ok: false, error: "Float ID contains unsupported characters." };
    }
    filters.floatId = floatId.trim();
  }

  const profileId = input["profileId"];
  if (profileId !== undefined && profileId !== "") {
    if (typeof profileId !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(profileId.trim())) {
      return { ok: false, error: "Profile ID contains unsupported characters." };
    }
    filters.profileId = profileId.trim();
  }

  const cycleNumber = input["cycleNumber"];
  if (cycleNumber !== undefined && cycleNumber !== "") {
    const parsed = typeof cycleNumber === "number" ? cycleNumber : Number(cycleNumber);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100000) {
      return { ok: false, error: "Cycle number must be a whole number from 0 to 100000." };
    }
    filters.cycleNumber = parsed;
  }

  for (const key of ["startDate", "endDate"] as const) {
    const raw = input[key];
    if (raw === undefined || raw === "") continue;
    if (typeof raw !== "string" || !isDateOnly(raw)) {
      return { ok: false, error: "Dates must use a valid YYYY-MM-DD value." };
    }
    filters[key] = raw;
  }
  if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
    return { ok: false, error: "Start date must be on or before end date." };
  }

  const bounds = [
    ["minLatitude", -90, 90],
    ["maxLatitude", -90, 90],
    ["minLongitude", -180, 180],
    ["maxLongitude", -180, 180],
  ] as const;
  for (const [key, min, max] of bounds) {
    const raw = input[key];
    if (raw === undefined || raw === "") continue;
    const parsed = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : Number.NaN;
    if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
      return { ok: false, error: `${key} must be between ${min} and ${max}.` };
    }
    filters[key] = parsed;
  }
  if (filters.minLatitude !== undefined && filters.maxLatitude !== undefined && filters.minLatitude > filters.maxLatitude) {
    return { ok: false, error: "Minimum latitude must not exceed maximum latitude." };
  }
  if (filters.minLongitude !== undefined && filters.maxLongitude !== undefined && filters.minLongitude > filters.maxLongitude) {
    return { ok: false, error: "Minimum longitude must not exceed maximum longitude." };
  }

  const limit = input["limit"] ?? 1000;
  if (typeof limit !== "number" || !ANOMALY_LIMITS.includes(limit as (typeof ANOMALY_LIMITS)[number])) {
    return { ok: false, error: "Observation limit must be 500, 1,000, 2,500 or 5,000." };
  }
  filters.limit = limit;
  return { ok: true, filters };
}

function isDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function resolvePredictUrl(configuredUrl: string | undefined): string | null {
  if (!configuredUrl?.trim()) return null;
  try {
    const url = new URL(configuredUrl.trim());
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) return null;
    const path = url.pathname.replace(/\/+$/, "");
    if (!path.endsWith("/predict")) url.pathname = `${path}/predict`;
    return url.toString();
  } catch {
    return null;
  }
}

export function normalizePrediction(value: unknown): AnomalyLabel | null {
  if (value === -1) return "Anomaly";
  if (value === 1) return "Normal";
  if (typeof value !== "string") return null;
  const label = value.trim().toLowerCase();
  if (["anomaly", "anomalous", "outlier"].includes(label)) return "Anomaly";
  if (["normal", "inlier"].includes(label)) return "Normal";
  return null;
}

export function parseAnomalyObservationBatch(value: unknown): { observations: AnomalyObservation[]; capped: boolean } {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("The ARGO data response was not usable.");
  const rows = (value as Record<string, unknown>)["observations"];
  const capped = (value as Record<string, unknown>)["capped"];
  if (!Array.isArray(rows) || typeof capped !== "boolean") throw new Error("The ARGO data response was not usable.");
  const observations: AnomalyObservation[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("The ARGO data response contained an invalid observation.");
    const item = row as Record<string, unknown>;
    const numericKeys = ["measurement_id", "cycle_number", "pressure", "temperature", "salinity"] as const;
    if (numericKeys.some((key) => typeof item[key] !== "number" || !Number.isFinite(item[key]))) {
      throw new Error("The ARGO data response contained an incomplete measurement.");
    }
    if (typeof item["profile_id"] !== "string" || typeof item["float_id"] !== "string") {
      throw new Error("The ARGO data response did not include profile provenance.");
    }
    const time = item["profile_time"];
    const latitude = item["latitude"];
    const longitude = item["longitude"];
    if (time !== null && typeof time !== "string") throw new Error("The ARGO data response contained an invalid profile date.");
    if (latitude !== null && (typeof latitude !== "number" || !Number.isFinite(latitude))) throw new Error("The ARGO data response contained invalid coordinates.");
    if (longitude !== null && (typeof longitude !== "number" || !Number.isFinite(longitude))) throw new Error("The ARGO data response contained invalid coordinates.");
    observations.push({
      measurement_id: item["measurement_id"] as number,
      profile_id: item["profile_id"],
      float_id: item["float_id"],
      cycle_number: item["cycle_number"] as number,
      profile_time: time,
      latitude,
      longitude,
      pressure: item["pressure"] as number,
      temperature: item["temperature"] as number,
      salinity: item["salinity"] as number,
    });
  }
  return { observations, capped };
}

export function parseAnomalyResponse(value: unknown, expectedCount: number): AnomalyModelResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("The anomaly service returned an unreadable response.");
  const input = value as Record<string, unknown>;
  const total = input["total_observations"];
  const anomalies = input["anomaly_count"];
  const normals = input["normal_count"];
  const rawResults = input["results"];
  const rawInfo = input["model_info"];
  let modelInfo: AnomalyModelInfo | undefined;
  if (rawInfo && typeof rawInfo === "object" && !Array.isArray(rawInfo)) {
    const info = rawInfo as Record<string, unknown>;
    if (typeof info["algorithm"] === "string" &&
      (typeof info["contamination"] === "string" || typeof info["contamination"] === "number") &&
      Array.isArray(info["features"]) && info["features"].every((feature) => typeof feature === "string")) {
      modelInfo = {
        algorithm: info["algorithm"],
        contamination: info["contamination"],
        ...(typeof info["n_estimators"] === "number" ? { n_estimators: info["n_estimators"] } : {}),
        features: info["features"] as string[],
      };
    }
  }
  if (
    !Number.isInteger(total) || !Number.isInteger(anomalies) || !Number.isInteger(normals) ||
    typeof total !== "number" || typeof anomalies !== "number" || typeof normals !== "number" ||
    total !== expectedCount || anomalies < 0 || normals < 0 || anomalies + normals !== total ||
    !Array.isArray(rawResults) || rawResults.length !== total
  ) {
    throw new Error("The anomaly service response did not match the submitted observations.");
  }

  const results: AnomalyModelResult[] = [];
  for (const raw of rawResults) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("The anomaly service returned an invalid result row.");
    const row = raw as Record<string, unknown>;
    const prediction = normalizePrediction(row["prediction"]);
    const pressure = row["PRES"];
    const temperature = row["TEMP"];
    const salinity = row["PSAL"];
    const score = row["anomaly_score"];
    if (
      !prediction || typeof pressure !== "number" || !Number.isFinite(pressure) ||
      typeof temperature !== "number" || !Number.isFinite(temperature) ||
      typeof salinity !== "number" || !Number.isFinite(salinity) ||
      typeof score !== "number" || !Number.isFinite(score)
    ) {
      throw new Error("The anomaly service returned a result with missing or unsupported values.");
    }
    results.push({ PRES: pressure, TEMP: temperature, PSAL: salinity, prediction, anomaly_score: score });
  }
  if (results.filter((result) => result.prediction === "Anomaly").length !== anomalies) {
    throw new Error("The anomaly service counts did not match its result rows.");
  }
  return { total_observations: total, anomaly_count: anomalies, normal_count: normals, model_info: modelInfo, results };
}

export function matchAnomalyResults(
  observations: AnomalyObservation[],
  response: AnomalyModelResponse,
): AnomalyResultRow[] {
  if (observations.length !== response.results.length) {
    throw new Error("The anomaly service response did not match the submitted observations.");
  }
  return observations.map((observation, index) => {
    const prediction = response.results[index];
    if (
      !prediction ||
      prediction.PRES !== observation.pressure ||
      prediction.TEMP !== observation.temperature ||
      prediction.PSAL !== observation.salinity
    ) {
      throw new Error("The anomaly service did not echo the submitted values in the original order.");
    }
    return { ...observation, ...prediction };
  });
}

export function parseAnomalyPredictionResponse(value: unknown): AnomalyPredictionResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("The prediction response could not be verified.");
  }
  const input = value as Record<string, unknown>;
  const total = input["total_observations"];
  const anomalies = input["anomaly_count"];
  const normals = input["normal_count"];
  const percentage = input["anomaly_percentage"];
  const results = input["results"];
  const capped = input["capped"];
  const limit = input["limit"];
  const batchCount = input["batch_count"];
  if (
    typeof total !== "number" || !Number.isInteger(total) || total < 0 ||
    typeof anomalies !== "number" || !Number.isInteger(anomalies) || anomalies < 0 ||
    typeof normals !== "number" || !Number.isInteger(normals) || normals < 0 || anomalies + normals !== total ||
    typeof percentage !== "number" || !Number.isFinite(percentage) ||
    typeof capped !== "boolean" || typeof limit !== "number" || !ANOMALY_LIMITS.includes(limit as (typeof ANOMALY_LIMITS)[number]) ||
    typeof batchCount !== "number" || !Number.isInteger(batchCount) || batchCount < 0 ||
    !Array.isArray(results) || results.length !== total
  ) {
    throw new Error("The prediction response could not be verified.");
  }
  const parsedRows: AnomalyResultRow[] = [];
  for (const raw of results) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("The prediction response contained an invalid observation.");
    }
    const row = raw as Record<string, unknown>;
    const numericKeys = ["measurement_id", "cycle_number", "pressure", "temperature", "salinity", "PRES", "TEMP", "PSAL", "anomaly_score"] as const;
    if (
      numericKeys.some((key) => typeof row[key] !== "number" || !Number.isFinite(row[key])) ||
      typeof row["profile_id"] !== "string" || typeof row["float_id"] !== "string" ||
      (row["profile_time"] !== null && typeof row["profile_time"] !== "string") ||
      (row["latitude"] !== null && (typeof row["latitude"] !== "number" || !Number.isFinite(row["latitude"]))) ||
      (row["longitude"] !== null && (typeof row["longitude"] !== "number" || !Number.isFinite(row["longitude"]))) ||
      (row["prediction"] !== "Anomaly" && row["prediction"] !== "Normal")
    ) {
      throw new Error("The prediction response contained an invalid observation.");
    }
    parsedRows.push({
      measurement_id: row["measurement_id"] as number,
      profile_id: row["profile_id"],
      float_id: row["float_id"],
      cycle_number: row["cycle_number"] as number,
      profile_time: row["profile_time"],
      latitude: row["latitude"],
      longitude: row["longitude"],
      pressure: row["pressure"] as number,
      temperature: row["temperature"] as number,
      salinity: row["salinity"] as number,
      data_mode: typeof row["data_mode"] === "string" ? row["data_mode"] : null,
      pres_qc: typeof row["pres_qc"] === "number" ? row["pres_qc"] : null,
      temp_qc: typeof row["temp_qc"] === "number" ? row["temp_qc"] : null,
      psal_qc: typeof row["psal_qc"] === "number" ? row["psal_qc"] : null,
      PRES: row["PRES"] as number,
      TEMP: row["TEMP"] as number,
      PSAL: row["PSAL"] as number,
      prediction: row["prediction"],
      anomaly_score: row["anomaly_score"] as number,
    });
  }
  const actualAnomalyCount = parsedRows.filter((row) => row.prediction === "Anomaly").length;
  const expectedPercentage = total === 0 ? 0 : (actualAnomalyCount / total) * 100;
  if (actualAnomalyCount !== anomalies || Math.abs(expectedPercentage - percentage) > 0.011) {
    throw new Error("The prediction summary did not match its result rows.");
  }
  return {
    total_observations: total,
    anomaly_count: anomalies,
    normal_count: normals,
    anomaly_percentage: percentage,
    results: parsedRows,
    capped,
    limit,
    batch_count: batchCount,
  };
}