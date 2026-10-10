import { useEffect } from "react";

import { applyColorScheme, type ColorSchemeSetting } from "../utils/colorScheme";

const CHECK_INTERVAL_MS = 60_000;

// main.tsx applies the scheme once before the first render; this keeps it current across sunrise and sunset.
// It writes the root attribute directly, so switching never re-renders the dashboard.
export function useColorScheme(setting: ColorSchemeSetting) {
  useEffect(() => {
    applyColorScheme(setting);
    const intervalId = window.setInterval(() => applyColorScheme(setting), CHECK_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [setting]);
}
