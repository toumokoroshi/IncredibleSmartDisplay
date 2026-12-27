import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { useDashboardContext } from "../contexts/DashboardContext";
import type { AnyWidgetDefinition, WidgetError, WidgetStatus } from "../types/widget";
import { readWidgetCache, writeWidgetCache } from "../utils/cache";
import { widgetQueryPolicy } from "../utils/queryPolicy";
import { normalizeError } from "../utils/widgetError";
import { getWidgetQueryKey } from "../utils/widgetQuery";
import { isOlderThan, resolveWidgetStatus } from "../utils/widgetStatus";
import { useNow } from "./useNow";

export function useWidgetData(
  config: { id: string; type: string; refreshIntervalSec: number; settings?: unknown; settingsError?: string; unknownType?: boolean },
  definition?: AnyWidgetDefinition,
) {
  const { reportWidgetState } = useDashboardContext();
  const now = useNow();
  const cache = useMemo(() => {
    const cacheRecord = readWidgetCache<unknown>(config.id);
    if (cacheRecord === null || definition === undefined) {
      return null;
    }

    const parsed = definition.dataSchema.safeParse(cacheRecord.data);
    return parsed.success ? { ...cacheRecord, data: parsed.data } : null;
  }, [config.id, definition]);

  const query = useQuery<unknown, WidgetError>({
    queryKey: getWidgetQueryKey(config.id),
    queryFn: async () => {
      if (definition?.createService === undefined || config.settings === undefined) {
        return undefined;
      }
      const service = definition.createService();
      const result = await service.fetch(config.settings);
      writeWidgetCache(config.id, result, definition.cacheTtlHours);
      return result;
    },
    enabled: definition?.createService !== undefined && config.settingsError === undefined && config.unknownType === undefined,
    refetchInterval: config.refreshIntervalSec > 0 ? config.refreshIntervalSec * 1000 : false,
    ...widgetQueryPolicy,
  });

  const data = query.data ?? cache?.data;
  const isEmpty = data !== undefined && definition?.isEmpty(data) === true;

  const freshness = definition?.freshness;
  const isDataOutdated =
    data !== undefined && freshness !== undefined && isOlderThan(freshness.getGeneratedAt(data), freshness.maxAgeMinutes, now);

  // Invalid settings disable the query, so it would stay pending forever. Treat them as a
  // non-retryable error for this widget only: show the cache as stale if there is one.
  const settingsError: WidgetError | undefined =
    config.settingsError === undefined ? undefined : { code: "DATA_INVALID", message: config.settingsError, retryable: false };

  const status: WidgetStatus =
    settingsError !== undefined
      ? cache === null
        ? "error"
        : "stale"
      : resolveWidgetStatus({
          cache,
          isDataOutdated,
          isError: query.isError,
          isFetched: query.isFetched,
          isFetching: query.isFetching,
          isOnline: typeof navigator === "undefined" ? true : navigator.onLine,
          isPending: query.isPending,
        });

  useEffect(() => {
    reportWidgetState(config.id, status, query.dataUpdatedAt > 0 ? new Date(query.dataUpdatedAt).toISOString() : undefined);
  }, [config.id, query.dataUpdatedAt, reportWidgetState, status]);

  return {
    data,
    status,
    error: settingsError ?? (query.error ? normalizeError(query.error) : undefined),
    isEmpty,
  };
}
