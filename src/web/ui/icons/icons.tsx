import { ICON_BASE_PROPS as base } from "../../../constants.js";

export const IconPolygon = () => (
  <svg {...base}>
    <path d="M5 6l11-2 4 9-7 7-9-5z" />
    <circle cx="5" cy="6" r="1.2" fill="currentColor" />
    <circle cx="16" cy="4" r="1.2" fill="currentColor" />
    <circle cx="20" cy="13" r="1.2" fill="currentColor" />
  </svg>
);

export const IconTrash = () => (
  <svg {...base}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </svg>
);

export const IconChevron = () => (
  <svg {...base} width={14} height={14}>
    <path d="M6 9l6 6 6-6" />
  </svg>
);

export const IconLeaf = () => (
  <svg {...base} width={22} height={22}>
    <path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z" />
    <path d="M5 19l7-7" />
  </svg>
);
