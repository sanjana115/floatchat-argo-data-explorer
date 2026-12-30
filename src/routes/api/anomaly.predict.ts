import { createFileRoute } from "@tanstack/react-router";
import {
  matchAnomalyResults,
  parseAnomalyFilters,
  parseAnomalyResponse,
  resolvePredictUrl,
} from "@/lib/floatchat/anomaly";

export const Route = createFileRoute("/api/anomaly/predict")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
        }

        const parsed = parseAnomalyFilters(body);
        if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

        const predictUrl = resolvePredictUrl(process.env["ANOMALY_API_URL"]);
        if (!predictUrl) {
          return Response.json(
            { error: "The Isolation Forest service URL is not configured. Set ANOMALY_API_URL in the server environment." },
            { status: 503 },
          );
        }

        try {
          const { getAnomalyObservations } = await import("@/server/floatchat/data.server");
          const batch = await getAnomalyObservations(parsed.filters);
          if (batch.observations.length === 0) {
            return Response.json({
              total_observations: 0,
              anomaly_count: 0,
              normal_count: 0,
              anomaly_percentage: 0,
              results: [],
              capped: false,
              limit: parsed.filters.limit,
              batch_count: 0,
              matching_profile_count: batch.matching_profile_count,
              matching_profile_modes: batch.matching_profile_modes,
              matching_float_profile_count: batch.matching_float_profile_count,
              matching_float_profile_modes: batch.matching_float_profile_modes,
              available_cycle_numbers: batch.available_cycle_numbers,
            });
          }

          const modelResponse = await fetch(predictUrl, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              observations: batch.observations.map((row) => ({
                PRES: row.pressure,
                TEMP: row.temperature,
                PSAL: row.salinity,
              })),
            }),
            signal: AbortSignal.timeout(120_000),
          });
          const modelBody = await modelResponse.json().catch(() => null);
          if (!modelResponse.ok || !modelBody || typeof modelBody !== "object" || "error" in modelBody) {
            return Response.json(
              { error: "The Isolation Forest service could not complete this analysis." },
              { status: 502 },
            );
          }

          const parsedModel = parseAnomalyResponse(modelBody, batch.observations.length);
          const results = matchAnomalyResults(batch.observations, parsedModel);
          const anomalyCount = results.filter((row) => row.prediction === "Anomaly").length;
          const total = results.length;
          return Response.json({
            total_observations: total,
            anomaly_count: anomalyCount,
            normal_count: total - anomalyCount,
            model_info: parsedModel.model_info,
            anomaly_percentage: total ? (anomalyCount / total) * 100 : 0,
            results,
            capped: batch.capped,
            limit: batch.limit,
            batch_count: total ? 1 : 0,
            matching_profile_count: batch.matching_profile_count,
            matching_profile_modes: batch.matching_profile_modes,
              matching_float_profile_count: batch.matching_float_profile_count,
              matching_float_profile_modes: batch.matching_float_profile_modes,
              available_cycle_numbers: batch.available_cycle_numbers,
          });
        } catch (error) {
          console.error("[Anomaly] Prediction failed:", error);
          return Response.json(
            { error: error instanceof Error ? error.message : "Anomaly analysis failed." },
            { status: 500 },
          );
        }
      },
    },
  },
});
