import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Builds the Meteocons variants the app uses from the vendored originals in public/icons/meteocons/:
// - animated/: originals with contrast fixes, for the single large "now" icon.
// - static/: the same without animations and with the empty margin trimmed, for the small icons. The animated
//   originals keep repainting every frame, which makes scroll areas holding many of them (the hourly weather
//   table) janky on the kiosk tablet.
const sourceDir = path.resolve(process.cwd(), "public", "icons", "meteocons");
const outputDirs = {
  animated: path.join(sourceDir, "animated"),
  static: path.join(sourceDir, "static"),
};

// Light clouds and fog lines are nearly the same color as the light card background. A thin outline that keeps
// its on-screen width at any icon size (non-scaling-stroke) separates them from it.
const cloudOutline = 'stroke="#8796AD" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"';
const lightCloudFillPattern = /(<path\b[^>]*?\sfill="#(?:F3F7FE|B0BCCD)")/g;
const fogLineStroke = 'stroke="#E2E8F0"';
const darkFogLineStroke = 'stroke="#94A3B8"';
// The near-black horizon line (sunrise/sunset) and "N/A" text disappear on a dark background. A mid gray reads on
// both light and dark backgrounds.
const nearBlackPattern = /(fill|stroke)="#202939"/g;
const midGray = "#64748B";

// Every icon draws inside 16..112 of its 128 box (sunrise/sunset reach lower, but their clip-path hides it).
// Cropping to 14..114 draws the same artwork about 1.28x larger in the same img size.
const fullViewBox = 'viewBox="0 0 128 128"';
const trimmedViewBox = 'viewBox="14 14 100 100"';

const animationElementPattern = /<(?:animate|animateTransform|animateMotion|set)\b[^>]*\/>/g;
// Raindrops and snowflakes after the first start hidden (opacity="0") and are revealed by an opacity animation.
// A still frame should show all of them, so the hidden start state is dropped together with the animation.
const hiddenAnimatedStartPattern = /<(\w+)([^>]*?)\sopacity="0"([^>]*)>((?:\s*<(?:animate|animateTransform)\b[^>]*\/>)+)/g;

export function withContrastFixes(svg) {
  return svg
    .replace(lightCloudFillPattern, `$1 ${cloudOutline}`)
    .replaceAll(fogLineStroke, darkFogLineStroke)
    .replace(nearBlackPattern, `$1="${midGray}"`);
}

export function toStaticSvg(svg) {
  if (/<\/(?:animate|animateTransform|animateMotion|set)>/.test(svg)) {
    throw new Error("Animation elements with children are not supported");
  }

  const revealed = svg.replace(hiddenAnimatedStartPattern, (match, tagName, before, after, animations) =>
    /attributeName="opacity"/.test(animations) ? `<${tagName}${before}${after}>${animations}` : match,
  );

  if (!revealed.includes(fullViewBox)) {
    throw new Error("Expected a 128x128 viewBox");
  }

  return revealed.replace(animationElementPattern, "").replace(fullViewBox, trimmedViewBox);
}

async function main() {
  await Promise.all(Object.values(outputDirs).map((dir) => mkdir(dir, { recursive: true })));
  const filenames = (await readdir(sourceDir)).filter((filename) => filename.endsWith(".svg"));

  for (const filename of filenames) {
    const animated = withContrastFixes(await readFile(path.join(sourceDir, filename), "utf8"));
    await writeFile(path.join(outputDirs.animated, filename), animated);
    await writeFile(path.join(outputDirs.static, filename), toStaticSvg(animated));
  }

  console.log(`Wrote ${filenames.length} icons to each of ${Object.keys(outputDirs).join(", ")}`);
}

if (isDirectRun()) {
  await main();
}

function isDirectRun() {
  return process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
}
