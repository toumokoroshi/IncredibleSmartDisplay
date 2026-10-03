import type { z } from "zod";

import type { stocksDataSchema, stocksSettingsSchema } from "./schema";

export type StocksSettings = z.infer<typeof stocksSettingsSchema>;
export type StocksData = z.infer<typeof stocksDataSchema>;
