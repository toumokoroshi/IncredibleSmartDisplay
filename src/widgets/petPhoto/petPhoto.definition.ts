import { createPetPhotoService } from "../../services/petPhoto/petPhotoService";
import { PetPhotoWidget } from "./PetPhotoWidget";
import { petPhotoDataSchema, petPhotoSettingsSchema } from "./schema";
import type { PetPhotoData } from "./types";

export const petPhotoDefinition = {
  type: "petPhoto",
  component: PetPhotoWidget,
  settingsSchema: petPhotoSettingsSchema,
  createService: createPetPhotoService,
  cacheTtlHours: 24,
  dataSchema: petPhotoDataSchema,
  isEmpty: (data: PetPhotoData) => data.photo === undefined,
  detailDisplayMode: "petPhoto",
} as const;
