import { describe, expect, it } from "vitest";
import { normalizePrediction, parseAnomalyFilters, parseAnomalyObservationBatch, parseAnomalyResponse, resolvePredictUrl } from "@/lib/floatchat/anomaly";

describe("anomaly service boundaries", () => {
  it("accepts bounded numeric and date filters without inventing defaults for them", () => {
    const parsed = parseAnomalyFilters({ floatId: "2903456", cycleNumber: "4", startDate: "2026-01-01", minLatitude: "-10", maxLatitude: "10", limit: 500 });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.filters.floatId).toBe("2903456");
      expect(parsed.filters.cycleNumber).toBe(4);
      expect(parsed.filters.minLatitude).toBe(-10);
      expect(parsed.filters.limit).toBe(500);
    }
  });

  it("rejects reversed bounds, invalid dates, and limits above the configured cap", () => {
    expect(parseAnomalyFilters({ minLongitude: 90, maxLongitude: 10 }).ok).toBe(false);
    expect(parseAnomalyFilters({ startDate: "2026-02-30" }).ok).toBe(false);
    expect(parseAnomalyFilters({ limit: 5001 }).ok).toBe(false);
  });

  it("maps only unambiguous Isolation Forest labels", () => {
    expect(normalizePrediction(-1)).toBe("Anomaly");
    expect(normalizePrediction(1)).toBe("Normal");
    expect(normalizePrediction("outlier")).toBe("Anomaly");
    expect(normalizePrediction(0)).toBeNull();
  });

  it("uses the configured /predict endpoint and does not invent a default destination", () => {
    expect(resolvePredictUrl(undefined)).toBeNull();
    expect(resolvePredictUrl("https://argo-model.example/api")).toBe("https://argo-model.example/api/predict");
    expect(resolvePredictUrl("https://argo-model.example/predict")).toBe("https://argo-model.example/predict");
  });

  it("rejects unusable data or model responses rather than showing fabricated results", () => {
    expect(() => parseAnomalyObservationBatch({ observations: [{}], capped: false })).toThrow();
    expect(() => parseAnomalyResponse({ total_observations: 1, anomaly_count: 0, normal_count: 1, results: [] }, 1)).toThrow();
  });
});