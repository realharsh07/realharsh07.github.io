
/**
 * Initializes the website theme before the page is displayed.
 * Uses the saved theme when available, otherwise follows
 * the visitor's system preference.
 */
(function () {
  const STORAGE_KEY = "portfolio-theme";

  let savedTheme = null;

  try {
    savedTheme = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    // Continue with the system preference if storage is unavailable.
  }

  const validTheme =
    savedTheme === "dark" || savedTheme === "light";

  const systemPrefersLight =
    window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: light)").matches;

  const theme = validTheme
    ? savedTheme
    : systemPrefersLight
      ? "light"
      : "dark";

  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.style.colorScheme = theme;
})();
