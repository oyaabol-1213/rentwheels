import { useEffect } from "react";

// Small React hooks shared by website pages.
export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

export function useAutoDismiss(value, clear, delay = 10_000) {
  useEffect(() => {
    if (value === null || value === undefined || value === "") return undefined;
    const timer = window.setTimeout(() => clear(), delay);
    return () => window.clearTimeout(timer);
  }, [value, clear, delay]);
}
