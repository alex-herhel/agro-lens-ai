import { createHash } from "node:crypto";
import {
  ChartSpecSchema,
  LocationInputShape,
  SuitabilityInputShape,
} from "../../schemas.js";
import { fetchDailyArchive, roundCoordinate } from "../data/open-meteo.js";
import { fetchTopsoil } from "../data/soilgrids.js";
import { computeAgroClimate, dayOfYearToLabel } from "../domain/agroclimate.js";
import { evaluateCrop, usdaTexture } from "../domain/suitability.js";
import {
  CROPS,
  DISCLAIMER,
  FACTOR_LABELS,
  TOOL_NAMES,
} from "../../constants.js";
import type {
  AgroTool,
  CropResult,
  SuitabilityInputs,
  ToolDependencies,
  ToolName,
} from "../../types.js";

async function loadClimate(
  dependencies: ToolDependencies,
  lat: number,
  lon: number,
) {
  const { data, startYear, endYear } = await fetchDailyArchive(
    dependencies.safeFetch,
    lat,
    lon,
    dependencies.now?.() ?? new Date(),
  );
  return {
    climate: computeAgroClimate(data.daily, lat),
    elevation: data.elevation ?? null,
    startYear,
    endYear,
  };
}

const formatLatitude = (latitude: number) =>
  `${Math.abs(latitude).toFixed(2)}°${latitude >= 0 ? "N" : "S"}`;
const formatLongitude = (longitude: number) =>
  `${Math.abs(longitude).toFixed(2)}°${longitude >= 0 ? "E" : "W"}`;
const formatLatLon = (latitude: number, longitude: number) =>
  `${formatLatitude(latitude)}, ${formatLongitude(longitude)}`;

const agroclimateTool: AgroTool<typeof LocationInputShape> = {
  name: "get_agroclimate",
  title: "Agro-climate indicators",
  description:
    "Multi-year agro-climatic indicators for a location (average of the last 5 complete years, ERA5 reanalysis via Open-Meteo): " +
    "mean annual temperature, precipitation, reference evapotranspiration (ET0), climatic water balance, " +
    "growing degree days (base 0, 5 and 10 °C), frost-free period, hot days (Tmax >= 30 °C) and severe frost days (Tmin <= -20 °C). " +
    "A monthly climate chart is shown to the user automatically. Use the centroid of the selected field or a place the user named.",
  inputShape: LocationInputShape,
  async run({ latitude, longitude }, dependencies) {
    const { climate, elevation, startYear, endYear } = await loadClimate(
      dependencies,
      latitude,
      longitude,
    );
    const lat = roundCoordinate(latitude);
    const lon = roundCoordinate(longitude);
    const period = `${startYear}–${endYear}`;

    const wettest = climate.monthly.reduce((wettestSoFar, candidate) =>
      candidate.precip > wettestSoFar.precip ? candidate : wettestSoFar,
    );
    const driest = climate.monthly.reduce((driestSoFar, candidate) =>
      candidate.precip < driestSoFar.precip ? candidate : driestSoFar,
    );
    const lines = [
      `Agro-climate near ${formatLatitude(lat)}, ${formatLongitude(lon)}${elevation != null ? ` (elevation ${Math.round(elevation)} m)` : ""}, ` +
        `average of ${climate.years} years ${period}, ERA5 reanalysis via Open-Meteo (~10–25 km grid):`,
      `- Mean annual temperature: ${climate.meanTemperature} °C`,
      `- Annual precipitation: ${climate.precip} mm; reference ET0: ${climate.et0} mm; climatic water balance (P − ET0): ${climate.waterBalance} mm`,
      `- Growing degree days per year: base 0 °C ${climate.gdd0}, base 5 °C ${climate.gdd5}, base 10 °C ${climate.gdd10}`,
      climate.frostFreeDays !== null
        ? `- Frost-free period: ~${climate.frostFreeDays} days (last spring frost ~${dayOfYearToLabel(climate.lastSpringFrostDayOfYear!)}, first autumn frost ~${dayOfYearToLabel(climate.firstAutumnFrostDayOfYear!)})`
        : "- Frost-free period: not computed for the southern hemisphere",
      `- Hot days (Tmax >= 30 °C): ${climate.hotDays} per year; severe frost days (Tmin <= -20 °C): ${climate.severeFrostDays} per year`,
      `- Wettest month: ${wettest.month} (${wettest.precip} mm); driest month: ${driest.month} (${driest.precip} mm)`,
    ];

    const id =
      "agroclimate-" +
      createHash("sha256")
        .update(`${lat},${lon},${period}`)
        .digest("hex")
        .slice(0, 12);
    const source = "ERA5 reanalysis via Open-Meteo.com (CC BY 4.0)";
    const monthAxis = { key: "month", label: "Month" };
    const charts = [
      ChartSpecSchema.parse({
        id: `${id}-water`,
        title: `Monthly water supply vs demand, ${period} average`,
        x: monthAxis,
        yUnit: "mm",
        series: [
          { key: "precip", label: "Precipitation", unit: "mm", mark: "bar" },
          { key: "et0", label: "Reference ET0", unit: "mm", mark: "bar" },
        ],
        data: climate.monthly.map((monthClimate) => ({
          month: monthClimate.month,
          precip: monthClimate.precip,
          et0: monthClimate.et0,
        })),
        source,
      }),
      ChartSpecSchema.parse({
        id: `${id}-temp`,
        title: `Monthly mean temperature, ${period} average`,
        x: monthAxis,
        yUnit: "°C",
        series: [
          { key: "tmean", label: "Mean temperature", unit: "°C", mark: "line" },
        ],
        data: climate.monthly.map((monthClimate) => ({
          month: monthClimate.month,
          tmean: monthClimate.tmean,
        })),
        source,
      }),
    ];

    return { summary: lines.join("\n"), charts };
  },
};

