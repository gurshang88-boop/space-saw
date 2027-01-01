# Data for places with a blocked internet

The cloud can only open a few websites. Carbon Mapper, EPA, CDC, NASA and the map photos are blocked there.
So this was downloaded on December 25, 2026 on a computer that can open them. Do not spend time trying to reach those sites again.

## Extra data: `data/more/`

Made by `node scripts/more-data.mjs`. Join on the EPA landfill number (`facility_id` here, `id` in `data/raw/landfills.json`).

| File | What it is | Good for |
|---|---|---|
| `epa-landfills.json` | 2023 EPA report for all 1,125 landfills: size, years open, closing year, area, modeled gas | Machine learning |
| `epa-gas-systems.json` | 2023 gas collection for the 845 landfills that have it: wells, flow, hours, collection rate | Machine learning |
| `lmop-landfills.xlsx` | EPA's landfill list: waste in place, owner type, depth, area, gas collected. Join on its `GHGRP ID` column | Machine learning |
| `climate-trace.json` | 1,800 US landfills with area, waste and a modeled guess | A second opinion to compare with |
| `emit-plumes.json` | Methane plumes a NASA instrument saw within 2 km of a landfill | A second instrument that saw gas at 21 landfills. Only 2 of the 31 plumes come with a rate |
| `asthma.json` | Adults with asthma (CDC PLACES), people and kids under 18, for every census tract within 5 miles of a landfill | Health numbers |

Careful:

- Climate TRACE is a model and may be built from EPA reports or plume data. Never call it measured. If it goes into the machine learning, test with and without it.
- `emit-plumes.json` is measuring, so it can check a guess but must never be an input.
- Asthma is a CDC estimate for each tract. It shows who lives there. It does not show that the landfill caused it.

Weather history still opens in the cloud: `https://archive-api.open-meteo.com`.

## Real photos for screenshots

They are on their own branch so the project stays small. This puts them where the server already looks:

```
git fetch origin photo-pack && git archive FETCH_HEAD tiles | tar -x -C data/cache
```

It has the whole globe and Coffin Butte (landfill 1007054) up close, with ground, sharp photos and buildings. Other landfills will show without photos in the cloud. That is the blocked internet, not a bug.
`data/cache/tiles/` is ignored by git on purpose. Leave it out of commits. This is also what makes the demo work with no wifi, for Coffin Butte.
