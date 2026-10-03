import { z } from "zod";

// Single source of the Stocks contracts: types in ./types are inferred from these schemas,
// and the service and cache restore validate against them.

const stocksBaseSettingsSchema = {
  symbols: z.array(z.string()).min(1),
  maxItems: z.number().int().positive(),
  showCurrency: z.boolean(),
  showMarketState: z.boolean(),
};

// Stocks is disabled and has no real data source yet, so mock stays its explicit default provider.
export const stocksSettingsSchema = z.discriminatedUnion("provider", [
  z.object({
    ...stocksBaseSettingsSchema,
    provider: z.literal("mock"),
  }),
  z.object({
    ...stocksBaseSettingsSchema,
    cacheBusterIntervalSec: z.number().int().positive().optional(),
    provider: z.literal("staticJson"),
    url: z.string().min(1),
  }),
]);

export const stocksDataSchema = z.object({
  items: z.array(
    z.object({
      symbol: z.string(),
      name: z.string(),
      price: z.number(),
      changePercent: z.number().optional(),
      marketState: z.string().optional(),
    }),
  ),
});
