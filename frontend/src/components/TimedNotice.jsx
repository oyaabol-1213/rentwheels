import { useEffect, useState } from "react";

const DEFAULT_DURATION = 10_000;

export default function TimedNotice({
  message,
  role = "status",
  className = "",
  duration = DEFAULT_DURATION,
  children,
}) {
  const [expiredMessage, setExpiredMessage] = useState(null);
  const hasMessage = message !== null && message !== undefined && message !== "";

  useEffect(() => {
    if (!hasMessage) return undefined;
    const timer = window.setTimeout(() => setExpiredMessage(message), duration);
    return () => window.clearTimeout(timer);
  }, [duration, hasMessage, message]);

  if (!hasMessage || expiredMessage === message) return null;

  return (
    <div role={role} className={className}>
      {children ?? (typeof message === "string" ? message : message.text)}
    </div>
  );
}
