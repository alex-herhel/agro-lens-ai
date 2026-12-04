import type { Geometry } from "../../types.js";
import { measureField } from "../../shared/geo-math.js";

const roundToFiveDecimals = (value: number) => Math.round(value * 1e5) / 1e5;

function describeSelection(selection: Geometry | null): string {
  if (!selection) {
    return "No area is selected on the map.";
  }
  const field = measureField(selection);
  return (
    `Field polygon with ${field.vertexCount} vertices, area ${field.areaHectares.toFixed(1)} ha, ` +
    `centroid latitude ${roundToFiveDecimals(field.latitude)}, longitude ${roundToFiveDecimals(field.longitude)}.`
  );
}

export function buildUserMessage(
  message: string,
  selection: Geometry | null,
): string {
  return `<selection>${describeSelection(selection)}</selection>\n\n${message}`;
}

export function wrapToolOutput(name: string, summary: string): string {
  const safe = summary.replace(/<\/?tool_output[^>]*>/gi, "");
  return `<tool_output name="${name}">\n${safe}\n</tool_output>`;
}
