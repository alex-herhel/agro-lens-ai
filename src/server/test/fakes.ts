import type {
  LLMEvent,
  LLMProvider,
  SessionStart,
  ToolResultForModel,
} from "../../types.js";

function fakeArchiveBody() {
  const daily = {
    time: [] as string[],
    temperature_2m_max: [] as number[],
    temperature_2m_min: [] as number[],
    temperature_2m_mean: [] as number[],
    precipitation_sum: [] as number[],
    et0_fao_evapotranspiration: [] as number[],
  };
  for (const year of [2024, 2025]) {
    for (
      let timestamp = Date.UTC(year, 0, 1);
      timestamp < Date.UTC(year + 1, 0, 1);
      timestamp += 86_400_000
    ) {
      const dayOfYear = Math.floor(
        (timestamp - Date.UTC(year, 0, 1)) / 86_400_000,
      );
      const mean = 12 - 15 * Math.cos((2 * Math.PI * (dayOfYear - 15)) / 365);
      daily.time.push(new Date(timestamp).toISOString().slice(0, 10));
      daily.temperature_2m_mean.push(mean);
      daily.temperature_2m_max.push(mean + 6);
      daily.temperature_2m_min.push(mean - 6);
      daily.precipitation_sum.push(1.5);
      daily.et0_fao_evapotranspiration.push(3);
    }
  }
  return { latitude: 38.4, longitude: -98.3, elevation: 520, daily };
}

function fakeSoilBody() {
  const layer = (name: string, divisionFactor: number, values: number[]) => ({
    name,
    unit_measure: { d_factor: divisionFactor, target_units: "-" },
    depths: ["0-5cm", "5-15cm", "15-30cm"].map((label, depthIndex) => ({
      label,
      values: { mean: values[depthIndex] },
    })),
  });
  return {
    type: "Feature",
    properties: {
      layers: [
        layer("phh2o", 10, [62, 63, 65]),
        layer("soc", 10, [200, 120, 90]),
        layer("clay", 10, [240, 245, 260]),
        layer("sand", 10, [400, 395, 380]),
        layer("silt", 10, [360, 360, 360]),
        layer("cec", 10, [160, 155, 170]),
        layer("nitrogen", 100, [250, 110, 80]),
        layer("bdod", 100, [140, 160, 165]),
      ],
    },
  };
}

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

export function fakeFetch(calls: string[] = []): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    calls.push(url.toString());
    switch (url.hostname) {
      case "archive-api.open-meteo.com":
        return json(fakeArchiveBody());
      case "rest.isric.org":
        return json(fakeSoilBody());
      default:
        return new Response("not found", { status: 404 });
    }
  }) as typeof fetch;
}

export function scriptedProvider(turns: LLMEvent[][]) {
  const seen = {
    start: undefined as SessionStart | undefined,
    toolResults: [] as ToolResultForModel[][],
  };
  const provider: LLMProvider = {
    start(request) {
      seen.start = request;
      let turnIndex = 0;
      return {
        async *turn() {
          for (const event of turns[turnIndex++] ?? [
            { type: "done", stopReason: "end" } as LLMEvent,
          ]) {
            yield event;
          }
        },
        addToolResults(results) {
          seen.toolResults.push(results);
        },
      };
    },
  };
  return { provider, seen };
}
