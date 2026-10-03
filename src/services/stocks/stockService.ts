import type { WidgetService } from "../../types/widget";
import { fetchStaticJson } from "../jsonProvider";
import { mockStocksData } from "./mockData";
import { stocksDataSchema } from "../../widgets/stocks/schema";
import type { StocksData, StocksSettings } from "../../widgets/stocks";

function applyStocksSettings(data: StocksData, settings: StocksSettings): StocksData {
  const symbolSet = new Set(settings.symbols);
  return {
    items: data.items.filter((item) => symbolSet.has(item.symbol)).slice(0, settings.maxItems),
  };
}

async function fetchStaticJsonStocks(settings: Extract<StocksSettings, { provider: "staticJson" }>) {
  const payload = await fetchStaticJson({
    cacheBusterIntervalSec: settings.cacheBusterIntervalSec,
    failureMessagePrefix: "Failed to fetch stocks JSON",
    invalidMessage: "Invalid stocks JSON",
    url: settings.url,
    validate: (value): value is StocksData => stocksDataSchema.safeParse(value).success,
  });

  return applyStocksSettings(payload, settings);
}

export function createStockService(): WidgetService<StocksSettings, StocksData> {
  return {
    async fetch(settings) {
      if (settings.provider === "staticJson") {
        return fetchStaticJsonStocks(settings);
      }

      return applyStocksSettings(mockStocksData, settings);
    },
  };
}
