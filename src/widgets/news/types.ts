import type { z } from "zod";

import type { newsDataSchema, newsItemSchema, newsSettingsSchema } from "./schema";

export type NewsSettings = z.infer<typeof newsSettingsSchema>;
export type NewsItem = z.infer<typeof newsItemSchema>;
export type NewsData = z.infer<typeof newsDataSchema>;
