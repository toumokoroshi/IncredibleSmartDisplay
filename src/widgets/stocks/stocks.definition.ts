import { createStockService } from "../../services/stocks/stockService";
import { StocksWidget } from "./StocksWidget";
import { stocksDataSchema, stocksSettingsSchema } from "./schema";
import type { StocksData } from "./types";

export const stocksDefinition = {
  type: "stocks",
  component: StocksWidget,
  settingsSchema: stocksSettingsSchema,
  createService: createStockService,
  fallbackArea: "sub-left",
  defaultRefreshIntervalSec: 600,
  cacheTtlHours: 12,
  dataSchema: stocksDataSchema,
  isEmpty: (data: StocksData) => data.items.length === 0,
  detailDisplayMode: "stocks",
} as const;
