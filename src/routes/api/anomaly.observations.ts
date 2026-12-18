import { createFileRoute } from "@tanstack/react-router";
import { parseAnomalyFilters } from "@/lib/floatchat/anomaly";

export const Route = createFileRoute("/api/anomaly/observations")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return new Response(JSON.stringify({ error: "Request body must be valid JSON." }), {
            status: 400,
            headers: { "content-type": "application/json" },
          });
        }
        const parsed = parseAnomalyFilters(body);
        if (!parsed.ok) {
          return new Response(JSON.stringify({ error: parsed.error }), {
            status: 400,
            headers: { "content-type": "application/json" },
          });
        }
        const { json, getAnomalyObservations } = await import("@/server/floatchat/data.server");
        try {
          return json(await getAnomalyObservations(parsed.filters));
        } catch {
          return json({ error: "Could not load real ARGO observations for these filters." }, 500);
        }
      },
    },
  },
});