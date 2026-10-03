import { z } from "zod";

// Single source of the PetPhoto contracts: types in ./types are inferred from these schemas,
// and the service and cache restore validate against them.

export const petPhotoSettingsSchema = z.object({
  provider: z.literal("staticManifest"),
  manifestPath: z.string().min(1),
  selection: z.literal("twiceDaily"),
});

// Format of the public manifest file (public/pets/manifest.json). favorite defaults to true so a newly
// added photo is shown unless it is explicitly opted out.
export const petPhotoManifestSchema = z.object({
  photos: z
    .array(
      z.object({
        id: z.string().min(1),
        src: z.string().min(1),
        favorite: z.boolean().default(true),
      }),
    )
    .default([]),
});

export const petPhotoSchema = z.object({
  id: z.string(),
  src: z.string(),
  favorite: z.boolean(),
});

export const petPhotoDataSchema = z.object({
  photo: petPhotoSchema.optional(),
  totalPhotos: z.number(),
  selectedForPeriod: z.string(),
});
