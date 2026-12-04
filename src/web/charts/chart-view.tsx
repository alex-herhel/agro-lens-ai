import { useState } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { styles } from "./styles.js";
import {
  EMPTY_CELL_TEXT,
  CHART_GRID_COLOR,
  HIDE_TABLE_BUTTON_TEXT,
  CHART_TICK_COLOR,
  SERIES_COLORS,
  SHOW_TABLE_BUTTON_TEXT,
} from "../../constants.js";
import type { ChartViewProps } from "../../types.js";

export function ChartView({ spec }: ChartViewProps) {
  const [showTable, setShowTable] = useState(false);
  const hasMultipleSeries = spec.series.length > 1;
  const longLabels = spec.data.some(
    (row) => String(row[spec.x.key] ?? "").length > 6,
  );
  const horizontal =
    longLabels && spec.series.every((series) => series.mark === "bar");
  const plotHeight = horizontal ? spec.data.length * 26 + 30 : 170;
  const unitOf = (key: string) =>
    spec.series.find((series) => series.key === key)?.unit ?? "";

  return (
    <figure className={styles.root}>
      <figcaption className={styles.title}>{spec.title}</figcaption>
      {hasMultipleSeries && (
        <ul className={styles.legend}>
          {spec.series.map((series, index) => (
            <li key={series.key} className={styles.legendItem}>
              <span
                className={styles.swatch}
                style={{ background: SERIES_COLORS[index] }}
              />
              {series.label}
            </li>
          ))}
        </ul>
      )}
      <div className={styles.unit}>{spec.yUnit}</div>
      <div style={{ height: plotHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={spec.data}
            layout={horizontal ? "vertical" : "horizontal"}
            margin={{ top: 4, right: 8, bottom: 0, left: horizontal ? 0 : -12 }}
            barGap={2}
            barCategoryGap="18%"
          >
            <CartesianGrid
              vertical={horizontal}
              horizontal={!horizontal}
              stroke={CHART_GRID_COLOR}
            />
            {horizontal ? (
              <>
                <YAxis
                  type="category"
                  dataKey={spec.x.key}
                  tick={{ fontSize: 11, fill: "#191919" }}
                  tickLine={false}
                  axisLine={{ stroke: "#cccccc" }}
                  width={110}
                  interval={0}
                />
                <XAxis
                  type="number"
                  tick={{ fontSize: 10, fill: CHART_TICK_COLOR }}
                  tickLine={false}
                  axisLine={false}
                />
              </>
            ) : (
              <>
                <XAxis
                  dataKey={spec.x.key}
                  tick={{ fontSize: 10, fill: CHART_TICK_COLOR }}
                  tickLine={false}
                  axisLine={{ stroke: "#cccccc" }}
                  interval={0}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: CHART_TICK_COLOR }}
                  tickLine={false}
                  axisLine={false}
                  width={40}
                />
              </>
            )}
            <Tooltip
              cursor={{ fill: "rgba(0,0,0,0.04)" }}
              contentStyle={{
                fontSize: 12,
                borderRadius: 6,
                border: "1px solid #dddddd",
              }}
              formatter={(value, name, item) => [
                `${value} ${unitOf(String(item.dataKey))}`,
                name,
              ]}
            />
            {spec.series.map((series, index) => {
              const color = SERIES_COLORS[index];
              if (series.mark === "bar") {
                return (
                  <Bar
                    key={series.key}
                    dataKey={series.key}
                    name={series.label}
                    fill={color}
                    radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]}
                    maxBarSize={horizontal ? 16 : 28}
                    isAnimationActive={false}
                  />
                );
              }
              if (series.mark === "area") {
                return (
                  <Area
                    key={series.key}
                    dataKey={series.key}
                    name={series.label}
                    stroke={color}
                    fill={color}
                    fillOpacity={0.2}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                );
              }
              return (
                <Line
                  key={series.key}
                  type="monotone"
                  dataKey={series.key}
                  name={series.label}
                  stroke={color}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, stroke: "#ffffff", strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              );
            })}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className={styles.footer}>
        {spec.source && <span>{spec.source}</span>}
        <button
          type="button"
          className={styles.tableToggle}
          onClick={() => setShowTable((visible) => !visible)}
        >
          {showTable ? HIDE_TABLE_BUTTON_TEXT : SHOW_TABLE_BUTTON_TEXT}
        </button>
      </div>
      {showTable && (
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.headerCell}>{spec.x.label}</th>
              {spec.series.map((series) => (
                <th key={series.key} className={styles.headerCell}>
                  {series.label}
                  {series.unit ? `, ${series.unit}` : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {spec.data.map((row, rowIndex) => (
              <tr key={rowIndex}>
                <td className={styles.cell}>{String(row[spec.x.key] ?? "")}</td>
                {spec.series.map((series) => (
                  <td key={series.key} className={styles.cell}>
                    {row[series.key] ?? EMPTY_CELL_TEXT}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </figure>
  );
}
