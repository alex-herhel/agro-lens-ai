import { test } from "node:test";
import assert from "node:assert/strict";
import { computeAgroClimate } from "./agroclimate.js";
import {
  trapezoid,
  evaluateCrop,
  seasonWaterBalance,
  seasonLabel,
  usdaTexture,
} from "./suitability.js";
import { CROPS } from "../../constants.js";
import type { AgroClimate } from "../../types.js";

test("trapezoid membership", () => {
  const range = [0, 10, 20, 30] as const;
  assert.equal(trapezoid(15, range), 1);
  assert.equal(trapezoid(5, range), 0.5);
  assert.equal(trapezoid(25, range), 0.5);
  assert.equal(trapezoid(-1, range), 0);
  assert.equal(trapezoid(100, [-Infinity, -Infinity, 5, 15]), 0);
  assert.equal(trapezoid(-100, [-Infinity, -Infinity, 5, 15]), 1);
});

const months = (precipitation: number, evapotranspiration: number) =>
  (
    [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ] as const
  ).map((month) => ({
    month,
    precip: precipitation,
    et0: evapotranspiration,
    tmean: 10,
  }));
const climate = (overrides: Partial<AgroClimate> = {}): AgroClimate => ({
  years: 5,
  southern: false,
  meanTemperature: 12,
  precip: 650,
  et0: 900,
  waterBalance: -250,
  gdd0: 4500,
  gdd5: 2900,
  gdd10: 1700,
  hotDays: 20,
  severeFrostDays: 0,
  frostFreeDays: 180,
  lastSpringFrostDayOfYear: 100,
  firstAutumnFrostDayOfYear: 281,
  monthly: months(60, 70),
  ...overrides,
});
const soil = {
  phh2o: 6.5,
  soc: 15,
  clay: 25,
  sand: 35,
  silt: 40,
  cec: 18,
  nitrogen: 1.5,
  bdod: 1.4,
};

test("suitability: ideal conditions score 100, severe winters hurt winter crops", () => {
  const wheat = CROPS.find((crop) => crop.id === "winter_wheat")!;
  const rape = CROPS.find((crop) => crop.id === "winter_rapeseed")!;
  const ideal = evaluateCrop(wheat, { climate: climate(), soil });
  assert.equal(ideal.score, 100);
  assert.equal(ideal.suitabilityClass, "S1 highly suitable");

  const cold = climate({ severeFrostDays: 8 });
  const wheatResult = evaluateCrop(wheat, { climate: cold, soil });
  const rapeResult = evaluateCrop(rape, { climate: cold, soil });
  assert.ok(
    rapeResult.score! < wheatResult.score!,
    `rapeseed ${rapeResult.score} vs wheat ${wheatResult.score}`,
  );
  assert.equal(rapeResult.limiting[0]!.key, "winter_frost");
});

test("suitability: a dry growing season limits rain-fed crops even with decent annual rain", () => {
  const soy = CROPS.find((crop) => crop.id === "soybean")!;
  const monthly = months(50, 50).map((monthClimate, monthIndex) =>
    monthIndex >= 4 && monthIndex <= 8
      ? { ...monthClimate, precip: 40, et0: 120 }
      : { ...monthClimate, precip: 70, et0: 20 },
  );
  const dry = climate({ monthly });
  assert.equal(seasonWaterBalance(dry, soy.water.months), -400);
  const result = evaluateCrop(soy, { climate: dry, soil });
  assert.ok(result.score! < 75, `score ${result.score}`);
  assert.equal(result.limiting[0]!.key, "water");
  assert.equal(
    seasonWaterBalance(climate({ monthly, southern: true }), soy.water.months),
    250,
  );
  assert.equal(seasonLabel(soy.water.months, true), "Nov–Mar");
  assert.equal(
    seasonWaterBalance(climate({ monthly: [] }), soy.water.months),
    null,
  );
});

test("suitability: missing sources are not scored, not guessed", () => {
  const maize = CROPS.find((crop) => crop.id === "maize")!;
  const result = evaluateCrop(maize, {
    climate: climate(),
    soil: null,
  });
  assert.ok(
    result.factors
      .filter((factor) => factor.key === "ph" || factor.key === "clay")
      .every((factor) => factor.score === null && factor.value === null),
  );
  assert.equal(result.scoredFactorCount, 4);
  assert.equal(evaluateCrop(maize, { climate: null, soil: null }).score, null);
});

test("USDA texture classes", () => {
  assert.equal(usdaTexture(24, 36, 40), "loam");
  assert.equal(usdaTexture(3, 5, 92), "sand");
  assert.equal(usdaTexture(55, 20, 25), "clay");
  assert.equal(usdaTexture(15, 65, 20), "silt loam");
  assert.equal(usdaTexture(10, 20, 70), "sandy loam");
});

function synthetic(years: number[]) {
  const daily = {
    time: [] as string[],
    temperature_2m_max: [] as number[],
    temperature_2m_min: [] as number[],
    temperature_2m_mean: [] as number[],
    precipitation_sum: [] as number[],
    et0_fao_evapotranspiration: [] as number[],
  };
  for (const year of years) {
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
      daily.precipitation_sum.push(2);
      daily.et0_fao_evapotranspiration.push(3);
    }
  }
  return daily;
}

test("annual totals and water balance", () => {
  const result = computeAgroClimate(synthetic([2023, 2025]), 38);
  assert.equal(result.years, 2);
  assert.equal(result.precip, 730);
  assert.equal(result.et0, 1095);
  assert.equal(result.waterBalance, -365);
  assert.ok(
    Math.abs(result.meanTemperature - 12) < 0.3,
    `meanTemperature ${result.meanTemperature}`,
  );
});

test("growing degree days are ordered and plausible", () => {
  const result = computeAgroClimate(synthetic([2023]), 38);
  assert.ok(
    result.gdd0 > result.gdd5 && result.gdd5 > result.gdd10 && result.gdd10 > 0,
  );
  assert.ok(result.gdd0 > 4000 && result.gdd0 < 5000, `gdd0 ${result.gdd0}`);
});

test("frost-free season in the northern hemisphere, none reported in the southern", () => {
  const northern = computeAgroClimate(synthetic([2023]), 38);
  assert.ok(
    northern.frostFreeDays! > 150 && northern.frostFreeDays! < 260,
    `ffd ${northern.frostFreeDays}`,
  );
  const southern = computeAgroClimate(synthetic([2023]), -30);
  assert.equal(southern.frostFreeDays, null);
});

test("monthly climatology has 12 months, July warmest", () => {
  const result = computeAgroClimate(synthetic([2023, 2024]), 38);
  assert.equal(result.monthly.length, 12);
  const warmest = result.monthly.reduce((warmestSoFar, candidate) =>
    candidate.tmean > warmestSoFar.tmean ? candidate : warmestSoFar,
  );
  assert.equal(warmest.month, "Jul");
  assert.ok(Math.abs(result.monthly[0]!.precip - 62) < 0.6);
});
