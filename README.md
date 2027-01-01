# They Said, Space Saw

Rotting trash makes methane. You cannot see it or smell it. It heats the planet about 80 times as much as carbon dioxide, and it helps make smog, which sets off asthma.

Landfills report how much of it they leak. Planes and satellites measure it too. This shows both.

Type your city, fly down to the closest measured landfill in 3D, hold a button, and the real gas pours out while the number climbs from what was reported to what was measured.

![Coffin Butte Landfill in Oregon. Reported 151, measured 1,945 kilograms of methane an hour.](docs/picture.jpg)

## What we found

The EPA has landfills with gas wells work out their leak two ways and pick one to report. Both picks are allowed. We compared them with what was measured.

| | Reported | Measured | |
|---|---|---|---|
| 169 landfills picked the lower answer | 469 | 896 | **1.9 times** |
| 99 landfills picked the higher answer | 870 | 826 | 0.9 times |

Averages in kilograms of methane an hour. A second satellite, which had no part in finding this, sees the same split at 536 more landfills. Run it yourself with `node scripts/two-answers.mjs`. What it does not prove is in [docs/learning.md](docs/learning.md#which-answer-a-landfill-picks-says-a-lot).

## Run it

You need [Node](https://nodejs.org) 20 or newer. There is nothing to install. The tests and the data scripts need Node 22.

```bash
npm start        # then open http://localhost:4320
```

Press "Watch the demo" for a tour that uses the real app by itself. Press "Try it live" any time to take over.

| Keys | What they do |
|---|---|
| Space, arrow keys | next or last part of the demo |
| `L` | live, and back to the demo |
| `1` to `4` | See it, Who it reaches, Why it matters, Fix it |
| `T` | top view or 3D view |
| Escape | back to the Earth |

## What you can do

- **See it.** Hold to see the gas, then play every day it was measured. The dashed line is the higher answer the landfill worked out and did not report.
- **Cut it open.** The ground slices open and shows trash rotting, gas rising, and pipes catching some of it. The pipe numbers are what the landfill told the EPA. The inside is our drawing.
- **Find the leak.** Every day it was measured, stacked up. A pin drops on the spot to check first. Using only older days, the next day's gas started inside our circle 62% of the time. For the EPA's own spot on the map, it was 11%.
- **Find open trash.** AI looks over an aerial photo and outlines trash nobody has covered yet. On 47 landfills it had never seen, its best guess was right on 32.
- **Who it reaches.** Which homes and schools are downwind, hour by hour, for the next two days.
- **A year of wind.** All of 2025 in ten seconds, with the number of school days the wind blew to each school.
- **Gas at a school.** About how much of the gas gets there, next to normal air. It is an estimate, and the screen says so.
- **Ride the wind.** Follow one puff of air to a real school, at the speed in the forecast.
- **Why it matters.** What methane does, with this landfill's own numbers, and who lives within 3 miles.
- **Fix it.** What fixing the leak is worth, and what inspectors already found.
- **Fix it now or later.** Drag the year. The ball is all the gas that gets out while everyone waits, to scale.
- **Write a letter.** A polite letter with the real numbers, the spot to check first, and the state office that takes it.
- **Flyer for neighbors.** One page in English or Spanish, with who to call. It is inside "Write a letter".
- **Print a report.** One page for an inspector, with every measured day and every source.
- **Your own landfill.** If the closest one has no public measurement, the app says so and shows what we predict.
- **Where to measure next.** A computer learned from 284 measured landfills and guesses which others leak the most. Tested on states it never saw. How it works and every failed try is in [docs/learning.md](docs/learning.md).
- **A second satellite.** Europe's Sentinel-5P is blurry, so we added up 8 years of it and followed the wind. Where it is sure, the app says so. On 1,940 spots with no landfill, it was fooled 4 times.
- **Past test.** The biggest gaps as they would have looked each month, using only data that was public by then.

Small links next to the big numbers open the place each number came from.

## Where the data comes from

| What | From |
|---|---|
| Gas measured by planes and satellites | [Carbon Mapper](https://carbonmapper.org), free for noncommercial use, credit required |
| A second look at the gas | Europe's [Sentinel-5P](https://registry.opendata.aws/sentinel5p/), with wind from [NASA POWER](https://power.larc.nasa.gov) |
| Gas reported, landfill size, wells, inspections | [US EPA](https://www.epa.gov/ghgreporting) |
| 2024 reports, which EPA has not published | [Environmental Integrity Project](https://environmentalintegrity.org/2024-greenhouse-gas-reporting-program-data/) |
| People and kids | [2020 US Census](https://www.census.gov) |
| Adults with asthma | [CDC PLACES](https://www.cdc.gov/places/) |
| Schools and buildings | [OpenStreetMap](https://www.openstreetmap.org/copyright), through [OpenFreeMap](https://openfreemap.org) |
| Wind | [Open-Meteo](https://open-meteo.com) |
| Shape of the ground | [USGS 3DEP](https://www.usgs.gov/3d-elevation-program), measured by lasers on planes, and AWS Terrain Tiles |
| Photos | USGS, USDA, NASA. Contains modified Copernicus Sentinel data |

Facts used in the demo, with the exact words from each source, are in [docs/facts.md](docs/facts.md).

## What counts as a big gap

1. Every methane reading since January 2023 goes to the nearest reporting landfill within 2 km, by either of the two spots EPA has for it.
2. Readings are added up per pass and averaged per day. A pass that saw nothing counts as zero.
3. That average is compared with the landfill's latest report or its five-year average, whichever is higher.
4. It needs 4 or more measured days, at least 5 times the report, and at least 2 times on the low end.

The past test uses this gap. **Where to inspect first** on the first screen also counts people: the low end of what was measured, minus the report, times everyone within 3 miles.

All the rules are in `finder/constants.mjs`. They were set before the final ranking was run. One fix came later: EPA has two spots on the map for most landfills, and the first one hid 44 measured landfills. Either spot counts now.

## What it cannot say

Readings are snapshots on certain days. Reports cover a year, and the ones EPA has published stop at 2023. The 2024 ones are shown next to them in "About the data". A big gap is a reason to inspect, not proof that anyone broke a rule.
How much gas gets to a school is an estimate. The AI that looks for open trash learned from photos another AI marked, and it can be wrong.
Good maps already exist from Carbon Mapper, EDF, RMI and Full Circle Future. This one adds what to do next: where to inspect first, who is downwind, and the letter.

## For developers

```bash
npm test         # all tests, no internet needed
npm run keep     # run once at home: saves maps, gas and wind, so it can be shown with no wifi
node scripts/predict.mjs   # learn again and redo the guesses
npm run data     # download everything again and redo the ranking
npm run trash    # look at every aerial photo again, and teach the AI again
npm run year     # download last year's wind again, slowly

npm run pack     # before putting it online: takes the map pieces of the main landfills along
npm run warm     # after putting it online: asks for those pieces once, so the first visitor gets them right away
```

Plain JavaScript, no dependencies to install. `finder/` has the rules, `scripts/` gets the data, `server/` serves it, `web/` is the page.
