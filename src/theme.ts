export const UI_THEME = {
  bg: "#ffffff",
  fg: "#000000",
  border: "#000000",

  primaryBg: "#000000",
  primaryFg: "#ffffff",

  secondaryBg: "#ffffff",
  secondaryFg: "#000000",

  dangerBg: "#ffffff",
  dangerFg: "#000000",

  disabledBg: "#e5e5e5",
  disabledBorder: "#999999",
  disabledFg: "#777777",
} as const;

export function applyTheme(theme: Record<string, string> = UI_THEME) {
  const root = document.documentElement;
  for (const [key, value] of Object.entries(theme)) {
    const cssVar = `--color-${key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;
    root.style.setProperty(cssVar, value);
  }
}
