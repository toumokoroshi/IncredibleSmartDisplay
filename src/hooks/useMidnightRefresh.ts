import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { getWidgetQueryKey } from "../utils/widgetQuery";

function getMsUntilNextMidnight(now = new Date()) {
  const nextMidnight = new Date(now);
  nextMidnight.setHours(24, 0, 0, 0);
  return nextMidnight.getTime() - now.getTime();
}

export function useMidnightRefresh(widgetIds: string[]) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (typeof window === "undefined" || widgetIds.length === 0) {
      return;
    }

    let timeoutId: number | undefined;

    const schedule = () => {
      timeoutId = window.setTimeout(() => {
        for (const widgetId of widgetIds) {
          void queryClient.invalidateQueries({ queryKey: getWidgetQueryKey(widgetId) });
        }
        schedule();
      }, getMsUntilNextMidnight());
    };

    schedule();

    return () => {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [queryClient, widgetIds]);
}
