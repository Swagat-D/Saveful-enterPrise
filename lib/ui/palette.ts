/**
 * Saveful for Business web palette. Saveful green is the single primary (actions, selection,
 * focus); kale is the lighter green for status and progress; eggplant survives only as a
 * data colour and the small "NEW" accent.
 */
export const palette = {
  black: "#1A1A1B",
  creme: "#F7F6F2",
  creme2: "#E8DAC8",
  creme3: "#F2E3CF",
  kale: "#3A7E52",
  blueberry: "#007EFF",
  middlegreen: "#40925B",
  eggplant: "#4B2176",
  orange: "#F99C46",
  midgray: "#4F4E4A",
  stone: "#6B6A65",
  white: "#FFFFFF",
  strokecream: "#EEE4D7",
  validation: "#DB2C00",
  primary: "#2D5F4F",
  success: "#40925B",
  warning: "#F99C46",
  danger: "#DB2C00",
} as const;

/**
 * Saveful Savers palette (docs/savers/DESIGN.md §1–§2), for chart `color` props and inline styles. Savers blue for the
 * menu icon, tabs, section markers and Savers figures; ribbon blue only for chart bars (never behind small text);
 * green for donations and collected orders; orange tint for "Processing"; red for refunded / failed.
 * Mirrors `--color-savers-*` in app/globals.css and `savers` in tailwind.config.ts.
 */
export const saversPalette = {
  blue: "#0060C7",
  ribbon: "#007EFF",
  blueMid: "#B3D5F9",
  blueTint: "#E6F2FF",
  green: "#317248",
  greenTint: "#E3F3E8",
  orangeTint: "#FFEBD6",
  red: "#B3261E",
} as const;

/**
 * Sell More palette (docs/savers/sell-more/DESIGN.md §1), for inline styles. Vibrant for buttons, tabs, prices and
 * figures; light for chart bars only; border and tint for panels and chips. Verified, completed and links keep the
 * portal green. Mirrors `--color-sell-more*` in app/globals.css and `sell-more` in tailwind.config.ts.
 */
export const sellMorePalette = {
  vibrant: "#7E42FF",
  light: "#AB84FF",
  border: "#D9C8FF",
  tint: "#F1EAFF",
} as const;
