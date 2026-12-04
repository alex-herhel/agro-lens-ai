import { controls } from "../ui/controls/styles.js";
import type { ToolStatus } from "../../types.js";

const toolDot = "size-2 rounded-full";

export const styles = {
  root: "flex min-h-0 flex-1 flex-col",
  list: "flex flex-1 flex-col gap-3 overflow-y-auto px-3.5 py-3",

  empty: "space-y-3.5 text-sm text-muted",
  emptyExamples: "list-disc pl-[18px]",

  userMessage:
    "max-w-[85%] self-end rounded-[12px_12px_2px_12px] bg-accent px-3 py-2 text-sm leading-[1.45] break-words whitespace-pre-wrap text-white",
  assistantMessage: "self-stretch text-sm leading-[1.45]",
  badge: controls.badge,
  thinking: "text-muted",
  error: "text-warn",

  tool: "mt-1.5 mb-2.5 rounded-lg border border-line bg-[#fafbf9] px-2.5 py-2",
  toolHead: "flex items-center gap-1.5 text-xs text-muted",
  toolDot: {
    running: `${toolDot} bg-[#f2a600]`,
    done: `${toolDot} bg-accent`,
    error: `${toolDot} bg-[#dc3c3d]`,
  } satisfies Record<ToolStatus, string>,
  toolDataSummary: "mt-1.5 cursor-pointer text-xs text-muted",
  toolData:
    "mt-1 max-h-[220px] overflow-auto rounded-md border border-line bg-white p-2 text-[11px] whitespace-pre-wrap",

  composer: "flex flex-col gap-2 border-t border-line px-3.5 py-2.5",
  textarea:
    "resize-none rounded-lg border border-line p-2 text-sm focus:border-accent focus:outline-none",
  actions: "flex justify-between gap-2",
  button: controls.button,
  buttonPrimary: controls.buttonPrimary,

  keyActive:
    "flex items-center justify-between gap-2 border-b border-line bg-[#eef6ee] px-3.5 py-2 text-[13px]",
  keyForgetButton: controls.linkButton,

  keyRoot: "border-b border-line px-3.5 py-2 text-[13px]",
  keySummary: "cursor-pointer font-medium text-accent",
  keyForm: "mt-2 flex gap-1.5",
  keyInput:
    "flex-1 rounded-md border border-line px-2 py-[5px] [-webkit-text-security:disc] focus:border-accent focus:outline-none",
  keySubmit: controls.button,
  keyError: "mt-2 text-warn",
  keyNote: "mt-2 text-xs text-muted",

  textParagraph: "mb-2",
  textHeading: "mb-2 font-semibold",
  textOrderedList: "mb-2 list-decimal pl-5",
  textBulletList: "mb-2 list-disc pl-5",
};
