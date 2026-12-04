import { CLIMATE_YEARS } from "../../constants.js";
import { ArchiveResponseSchema } from "../../schemas.js";
import type { SafeFetch } from "../../types.js";

function climatePeriod(now: Date) {
  const end = now.getUTCFullYear() - 1;
  return { startYear: end - CLIMATE_YEARS + 1, endYear: end };
}

export const roundCoordinate = (value: number) => Math.round(value * 20) / 20;

export async function fetchDailyArchive(
  safeFetch: SafeFetch,
  lat: number,
  lon: number,
  now = new Date(),
) {
  const { startYear, endYear } = climatePeriod(now);
  const url = new URL("https://archive-api.open-meteo.com/v1/archive");
  url.searchParams.set("latitude", roundCoordinate(lat).toFixed(2));
  url.searchParams.set("longitude", roundCoordinate(lon).toFixed(2));
  url.searchParams.set("start_date", `${startYear}-01-01`);
  url.searchParams.set("end_date", `${endYear}-12-31`);
  url.searchParams.set(
    "daily",
    "temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,et0_fao_evapotranspiration",
  );
  url.searchParams.set("timezone", "auto");
  const data = await safeFetch(url.toString(), {
    schema: ArchiveResponseSchema,
    ttlSeconds: 30 * 24 * 3600,
  });
  return { data, startYear, endYear };
}
