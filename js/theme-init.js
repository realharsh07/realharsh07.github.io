/**
 * Picks the theme before the page is displayed.
 * Every new visit opens in the dark gold theme. A theme chosen with the
 * button stays while this tab is open, also after a refresh.
 */
(function () {
  let chosen = null;

  try {
    chosen = sessionStorage.getItem("portfolio-theme");
  } catch (error) {
    // Storage unavailable: start in dark.
  }

  const theme = ["dark", "light", "loki"].includes(chosen) ? chosen : "dark";

  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.style.colorScheme = theme === "light" ? "light" : "dark";
})();
