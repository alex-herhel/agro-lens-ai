import { MONTHS } from "../../constants.js";
import type { AgroClimate, ArchiveResponse } from "../../types.js";

const average = (values: number[]) =>
  values.length
    ? values.reduce((total, value) => total + value, 0) / values.length
    : NaN;
const round = (value: number, digits = 0) =>
  Math.round(value * 10 ** digits) / 10 ** digits;

function dayOfYear(date: string) {
  const parsedDate = new Date(`${date}T00:00:00Z`);
  return (
    Math.floor(
      (parsedDate.getTime() - Date.UTC(parsedDate.getUTCFullYear(), 0, 1)) /
        86_400_000,
    ) + 1
  );
}

export function computeAgroClimate(
  daily: ArchiveResponse["daily"],
  latitude: number,
): AgroClimate {
  type YearAccumulator = {
    temperatures: number[];
    precipitation: number;
    evapotranspiration: number;
    heatSumAbove0: number;
    heatSumAbove5: number;
    heatSumAbove10: number;
    hot: number;
    severe: number;
    lastSpring: number | null;
    firstAutumn: number | null;
  };
  const years = new Map<number, YearAccumulator>();
  const monthly = MONTHS.map(() => ({
    precipitation: [] as number[],
    evapotranspiration: [] as number[],
    temperatures: [] as number[],
  }));
  const monthYearSums = new Map<
    string,
    { precipitation: number; evapotranspiration: number }
  >();

  daily.time.forEach((date, dayIndex) => {
    const year = Number(date.slice(0, 4));
    const month = Number(date.slice(5, 7)) - 1;
    const maxTemperature = daily.temperature_2m_max[dayIndex];
    const minTemperature = daily.temperature_2m_min[dayIndex];
    const meanTemperature = daily.temperature_2m_mean[dayIndex];
    const precipitation = daily.precipitation_sum[dayIndex] ?? 0;
    const evapotranspiration = daily.et0_fao_evapotranspiration[dayIndex] ?? 0;

    let yearAccumulator = years.get(year);
    if (!yearAccumulator) {
      yearAccumulator = {
        temperatures: [],
        precipitation: 0,
        evapotranspiration: 0,
        heatSumAbove0: 0,
        heatSumAbove5: 0,
        heatSumAbove10: 0,
        hot: 0,
        severe: 0,
        lastSpring: null,
        firstAutumn: null,
      };
      years.set(year, yearAccumulator);
    }
    yearAccumulator.precipitation += precipitation;
    yearAccumulator.evapotranspiration += evapotranspiration;
    if (meanTemperature != null) {
      yearAccumulator.temperatures.push(meanTemperature);
      yearAccumulator.heatSumAbove0 += Math.max(0, meanTemperature);
      yearAccumulator.heatSumAbove5 += Math.max(0, meanTemperature - 5);
      yearAccumulator.heatSumAbove10 += Math.max(0, meanTemperature - 10);
      monthly[month]!.temperatures.push(meanTemperature);
    }
    if (maxTemperature != null && maxTemperature >= 30) {
      yearAccumulator.hot++;
    }
    if (minTemperature != null && minTemperature <= -20) {
      yearAccumulator.severe++;
    }
    if (minTemperature != null && minTemperature <= 0) {
      const frostDayOfYear = dayOfYear(date);
      if (frostDayOfYear < 182) {
        yearAccumulator.lastSpring = frostDayOfYear;
      } else if (yearAccumulator.firstAutumn === null) {
        yearAccumulator.firstAutumn = frostDayOfYear;
      }
    }
    const monthYearKey = `${year}-${month}`;
    const monthYearSum = monthYearSums.get(monthYearKey) ?? {
      precipitation: 0,
      evapotranspiration: 0,
    };
    monthYearSum.precipitation += precipitation;
    monthYearSum.evapotranspiration += evapotranspiration;
    monthYearSums.set(monthYearKey, monthYearSum);
  });

  for (const [monthYearKey, monthYearSum] of monthYearSums) {
    const monthIndex = Number(monthYearKey.split("-")[1]);
    monthly[monthIndex]!.precipitation.push(monthYearSum.precipitation);
    monthly[monthIndex]!.evapotranspiration.push(
      monthYearSum.evapotranspiration,
    );
  }

  const yearAccumulators = [...years.values()];
  const northern = latitude >= 0;
  const springs = yearAccumulators.map(
    (yearAccumulator) => yearAccumulator.lastSpring ?? 0,
  );
  const autumns = yearAccumulators.map(
    (yearAccumulator) => yearAccumulator.firstAutumn ?? 366,
  );
  const lastSpring = northern ? round(average(springs)) : null;
  const firstAutumn = northern ? round(average(autumns)) : null;

  const precip = average(
    yearAccumulators.map((yearAccumulator) => yearAccumulator.precipitation),
  );
  const referenceEvapotranspiration = average(
    yearAccumulators.map(
      (yearAccumulator) => yearAccumulator.evapotranspiration,
    ),
  );
  return {
    years: yearAccumulators.length,
    southern: latitude < 0,
    meanTemperature: round(
      average(
        yearAccumulators.map((yearAccumulator) =>
          average(yearAccumulator.temperatures),
        ),
      ),
      1,
    ),
    precip: round(precip),
    et0: round(referenceEvapotranspiration),
    waterBalance: round(precip - referenceEvapotranspiration),
    gdd0: round(
      average(
        yearAccumulators.map(
          (yearAccumulator) => yearAccumulator.heatSumAbove0,
        ),
      ),
    ),
    gdd5: round(
      average(
        yearAccumulators.map(
          (yearAccumulator) => yearAccumulator.heatSumAbove5,
        ),
      ),
    ),
    gdd10: round(
      average(
        yearAccumulators.map(
          (yearAccumulator) => yearAccumulator.heatSumAbove10,
        ),
      ),
    ),
    hotDays: round(
      average(yearAccumulators.map((yearAccumulator) => yearAccumulator.hot)),
      1,
    ),
    severeFrostDays: round(
      average(
        yearAccumulators.map((yearAccumulator) => yearAccumulator.severe),
      ),
      1,
    ),
    frostFreeDays:
      northern && lastSpring !== null && firstAutumn !== null
        ? firstAutumn - lastSpring - 1
        : null,
    lastSpringFrostDayOfYear: lastSpring,
    firstAutumnFrostDayOfYear: firstAutumn,
    monthly: MONTHS.map((month, monthIndex) => ({
      month,
      precip: round(average(monthly[monthIndex]!.precipitation)),
      et0: round(average(monthly[monthIndex]!.evapotranspiration)),
      tmean: round(average(monthly[monthIndex]!.temperatures), 1),
    })),
  };
}

export function dayOfYearToLabel(dayOfYearNumber: number) {
  const date = new Date(Date.UTC(2023, 0, dayOfYearNumber));
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}