const formatNumber = (value: number | null, digits = 1, unit = "") =>
  value === null ? "no data" : `${value.toFixed(digits)}${unit}`;

const soilTool: AgroTool<typeof LocationInputShape> = {
  name: "get_soil",
  title: "Topsoil properties",
  description:
    "Topsoil properties (0–30 cm, depth-weighted) at the area centroid from SoilGrids 2.0 (ISRIC, 250 m modelled maps): " +
    "pH, soil organic carbon, clay/silt/sand and USDA texture class, cation exchange capacity, total nitrogen, bulk density. " +
    "A texture chart is shown to the user automatically.",
  inputShape: LocationInputShape,
  async run({ latitude, longitude }, dependencies) {
    const soil = await fetchTopsoil(
      dependencies.safeFetch,
      latitude,
      longitude,
    );
    if (soil.phh2o === null && soil.clay === null && soil.soc === null) {
      return {
        summary: `SoilGrids has no soil data at ${formatLatLon(latitude, longitude)} (likely water, urban area or outside the mapped extent).`,
        charts: [],
      };
    }
    const texture =
      soil.clay !== null && soil.silt !== null && soil.sand !== null
        ? usdaTexture(soil.clay, soil.silt, soil.sand)
        : "unknown";
    const lines = [
      `Topsoil 0–30 cm near ${formatLatLon(latitude, longitude)}, SoilGrids 2.0 (ISRIC) modelled estimates, sampled at the area centroid (~1 km precision):`,
      `- pH (H2O): ${formatNumber(soil.phh2o)}`,
      `- Soil organic carbon: ${formatNumber(soil.soc, 1, " g/kg")}${soil.soc !== null ? ` (≈ ${((soil.soc * 1.72) / 10).toFixed(1)}% organic matter)` : ""}`,
      `- Texture: clay ${formatNumber(soil.clay, 0, "%")}, silt ${formatNumber(soil.silt, 0, "%")}, sand ${formatNumber(soil.sand, 0, "%")} → USDA class: ${texture}`,
      `- Cation exchange capacity: ${formatNumber(soil.cec, 1, " cmol(c)/kg")}`,
      `- Total nitrogen: ${formatNumber(soil.nitrogen, 2, " g/kg")}`,
      `- Bulk density: ${formatNumber(soil.bdod, 2, " kg/dm³")}`,
      "These are modelled values with considerable uncertainty at field scale; a laboratory soil test is needed for fertilizer or liming decisions.",
    ];
    const charts =
      soil.clay !== null && soil.silt !== null && soil.sand !== null
        ? [
            ChartSpecSchema.parse({
              id:
                "soil-" +
                createHash("sha256")
                  .update(`${latitude.toFixed(2)},${longitude.toFixed(2)}`)
                  .digest("hex")
                  .slice(0, 12),
              title: `Topsoil texture (0–30 cm): ${texture}`,
              x: { key: "fraction", label: "Fraction" },
              yUnit: "%",
              series: [
                { key: "share", label: "Share", unit: "%", mark: "bar" },
              ],
              data: [
                { fraction: "Clay", share: Math.round(soil.clay) },
                { fraction: "Silt", share: Math.round(soil.silt) },
                { fraction: "Sand", share: Math.round(soil.sand) },
              ],
              source: "SoilGrids 2.0, ISRIC (CC BY 4.0)",
            }),
          ]
        : [];
    return { summary: lines.join("\n"), charts };
  },
};

async function gatherInputs(
  dependencies: ToolDependencies,
  lat: number,
  lon: number,
) {
  const [climate, soil] = await Promise.allSettled([
    loadClimate(dependencies, lat, lon),
    fetchTopsoil(dependencies.safeFetch, lat, lon),
  ]);
  const inputs: SuitabilityInputs = {
    climate: climate.status === "fulfilled" ? climate.value.climate : null,
    soil: soil.status === "fulfilled" ? soil.value : null,
  };
  const missing = [!inputs.climate && "climate", !inputs.soil && "soil"].filter(
    Boolean,
  ) as string[];
  return { inputs, missing };
}

