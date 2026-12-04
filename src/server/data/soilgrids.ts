import { DEPTHS, SOIL_PROPERTIES } from "../../constants.js";
import { SoilResponseSchema } from "../../schemas.js";
import type { SafeFetch, SoilProperty, Topsoil } from "../../types.js";

const roundTo = (value: number, step: number) =>
  Math.round(value / step) * step;

export async function fetchTopsoil(
  safeFetch: SafeFetch,
  lat: number,
  lon: number,
): Promise<Topsoil> {
  const url = new URL("https://rest.isric.org/soilgrids/v2.0/properties/query");
  url.searchParams.set("lat", roundTo(lat, 0.01).toFixed(2));
  url.searchParams.set("lon", roundTo(lon, 0.01).toFixed(2));
  for (const property of SOIL_PROPERTIES) {
    url.searchParams.append("property", property);
  }
  for (const depth of DEPTHS) {
    url.searchParams.append("depth", depth.label);
  }
  url.searchParams.set("value", "mean");

  const data = await safeFetch(url.toString(), {
    schema: SoilResponseSchema,
    ttlSeconds: 90 * 24 * 3600,
    timeoutMs: 30_000,
  });

  const topsoil = Object.fromEntries(
    SOIL_PROPERTIES.map((property) => [property, null]),
  ) as Topsoil;
  for (const layer of data.properties.layers) {
    if (!(SOIL_PROPERTIES as readonly string[]).includes(layer.name)) {
      continue;
    }
    let sum = 0;
    let totalWeight = 0;
    for (const depth of DEPTHS) {
      const value = layer.depths.find((entry) => entry.label === depth.label)
        ?.values.mean;
      if (value == null) {
        continue;
      }
      sum += (value / layer.unit_measure.d_factor) * depth.weight;
      totalWeight += depth.weight;
    }
    topsoil[layer.name as SoilProperty] = totalWeight
      ? Math.round((sum / totalWeight) * 100) / 100
      : null;
  }
  return topsoil;
}
