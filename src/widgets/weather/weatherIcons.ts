import { resolvePublicAssetPath } from "../../utils/publicAssetPath";

// Only the single large "now" icon animates. Many animated icons at once (the hourly table) repaint every frame and
// make scrolling janky on the kiosk tablet. Both variants are built by scripts/build-meteocons.mjs.
export const animatedMeteoconsBaseUrl = resolvePublicAssetPath("icons/meteocons/animated");
export const staticMeteoconsBaseUrl = resolvePublicAssetPath("icons/meteocons/static");
