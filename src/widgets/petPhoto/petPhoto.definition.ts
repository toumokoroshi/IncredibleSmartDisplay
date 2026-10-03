import { createPetPhotoService } from "../../services/petPhoto/petPhotoService";
import { PetPhotoWidget } from "./PetPhotoWidget";
import { petPhotoDataSchema, petPhotoSettingsSchema } from "./schema";
import type { PetPhotoData } from "./types";

export const petPhotoDefinition = {
  type: "petPhoto",
  component: PetPhotoWidget,
  settingsSchema: petPhotoSettingsSchema,
  createService: createPetPhotoService,
  fallbackArea: "sub-right",
  defaultRefreshIntervalSec: 43200,
  cacheTtlHours: 24,
  validateData: (data: unknown): data is PetPhotoData => petPhotoDataSchema.safeParse(data).success,
  isEmpty: (data: PetPhotoData) => data.photo === undefined,
  detailDisplayMode: "petPhoto",
} as const;
