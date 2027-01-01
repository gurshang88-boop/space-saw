# They Said, Space Saw

They Said, Space Saw is a comparison between what landfills _say_ they leak and what was _actually_ seen from above. The user types in a US city, flies down to the nearest measured landfill on a 3D map, and sees how much methane it reported next to how much planes and satellites measured. From there, they can see who is downwind and create a letter asking for an inspection.

**Live demo:** https://space-saw-gurshan.vercel.app

<img width="1918" height="912" alt="Home screen with a search box and a globe of measured landfills" src="https://github.com/user-attachments/assets/09b6c201-c5ff-4584-ab76-2c63d33b4f13" />


## The problem

Rotting trash makes methane, a gas you can't see or smell. It heats the planet about 80 times as much as carbon dioxide over 20 years [[1]](https://www.unep.org/en/news-and-stories/story/methane-emissions-are-driving-climate-change-heres-how-reduce-them). It also helps form smog, which can trigger asthma attacks, especially in kids [[2]](https://www.epa.gov/ground-level-ozone-pollution/health-effects-ozone-pollution). The UN estimates that every million tonnes of methane is tied to about 4,000 asthma-related emergency visits a year worldwide [[3]](https://www.unep.org/gef/focal-areas/climate-change-mitigation/our-work/methane).

