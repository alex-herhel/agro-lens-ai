const boxBase =
  "absolute inset-x-0 top-0 overflow-hidden rounded-lg border bg-white";
const label = "mr-1 text-xs text-muted";
const chevron = "pointer-events-none absolute right-[9px] text-muted";
const option = "cursor-pointer px-3 py-1.5 text-sm";

export const styles = {
  root: "relative h-[34px] w-[290px] max-[900px]:w-[250px]",
  box: {
    closed: `${boxBase} border-line`,
    open: `${boxBase} z-30 border-accent shadow-[0_8px_24px_rgba(31,42,31,0.18)] ring-3 ring-accent/15`,
  },

  trigger:
    "flex h-8 w-full cursor-pointer items-center pl-2.5 text-left " +
    "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent",
  label,
  value: "truncate pr-[30px] pl-0.5 text-sm font-medium text-fg",
  chevron,

  searchRow: "flex h-8 items-center pl-2.5",
  search:
    "h-full min-w-0 flex-1 bg-transparent pr-[30px] pl-0.5 text-sm font-medium text-fg outline-none placeholder:text-fg",
  chevronOpen: `${chevron} top-[9px] rotate-180`,

  list: "max-h-[min(360px,60vh)] overflow-y-auto border-t border-line py-1",
  option: `${option} text-fg`,
  optionActive: `${option} bg-accent-soft text-accent`,
  empty: "px-3 py-1.5 text-sm text-muted",
};
