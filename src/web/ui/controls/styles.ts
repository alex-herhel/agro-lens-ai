const segmentedButtonBase =
  "inline-flex cursor-pointer items-center gap-1.5 rounded-md font-medium text-[#3d473d] hover:bg-[#e2e6df] " +
  "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent " +
  "aria-pressed:bg-white aria-pressed:text-accent aria-pressed:shadow-[0_1px_2px_rgba(0,0,0,0.12)]";

const buttonBase =
  "cursor-pointer rounded-md border px-3 py-1.5 text-[13px] disabled:cursor-not-allowed disabled:opacity-50";

export const controls = {
  segmented:
    "inline-flex h-[34px] gap-0.5 rounded-lg border border-line bg-[#eef0ec] p-[3px]",
  segmentedButton: `${segmentedButtonBase} px-2.5 text-[13px]`,
  segmentedButtonSmall: `${segmentedButtonBase} px-[9px] text-[12.5px]`,

  button: `${buttonBase} border-line bg-white`,
  buttonPrimary: `${buttonBase} border-accent bg-accent text-white`,

  linkButton: "cursor-pointer text-xs text-accent",

  badge:
    "mb-1.5 inline-block rounded-full border border-line px-2 py-px text-[11px] text-muted",
};
