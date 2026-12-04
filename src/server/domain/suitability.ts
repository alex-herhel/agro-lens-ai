import { MONTHS } from "../../constants.js";
import type {
  AgroClimate,
  CropProfile,
  CropResult,
  FactorResult,
  TrapezoidRange,
  SuitabilityInputs,
} from "../../types.js";

export function trapezoid(
  value: number,
  [absoluteMin, optimalMin, optimalMax, absoluteMax]: TrapezoidRange,
): number {
  if (value >= optimalMin && value <= optimalMax) {
    return 1;
  }
  if (value < optimalMin) {
    return Number.isFinite(absoluteMin) && value > absoluteMin
      ? (value - absoluteMin) / (optimalMin - absoluteMin)
      : 0;
  }
  return Number.isFinite(absoluteMax) && value < absoluteMax
    ? (absoluteMax - value) / (absoluteMax - optimalMax)
    : 0;
}

function classOf(score: number | null): CropResult["suitabilityClass"] {
  if (score === null) {
    return "unknown";
  }
  if (score >= 75) {
    return "S1 highly suitable";
  }
  if (score >= 50) {
    return "S2 moderately suitable";
  }
  if (score >= 25) {
    return "S3 marginally suitable";
  }
  return "N not suitable";
}

const monthIndex = (monthNumber: number, southern: boolean) =>
  (monthNumber - 1 + (southern ? 6 : 0)) % 12;

export function seasonLabel(
  months: readonly number[],
  southern: boolean,
): string {
  return `${MONTHS[monthIndex(months[0]!, southern)]}–${MONTHS[monthIndex(months.at(-1)!, southern)]}`;
}

export function seasonWaterBalance(
  climate: AgroClimate | null,
  months: readonly number[],
): number | null {
  if (!climate || climate.monthly.length !== 12) {
    return null;
  }
  let sum = 0;
  for (const monthNumber of months) {
    const monthClimate =
      climate.monthly[monthIndex(monthNumber, climate.southern)]!;
    if (
      !Number.isFinite(monthClimate.precip) ||
      !Number.isFinite(monthClimate.et0)
    ) {
      return null;
    }
    sum += monthClimate.precip - monthClimate.et0;
  }
  return Math.round(sum);
}

export function evaluateCrop(
  crop: CropProfile,
  { climate, soil }: SuitabilityInputs,
): CropResult {
  const gddValue = climate
    ? { 0: climate.gdd0, 5: climate.gdd5, 10: climate.gdd10 }[crop.gdd.base]
    : null;
  const createFactor = (
    key: string,
    label: string,
    value: number | null | undefined,
    unit: string,
    range?: TrapezoidRange,
  ): FactorResult | null => {
    if (!range) {
      return null;
    }
    const factorValue = value ?? null;
    return {
      key,
      label,
      value: factorValue,
      unit,
      score: factorValue === null ? null : trapezoid(factorValue, range),
    };
  };
  const factors = [
    createFactor(
      "gdd",
      `Heat sum (GDD base ${crop.gdd.base} °C)`,
      gddValue,
      "°C·d",
      crop.gdd.range,
    ),
    createFactor(
      "frost_free",
      "Frost-free period",
      climate?.frostFreeDays,
      "days",
      crop.frostFreeDays,
    ),
    createFactor(
      "winter_frost",
      "Severe frost days (≤ −20 °C)",
      climate?.severeFrostDays,
      "days/yr",
      crop.severeFrostDays,
    ),
    createFactor(
      "heat",
      "Hot days (≥ 30 °C)",
      climate?.hotDays,
      "days/yr",
      crop.hotDays,
    ),
    createFactor(
      "water",
      `Season water balance (${seasonLabel(crop.water.months, climate?.southern ?? false)}, rain − ET0)`,
      seasonWaterBalance(climate, crop.water.months),
      "mm",
      crop.water.range,
    ),
    createFactor("ph", "Topsoil pH", soil?.phh2o, "pH", crop.ph),
    createFactor("clay", "Clay content", soil?.clay, "%", crop.clay),
    createFactor("sand", "Sand content", soil?.sand, "%", crop.sand),
    createFactor("soc", "Soil organic carbon", soil?.soc, "g/kg", crop.soc),
  ].filter((factor): factor is FactorResult => factor !== null);

  const scored = factors.filter(
    (factor) => factor.score !== null,
  ) as (FactorResult & {
    score: number;
  })[];
  const score =
    scored.length === 0
      ? null
      : Math.round(
          100 *
            Math.sqrt(
              Math.min(...scored.map((factor) => factor.score)) *
                (scored.reduce((total, factor) => total + factor.score, 0) /
                  scored.length),
            ),
        );
  return {
    crop,
    score,
    suitabilityClass: classOf(score),
    factors,
    limiting: scored
      .filter((factor) => factor.score < 0.75)
      .sort((left, right) => left.score - right.score),
    scoredFactorCount: scored.length,
  };
}

export function usdaTexture(
  clayPercent: number,
  siltPercent: number,
  sandPercent: number,
): string {
  const total = clayPercent + siltPercent + sandPercent;
  if (total <= 0) {
    return "unknown";
  }
  const clay = (clayPercent / total) * 100;
  const silt = (siltPercent / total) * 100;
  const sand = (sandPercent / total) * 100;
  if (silt + 1.5 * clay < 15) {
    return "sand";
  }
  if (silt + 2 * clay < 30) {
    return "loamy sand";
  }
  if ((clay >= 7 && clay < 20 && sand > 52) || (clay < 7 && silt < 50)) {
    return "sandy loam";
  }
  if (clay >= 7 && clay < 27 && silt >= 28 && silt < 50 && sand <= 52) {
    return "loam";
  }
  if (silt >= 80 && clay < 12) {
    return "silt";
  }
  if (
    (silt >= 50 && clay >= 12 && clay < 27) ||
    (silt >= 50 && silt < 80 && clay < 12)
  ) {
    return "silt loam";
  }
  if (clay >= 20 && clay < 35 && silt < 28 && sand > 45) {
    return "sandy clay loam";
  }
  if (clay >= 27 && clay < 40 && sand > 20 && sand <= 45) {
    return "clay loam";
  }
  if (clay >= 27 && clay < 40 && sand <= 20) {
    return "silty clay loam";
  }
  if (clay >= 35 && sand > 45) {
    return "sandy clay";
  }
  if (clay >= 40 && silt >= 40) {
    return "silty clay";
  }
  if (clay >= 40) {
    return "clay";
  }
  return "loam";
}
