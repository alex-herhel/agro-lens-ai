import { controls } from "../ui/controls/styles.js";

export const styles = {
  root: "flex h-full flex-col",

  header:
    "relative z-2 flex flex-wrap items-center gap-x-3.5 gap-y-2.5 border-b border-line bg-white px-3.5 py-2 text-sm",
  brand: "mr-1.5 flex items-center gap-2",
  brandMark:
    "grid size-8 place-items-center rounded-[9px] bg-accent text-white",
  brandName: "text-[17px] font-bold tracking-[-0.01em] text-fg",
  brandSubtitle:
    "rounded-full bg-accent-soft px-[7px] py-0.5 text-[11px] font-semibold tracking-[0.06em] text-accent uppercase max-[900px]:hidden",
  group: "flex items-center gap-2",
  spacer: "flex-1",
  hideOnSmall: "max-[900px]:hidden",

  segmented: controls.segmented,
  segmentedButton: controls.segmentedButton,
  segmentedButtonSmall: controls.segmentedButtonSmall,
  clearButton:
    "inline-flex h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-[13px] font-medium text-[#3d473d] " +
    "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent " +
    "enabled:hover:border-[#c62828] enabled:hover:text-danger disabled:cursor-default disabled:opacity-45",

  main: "grid min-h-0 flex-1 grid-cols-[1fr_420px] max-[900px]:grid-cols-1 max-[900px]:grid-rows-[55vh_auto]",
  aside:
    "flex flex-col overflow-hidden border-l-2 border-accent bg-white max-[900px]:border-t-2 max-[900px]:border-l-0",
  selection: "border-b border-line px-3.5 py-2.5 text-[13px]",
  selectionLabel:
    "mr-1.5 text-[11px] font-semibold tracking-[0.04em] text-muted uppercase",
};
