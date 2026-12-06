// Hidden page whose only job is to tell the background when the system
// switches between light and dark, so the toolbar icon can follow.
const media = matchMedia("(prefers-color-scheme: dark)");
const report = () => chrome.runtime.sendMessage({ type: "systemScheme", dark: media.matches });
media.addEventListener("change", report);
report();
