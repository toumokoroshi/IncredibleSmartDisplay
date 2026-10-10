export type ColorScheme = "light" | "dark";

export type ColorSchemeSetting = { mode: "light" } | { mode: "dark" } | { mode: "sunTimes"; latitude: number; longitude: number };

// The kiosk's Fully Kiosk WebView does not pass the tablet's dark mode on to pages (prefers-color-scheme stays
// light), so the dashboard switches by sunrise and sunset computed locally. Local computation keeps the theme
// working when the weather data is unavailable.
const millisecondsPerDay = 86_400_000;
const julianDayAtUnixEpoch = 2440587.5;
const julianDayAtJ2000 = 2451545;
const degreesToRadians = Math.PI / 180;

function toJulianDay(date: Date) {
  return date.getTime() / millisecondsPerDay + julianDayAtUnixEpoch;
}

function fromJulianDay(julianDay: number) {
  return new Date((julianDay - julianDayAtUnixEpoch) * millisecondsPerDay);
}

function sinDegrees(degrees: number) {
  return Math.sin(degrees * degreesToRadians);
}

export type SunTimes = { sunrise: Date; sunset: Date } | { polar: "day" | "night" };

/**
 * Sunrise and sunset for the local calendar day of `date`, using the sunrise equation (accurate to about a
 * minute). Longitude is east-positive. On days when the sun never sets or never rises, returns which one.
 */
export function getSunTimes(date: Date, latitude: number, longitude: number): SunTimes {
  const localNoon = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const dayNumber = Math.ceil(toJulianDay(localNoon) - julianDayAtJ2000 + 0.0008);
  const meanSolarTime = dayNumber - longitude / 360;
  const meanAnomaly = (357.5291 + 0.98560028 * meanSolarTime) % 360;
  const equationOfCenter = 1.9148 * sinDegrees(meanAnomaly) + 0.02 * sinDegrees(2 * meanAnomaly) + 0.0003 * sinDegrees(3 * meanAnomaly);
  const eclipticLongitude = (meanAnomaly + equationOfCenter + 180 + 102.9372) % 360;
  const solarTransit = julianDayAtJ2000 + meanSolarTime + 0.0053 * sinDegrees(meanAnomaly) - 0.0069 * sinDegrees(2 * eclipticLongitude);
  const sinDeclination = sinDegrees(eclipticLongitude) * sinDegrees(23.4397);
  const cosDeclination = Math.cos(Math.asin(sinDeclination));
  const cosHourAngle = (sinDegrees(-0.833) - sinDegrees(latitude) * sinDeclination) / (Math.cos(latitude * degreesToRadians) * cosDeclination);

  if (cosHourAngle < -1) {
    return { polar: "day" };
  }
  if (cosHourAngle > 1) {
    return { polar: "night" };
  }

  const hourAngleDays = Math.acos(cosHourAngle) / degreesToRadians / 360;
  return {
    sunrise: fromJulianDay(solarTransit - hourAngleDays),
    sunset: fromJulianDay(solarTransit + hourAngleDays),
  };
}

export function resolveColorScheme(setting: ColorSchemeSetting, now: Date): ColorScheme {
  if (setting.mode !== "sunTimes") {
    return setting.mode;
  }

  const sunTimes = getSunTimes(now, setting.latitude, setting.longitude);
  if ("polar" in sunTimes) {
    return sunTimes.polar === "day" ? "light" : "dark";
  }

  return now >= sunTimes.sunrise && now < sunTimes.sunset ? "light" : "dark";
}

export function applyColorScheme(setting: ColorSchemeSetting, now = new Date()) {
  const scheme = resolveColorScheme(setting, now);
  if (document.documentElement.dataset.theme !== scheme) {
    document.documentElement.dataset.theme = scheme;
  }
  return scheme;
}
