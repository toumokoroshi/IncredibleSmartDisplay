import { useEffect, useState } from "react";

const DEFAULT_INTERVAL_MS = 60_000;

// Ticks on the interval boundary (the start of each minute by default) rather than a fixed delay after mount,
// so the clock never lags behind the real time.
export function useNow(intervalMs = DEFAULT_INTERVAL_MS) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timeoutId: number;

    const schedule = () => {
      timeoutId = window.setTimeout(() => {
        setNow(new Date());
        schedule();
      }, intervalMs - (Date.now() % intervalMs));
    };

    schedule();

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [intervalMs]);

  return now;
}