const formatValue = (value: number | null, unit: string) =>
  value === null ? "no data" : `${Math.round(value * 10) / 10} ${unit}`;

function cropLines(cropResult: CropResult): string[] {
  return [
    `${cropResult.crop.name}: ${cropResult.score ?? "–"}/100, ${cropResult.suitabilityClass} (${cropResult.scoredFactorCount} factors with data)`,
    ...cropResult.factors.map(
      (factor) =>
        `- ${factor.label}: ${formatValue(factor.value, factor.unit)} → ${factor.score === null ? "not scored" : `${Math.round(factor.score * 100)}/100`}`,
    ),
    cropResult.limiting.length
      ? `Limiting factors: ${cropResult.limiting.map((factor) => factor.label).join(", ")}`
      : "No significant limiting factors.",
  ];
}

const suitabilityTool: AgroTool<typeof SuitabilityInputShape> = {
  name: "score_suitability",
  title: "Crop suitability score",
  description:
    `Screens the area's suitability for field crops (${CROPS.map((cropProfile) => cropProfile.name).join(", ")}) by combining climate (heat sum, frost, heat, ` +
    "season water balance = rain minus reference evapotranspiration over the crop's growing months) and topsoil (pH, texture, organic carbon) into a 0–100 score with FAO-style classes (S1/S2/S3/N) and limiting factors. " +
    "Give a crop for a detailed factor breakdown, or omit it to rank all crops. Fetches its own data; a chart is shown to the user.",
  inputShape: SuitabilityInputShape,
  async run({ latitude, longitude, crop }, dependencies) {
    const { inputs, missing } = await gatherInputs(
      dependencies,
      latitude,
      longitude,
    );
    const headerLine = `Crop suitability near ${formatLatLon(latitude, longitude)}.`;
    const missingLine = missing.length
      ? `Missing data sources (not scored): ${missing.join(", ")}.`
      : "";
    const id =
      "suit-" +
      createHash("sha256")
        .update(
          `${latitude.toFixed(3)},${longitude.toFixed(3)},${crop ?? "all"}`,
        )
        .digest("hex")
        .slice(0, 12);
    const source =
      "AgroLens screening model; data: Open-Meteo (ERA5), SoilGrids";

    if (crop) {
      const cropResult = evaluateCrop(
        CROPS.find((cropProfile) => cropProfile.id === crop)!,
        inputs,
      );
      const chart = ChartSpecSchema.parse({
        id,
        title: `${cropResult.crop.name}: factor scores (overall ${cropResult.score ?? "–"}/100)`,
        x: { key: "factor", label: "Factor" },
        yUnit: "score",
        series: [
          { key: "score", label: "Factor score", unit: "/100", mark: "bar" },
        ],
        data: cropResult.factors.map((factor) => ({
          factor: FACTOR_LABELS[factor.key] ?? factor.key,
          score: factor.score === null ? null : Math.round(factor.score * 100),
        })),
        source,
      });
      return {
        summary: [headerLine, ...cropLines(cropResult), missingLine, DISCLAIMER]
          .filter(Boolean)
          .join("\n"),
        charts: [chart],
      };
    }

    const ranked = CROPS.map((cropProfile) =>
      evaluateCrop(cropProfile, inputs),
    ).sort((left, right) => (right.score ?? -1) - (left.score ?? -1));
    const lines = [
      headerLine,
      "Ranking:",
      ...ranked.map(
        (cropResult, rank) =>
          `${rank + 1}. ${cropResult.crop.name}: ${cropResult.score ?? "–"}/100, ${cropResult.suitabilityClass}` +
          (cropResult.limiting.length
            ? `; limited by ${cropResult.limiting
                .slice(0, 3)
                .map(
                  (factor) =>
                    `${factor.label} (${formatValue(factor.value, factor.unit)})`,
                )
                .join(", ")}`
            : ""),
      ),
      missingLine,
      DISCLAIMER,
    ];
    const chart = ChartSpecSchema.parse({
      id,
      title: "Crop suitability ranking (0–100)",
      x: { key: "crop", label: "Crop" },
      yUnit: "score",
      series: [
        { key: "score", label: "Suitability score", unit: "/100", mark: "bar" },
      ],
      data: ranked.map((cropResult) => ({
        crop: cropResult.crop.name.replace(" (grain)", ""),
        score: cropResult.score,
      })),
      source,
    });
    return { summary: lines.filter(Boolean).join("\n"), charts: [chart] };
  },
};

export const TOOLS: readonly AgroTool<any>[] = [
  agroclimateTool,
  soilTool,
  suitabilityTool,
];

export const isAllowedTool = (name: string): name is ToolName =>
  (TOOL_NAMES as readonly string[]).includes(name);
