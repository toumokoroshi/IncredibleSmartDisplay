import type { z } from "zod";

import type { petPhotoDataSchema, petPhotoManifestSchema, petPhotoSchema, petPhotoSettingsSchema } from "./schema";

export type PetPhotoSettings = z.infer<typeof petPhotoSettingsSchema>;
export type PetPhoto = z.infer<typeof petPhotoSchema>;
export type PetPhotoManifest = z.infer<typeof petPhotoManifestSchema>;
export type PetPhotoData = z.infer<typeof petPhotoDataSchema>;
