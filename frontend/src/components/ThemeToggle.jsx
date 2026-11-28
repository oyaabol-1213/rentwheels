import { useEffect, useState } from "react";

function getSavedTheme() {
  try {
    return window.localStorage.getItem("rentwheels-theme-v2") !== "light";
  } catch {
    return true;
  }
}

export default function ThemeToggle() {
  const [dark, setDark] = useState(getSavedTheme);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    try {
      window.localStorage.setItem("rentwheels-theme-v2", dark ? "dark" : "light");
    } catch {
      // The current page still uses the selected theme when storage is unavailable.
    }
  }, [dark]);

  return (
    <button
      type="button"
      aria-label={`Switch to ${dark ? "light" : "dark"} mode`}
      aria-pressed={dark}
      onClick={() => setDark((current) => !current)}
      className="rw-btn rounded-full border border-slate-300 bg-white/20 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
    >
      {dark ? "☀ Light" : "☾ Dark"}
    </button>
  );
}