Landfills are one of the biggest sources of it in the US, but they mostly calculate their leaks instead of measuring them. When planes surveyed about 250 landfills, they found major leaks at 52% of them [[4]](https://www.eurekalert.org/news-releases/1038910), and average emissions were 1.4 times higher than reported [[5]](https://news.asu.edu/20240329-environment-and-sustainability-new-study-finds-previously-unreported-and-persistent).

## Who it helps

About 18.6 million people, including 4.2 million kids, live within 3 miles of a landfill that reports to the EPA (counted using 2020 Census data). Kids and people with asthma are the most at risk from smog. This project is for them, the community groups that speak up for them, and the inspectors who need to know where to start.

For instance, say a parent near Corvallis, Oregon searches their city:
1. The app shows that Coffin Butte Landfill reported 151 kg of methane an hour, but the measured average was 1,945 kg, almost 13 times more.
2. They see which homes and schools are downwind, and the best spot to check first for the leak.
3. They create a letter with the real numbers, addressed to the right state office.
4. An inspector now has a specific spot to look at, instead of a general complaint about a smell.
5. If the leak is found and fixed, less gas escapes. That means fewer bad smells for the people nearby, and less of the methane that adds to smog and asthma attacks everywhere.

The last steps have happened before. After a NASA plane found large leaks at a Los Angeles landfill in 2016, repairs were made and odour complaints dropped by 55 to 60% [[6]](https://wastemethane.carbonmapper.org/), although odour problems came back in later years.

<img width="1918" height="915" alt="Coffin Butte Landfill, reported and measured methane" src="https://github.com/user-attachments/assets/c6157cb6-aa66-4a3e-8b31-176fae17587b" />

## How it works

1. Each gas reading goes to the nearest landfill within 2 km.
2. The readings are averaged by day. If a plane or satellite looked and saw no gas, that counts as 0.
3. The average is compared to the landfill's latest report or its 5 year average, whichever is higher.
4. It only counts as a "big gap" if gas was seen on at least 4 days, the average is at least 5 times the report, and even the low estimate is at least 2 times the report. Only 9 of the 307 landfills compared passed all of that.

These rules were made to be as fair as possible to the landfills. Using the higher reported number means one unusually low year can't make a landfill look worse than it is. Empty flyovers count as 0 because averaging only the days with gas would make the leak look bigger.

For landfills that have never been measured, a model predicts which ones leak the most. It uses ridge regression, which is basically a weighted sum where no single input gets too much say. Random forest and LightGBM were tried too, but they did worse, likely because there were only a couple hundred measured landfills to learn from. All of the results, including what failed, are in [docs/learning.md](docs/learning.md).

The code is plain JavaScript with Node.js and MapLibre, with no packages to install. `scripts/` downloads the data, `finder/` has the comparison logic and the model, `data/` stores the results, `server/` runs the site, `web/` is everything the user sees, and `test/` contains 625 tests.

## What makes it different

Carbon Mapper publishes the measurements that this project uses, and the Environmental Defense Fund has [a map](https://landfills.edf.org/) that compares satellite readings to EPA reports, so this isn't the first project to compare the two. What it adds is the next step: where to inspect first (based on the extra gas and how many people live nearby), who is downwind hour by hour, and a letter, flyer, or report that's ready to send.

In real life, a community group could bring the report to a public meeting, or a state agency could use the list to pick which landfills to visit first. It runs in a browser and uses free public data, so there is no equipment to buy.

Comparing the numbers also showed a pattern. Landfills with gas wells calculate their leak in two ways and can report either one. The 169 that picked the lower answer leaked about 1.9 times what they reported on average, while the 99 that picked the higher answer were pretty close (0.9 times).

## Try it

Open the [live demo](https://space-saw-gurshan.vercel.app) in a recent version of Chrome, Safari, Edge, or Firefox. Press "Watch the demo" for a tour, or search "Corvallis" to see the example used above.

To run it on your own computer, install [Node](https://nodejs.org/en) (20 or newer), download this repo, type `npm start` in its folder, and open http://localhost:4320. You still need internet for the map photos and wind. To run the tests, use `npm test` (needs Node 22).

**Working now:** city and ZIP code search, 284 measured landfills, every day of readings, the best spot to check first, a two day downwind forecast, predictions, and the letter, flyer (English and Spanish), and inspector report.

**Planned:** feedback from residents and inspectors, Canadian landfills, and the flyer in more languages (like French for Canada).

## Limitations
- A big gap is a reason to inspect a landfill, not proof that it broke a rule.
- The health research near landfills is mixed. A study of 242,409 people in Italy linked landfill gas to slightly more hospital stays for breathing problems [[7]](https://pmc.ncbi.nlm.nih.gov/articles/PMC5005946/), but a survey near a Missouri landfill did not find significantly more asthma [[8]](https://www.stlpr.org/health-science-environment/2016-07-01/asthma-other-illnesses-not-statistically-worse-near-bridgeton-landfill-survey-says). Smog from methane also spreads worldwide instead of staying near one landfill.
- Measurements come from certain days while reports cover a full year, and the newest reports published by the EPA are from 2023. The gas reaching a school is an estimate, and the inside view of a landfill is a drawing.
- A letter can't force a repair. California now requires landfills to investigate leaks seen from above [[9]](https://ww2.arb.ca.gov/news/carb-strengthens-protections-curb-methane-emissions-landfills), but most places don't have a rule like that.

## Credits

- **Gas:** [Carbon Mapper](https://carbonmapper.org/) and [Sentinel-5P](https://registry.opendata.aws/sentinel5p/)
- **Reports:** [US EPA](https://www.epa.gov/ghgreporting) and the [Environmental Integrity Project](https://environmentalintegrity.org/2024-greenhouse-gas-reporting-program-data/)
- **People and health:** [US Census](https://www.census.gov/) and [CDC Places](https://www.cdc.gov/places/)
- **Wind:** [Open-Meteo](https://open-meteo.com/) and [NASA POWER](https://power.larc.nasa.gov/)
- **Map:** [MapLibre](https://maplibre.org/), [OpenStreetMap](https://www.openstreetmap.org/copyright) through [OpenFreeMap](https://openfreemap.org/), [USGS 3DEP](https://www.usgs.gov/3d-elevation-program), and [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)
- **Photos:** [USGS](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer) (main map), [USDA NAIP](https://naip-usdaonline.hub.arcgis.com/) through [Microsoft Planetary Computer](https://planetarycomputer.microsoft.com/dataset/naip) (close-ups), backups when map doesn't load: [Sentinel-2](https://registry.opendata.aws/sentinel-2-l2a-cogs/) and [Blue Marble](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry) by NASA Earth Observatory. Contains modified Copernicus Sentinel data 2024 and 2025

More sources are in [docs/facts.md](docs/facts.md).
