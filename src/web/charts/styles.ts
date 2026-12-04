import { controls } from "../ui/controls/styles.js";

const cell = "border-b border-[#eee] px-1.5 py-0.5 text-right first:text-left";

export const styles = {
  root: "mt-2.5 mb-1",
  title: "mb-1 text-[13px] font-semibold text-ink",
  legend: "mb-1 flex gap-3 text-xs text-ink",
  legendItem: "flex items-center gap-[5px]",
  swatch: "inline-block size-2.5 rounded-xs",
  unit: "text-[11px] text-[#666]",
  footer: "mt-0.5 flex justify-between gap-2 text-[11px] text-[#666]",
  tableToggle: `${controls.linkButton} ml-auto shrink-0 whitespace-nowrap`,
  table: "mt-1.5 w-full border-collapse text-xs tabular-nums",
  headerCell: cell,
  cell,
};
