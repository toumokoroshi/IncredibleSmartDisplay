Meteocons weather condition SVG assets used by WeatherWidget.

Source:
https://github.com/basmilius/meteocons-poc (published as @meteocons/svg on npm/unpkg)

License:
MIT, as provided by the basmilius/meteocons-poc repository.

Included icons (flat style):
- clear-day.svg
- clear-night.svg
- drizzle.svg
- extreme-rain.svg
- extreme-snow.svg
- fog-day.svg
- fog-night.svg
- mostly-clear-day.svg
- mostly-clear-night.svg
- not-available.svg
- overcast-day.svg
- overcast-night.svg
- partly-cloudy-day.svg
- partly-cloudy-night.svg
- rain.svg
- sleet.svg
- snow.svg
- sunrise.svg
- sunset.svg
- thunderstorms-day-rain.svg
- thunderstorms-night-rain.svg

Derived variants (used by the app, do not edit by hand):
- animated/: the originals with contrast fixes. Used only for the single large "now" icon.
- static/: the same without animations and with the empty margin trimmed. Used for every other weather icon.

Contrast fixes: light clouds get a thin outline, fog lines are darkened, and the near-black horizon line and
"N/A" text become mid gray so they also read on a dark background.

Regenerate both after changing the originals:

    node scripts/build-meteocons.mjs
