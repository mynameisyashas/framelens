// Applies the chosen appearance before the page paints.
// "system" follows the operating system's light/dark setting.
// The choice is mirrored in localStorage so it can be read synchronously.
(() => {
  const media = matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    const choice = localStorage.getItem("theme") || "system";
    const theme = choice === "system" ? (media.matches ? "dark" : "light") : choice;
    document.documentElement.dataset.theme = theme;
  };
  apply();
  media.addEventListener("change", apply);
  window.FrameLensTheme = {
    set(choice) {
      localStorage.setItem("theme", choice);
      apply();
    },
  };
  // Keep the toolbar icon matched to the system (white F on dark toolbars).
  chrome.runtime.sendMessage({ type: "systemScheme", dark: media.matches }).catch(() => {});
})();
