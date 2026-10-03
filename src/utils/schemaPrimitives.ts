import { z } from "zod";

// ISO 8601 date-time strings stay as strings in WidgetData; this only rejects values Date cannot parse.
export const isoDateTimeStringSchema = z.string().refine((value) => Number.isNaN(Date.parse(value)) === false);
