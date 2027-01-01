# Facts for the demo, each one checked

Checked on December 25, 2026.

**How this was checked.** Most web pages could not be opened from here. A fact counts as **checked** only if a search
result showed the number in words taken from the original source, or from two good sources that do not copy each other.
**One source** means one good place says it. **Could not check** means do not put it on screen.
Click each link once before the demo.

## Use these

| # | For | Say this | Link | Status |
|---|---|---|---|---|
| 1 | Health, the one to remember | Every 250 tons of methane is tied to about one emergency room visit for asthma, somewhere in the world. | [UN Environment](https://www.unep.org/gef/focal-areas/climate-change-mitigation/our-work/methane) | checked, our division |
| 2 | Health, right after 1 | At the rate measured at Coffin Butte, that is about one every 5 days. | [How we got it](#1-the-number-to-remember) | our math |
| 3 | Health, people nearby | A study followed 242,409 people within about 3 miles of nine landfills in Italy. More landfill gas went along with more hospital stays for breathing problems, most of all in children. | [The study](https://pmc.ncbi.nlm.nih.gov/articles/PMC5005946/) | checked |
| 3b | Health, scale | 18.6 million people live within 3 miles of a landfill that reports to EPA. 4.2 million are kids. | [2020 Census](https://www2.census.gov/programs-surveys/decennial/2020/data/01-Redistricting_File--PL_94-171/) | our count, `totalAll` in `web/data/health.json`, nobody counted twice |
| 3c | Health, next to the wind | Neighbors of a North Carolina landfill had 3.9 times the odds of a cough, runny nose, sore throat or trouble breathing when it smelled. | [The study, 2011](https://pubmed.ncbi.nlm.nih.gov/21679938/) | checked. 23 people, one landfill |
| 3d | In the news | California declared a state of emergency at Chiquita Canyon Landfill on December 24, 2026, because heat is building up under the trash. | [State of California](https://www.gov.ca.gov/2026/12/24/governor-newsom-proclaims-state-of-emergency-for-chiquita-canyon-landfill-in-los-angeles-county/) | checked. It is not about a methane leak, so never use it as one |
| 4 | Evidence | In June 2022, Coffin Butte checked its own landfill and found 6 spots over the limit. Two weeks later, EPA checked only part of it and found 61. | [State of Oregon](https://www.oregon.gov/deq/nr/202603valley.pdf) | checked |
| 5 | Evidence | 840 landfills could pick between two answers for 2023. 508 reported the lower one. That is allowed. | [The EPA rule](https://www.ecfr.gov/current/title-40/chapter-I/subchapter-C/part-98/subpart-HH/section-98.346) | rule checked, our count |
| 5b | Evidence | If a landfill does not pick, EPA's form uses the higher answer. So a lower one was picked on purpose. That is allowed. EPA: "e-GGRT will automatically select the larger of the two rounded results". | [EPA, subpart HH questions](https://www.epa.gov/ghgreporting/subpart-hh-municipal-solid-waste-landfills) | checked in search on December 25, and on EPA's own help site |
| 5d | Evidence | 169 measured landfills picked the lower answer: 469 reported, 896 measured, 1.9 times. 99 picked the higher one: 870 reported, 826 measured, 0.9 times. Kilograms an hour, on average. Both picks are allowed. | EPA reports and Carbon Mapper | our count, `node scripts/two-answers.mjs`. Sentinel-5P sees the same split at 536 more landfills: 1.4 times and 0.5 times. See the limits in `docs/learning.md` |
| 5c | Evidence | Europe's Sentinel-5P satellite also stands out at 4 of the 9 landfills with a big, solid gap, at 26 of 78 measured at 1,000 kg an hour or more, and at 4 of 1,940 spots with no landfill. It is not sure about Coffin Butte. | [Sentinel-5P on AWS](https://registry.opendata.aws/sentinel5p/) | our own work, `scripts/second-satellite/` and `data/second-satellite.json` |
| 6 | Evidence | Planes flew over about 1 in 5 open US landfills. They saw big methane leaks at half of them. | [Science, 2024](https://www.science.org/doi/10.1126/science.adi7735) | checked |
| 7 | It can work | In California, satellites have already helped stop 30 big leaks at landfills. | [State of California](https://www.gov.ca.gov/2026/10/27/governor-newsom-doubles-down-on-methane-tracking-as-trump-moves-to-weaken-pollution-protections/) | checked, the state's own count |
| 8 | Past test | In March 2026, Oregon fined Coffin Butte $3 million over how it watched and controlled its gas. The company is appealing. | [OPB](https://www.opb.org/article/2026/12/13/coffin-butte-landfill-fined-24k/) | checked |
| 9 | Why now | EPA has proposed to stop asking landfills for these reports. | [Federal Register](https://www.federalregister.gov/documents/2025/09/16/2025-17923/reconsideration-of-the-greenhouse-gas-reporting-program) | checked |
| 10 | Next | Starting in January 2027, California landfills have to find and fix a leak after the state tells them it was seen from above. | [State of California](https://ww2.arb.ca.gov/news/carb-strengthens-protections-curb-methane-emissions-landfills) | checked |
| 11 | Being honest | Not every study finds a link. One from 2026 looked at 15,605 neighborhoods in the South and found no link between living near a landfill and asthma. | [The study](https://link.springer.com/article/10.1186/s12982-026-03167-4) | checked |
| 12 | Original | Carbon Mapper finds the gas. Full Circle Future shows who lives near landfills. We add where to inspect first, who is downwind each hour, and a letter to the right office. | [Carbon Mapper](https://carbonmapper.org/about), [Full Circle Future](https://www.fullcirclefuture.org/impact-tracker-methodology) | checked, see part 4 |

### Added December 25, 2026, for the start of the demo

| Say | From | Checked |
|---|---|---|
| Methane has about 80 times the heat of carbon dioxide over 20 years | [UN Environment](https://www.unep.org/en/news-and-stories/story/methane-emissions-are-driving-climate-change-heres-how-reduce-them). Over 100 years it is at least 28 times, [EPA](https://www.epa.gov/lmop/basic-information-about-landfill-gas) | checked |
| Landfills are the third biggest source of methane from people in the US, 14.4% in 2022, about the same as 24 million cars | [EPA](https://www.epa.gov/lmop/basic-information-about-landfill-gas) | checked |
| Only farms, and oil and gas, make more | [EPA](https://www.epa.gov/ghgemissions/methane-emissions) | checked |
| Smog is tied to about 1 million early deaths a year in the world, and more methane is behind half of its rise | [Climate and Clean Air Coalition](https://www.ccacoalition.org/short-lived-climate-pollutants/methane) | checked |
| Kids are at the greatest risk from smog, because their lungs are still growing and they are outside more | [EPA](https://www.epa.gov/ground-level-ozone-pollution/health-effects-ozone-pollution) | checked |
| Methane itself does not directly hurt people's health | [Climate and Clean Air Coalition](https://www.ccacoalition.org/short-lived-climate-pollutants/methane) | checked |

### Added December 25, 2026, for the five new screens

| Say | From | Checked |
|---|---|---|
| Our spot was right on 315 of 510 days (62%) at 81 landfills. The EPA's map spot was that close on 54 (11%) | Carbon Mapper, `node scripts/leaks.mjs`, saved in `web/data/leaks.json` | our test. Right means the next day's gas started within 200 meters |
| At Coffin Butte, 19 of 21 days started at the same spot | same | our count |
| The AI's best guess was on open trash at 32 of 47 landfills it had never seen (68%). A random square is right about 1% of the time | USDA photos, `npm run trash`, saved in `web/data/trash-test.json` | our test. The answers were marked by an AI looking at the photos, not by a person. Always say so if asked |
| How many school days the wind blew to a school in 2025, out of 217 | [Open-Meteo](https://open-meteo.com/), `npm run year`, saved in `web/data/year/` | our count. Weekends, July and August are left out. Holidays are not |
| How many times normal the methane is at a school | A Gaussian plume, [the kind EPA describes](https://www.epa.gov/scram/air-quality-dispersion-modeling), `web/js/plume-math.js` | an estimate. Always say "could be off by double or half" and "not dangerous to breathe" |
| Coffin Butte until 2050: about 361,000 extra tons, about 1,450 asthma emergencies in the world, a ball 3,300 feet wide | Measured minus reported, `web/js/later-math.js` | our math. Always say "if the leak stays the same" |

**Always keep next to these:**

- Next to 1 and 2: "UN estimate for the whole world, not for people living nearby." Methane helps make ozone (smog), and smog makes asthma worse.
- Next to 3: "A link, not proof of cause."
- Next to 8: "The company is appealing."

## Fix these in the app

1. **"Lung infections in children" is not what the study says.** `HANDOFF.md` has it. The study says "acute respiratory infections", which can be the nose and throat too. Say "breathing infections in children".
2. **The December 2026 fine was not about gas.** It was for a storm water permit and two spills of dirty water. Never list it as a gas fine. Waste Dive gives the amount as $24,447. Others say "nearly $24,500" or "$24K". `data/records.md` says $24,500.
3. **"The newest year out"** in `web/js/words.js` should be "the newest year EPA has published". **Done.** The Environmental Integrity Project got the 2024 reports from EPA through a records request and [put them online](https://environmentalintegrity.org/2024-greenhouse-gas-reporting-program-data/). They are now in "About the data" for every landfill on the map, next to the 2023 number. The big numbers still use 2023, because anyone can check that on EPA's own site. With the 2024 reports, 7 of the 9 biggest gaps are still that big, and Coffin Butte goes from 12.9 to 13.2 times.
4. **The asthma count.** Always say it shows who lives there. The study in row 11 used the same kind of CDC numbers and found no link, so the app should not hint at one.
5. **Industrious Labs' landfill work is now its own group, Full Circle Future.** Name that one. It is the closest thing to this app.
6. **Oregon already knew.** EPA inspected Coffin Butte in June 2022 and June 2024. The app's list put it first in December 2024. So the past test shows the list works. It does not show we found it before anyone else.

## 1. The number to remember

Ranked by: is it true, is it a surprise, is it easy to say, does it fit this app.

| Rank | Number | Why it is here | Weak side |
|---|---|---|---|
| **1** | **250 tons of methane, about 1 emergency room visit for asthma** | It is about health, which is worth the most. The app can work it out for every landfill from its own number. Nobody expects it. | It is an estimate from computer models, for the whole world |
| **2** | **6 spots, then 61 spots, two weeks apart** | It is the whole idea of the app in one sentence, at the landfill we show first. | It is about reports, not health. Two crews, two ways of looking |
| 3 | Coffin Butte worked out two answers for 2023: 916 tons and 21,622 tons. It reported 916. The measured rate works out to about 17,000 tons a year | Very strong next to the hold bar | Needs one more sentence to explain. Allowed by the rule |
| 4 | US landfill gas fell 19% on paper from 2005 to 2022. Harvard found that was mostly landfills switching to the other way of working it out | Surprising, and from a good source | Hard to say quickly |
| 5 | Planes saw big leaks at 52% of the landfills they flew over | Simple and solid | Many judges will have heard something like it |

**Use 1 for Health and 2 for Evidence.** They do not compete.

### Number 1: asthma

- **checked.** UN Environment: every million tonnes of cut methane could avoid "approximately 4,000 asthma-related accident and emergency department visits and 90 hospitalisations per year". [Page](https://www.unep.org/gef/focal-areas/climate-change-mitigation/our-work/methane)
- **checked.** The full report behind it: "approximately 4 000 asthma-related accident and emergency department (A&E) visits and 90 hospitalizations per million tonnes of methane emitted". [Global Methane Assessment, 2021](https://www.ccacoalition.org/sites/default/files/resources/2021_Global-Methane_Assessment_full_0.pdf)
- **checked.** Same report on deaths: "prevents approximately 1 430 annual premature deaths due to ozone globally" for each million tonnes. A separate 2023 study got "over 1,400 deaths per million metric tons". [Study](https://pubmed.ncbi.nlm.nih.gov/37941800/)
- **checked.** Why it happens: "increased methane emissions are responsible for half of the observed rise in tropospheric ozone levels". [Climate and Clean Air Coalition](https://www.ccacoalition.org/short-lived-climate-pollutants/methane)
- **checked.** What ozone does: "higher daily ozone concentrations are associated with increased asthma attacks, increased hospital admissions". [EPA](https://archive.epa.gov/ttn/naaqsimp/web/html/o3health.html)

**The math.** 1,000,000 tons / 4,000 visits = 250 tons for each visit. 1,000,000 / 1,430 = about 700 tons for each early death. These are metric tons.
For any landfill: **days between visits = 250,000 / kilograms an hour / 24.**

| Rate | One visit about every | Visits a year |
|---|---|---|
| Coffin Butte, measured, 1,945 kg an hour | 5 days | 68 |
| Coffin Butte, reported, 151 kg an hour | 69 days | 5 |
| All 284 landfills on the map, measured, 239,810 kg an hour | 1 hour | 8,400 |

**Careful:** this says "if it leaked at that rate all year", and we only have certain days. Round it. Say "tied to" or "linked to". Never say one landfill sent one person to the hospital.
If a judge asks "is that people who live there?", the answer is no. Methane stays in the air for years and spreads around the world.

### Number 2: 6 and 61

- **checked.** Oregon's notice to the company: the company's check of the "entire landfill, conducted on June 9, 2022, detected only 6 exceedances of 500 ppm methane". And "on June 23, 2022, EPA monitored only a portion of the landfill and documented 61 exceedances, 21 of which were above 10,000 ppm methane". [Oregon DEQ](https://www.oregon.gov/deq/Programs/Documents/CoffinButteTV-01PEN.pdf)
- **checked, second source.** "EPA measured methane exceeding regulatory limits 61 times during its June 2022 inspection" and "the company reported finding a total of six methane exceedances". [Statesman Journal, on Yahoo](https://www.yahoo.com/news/methane-leaks-coffin-butte-landfill-120124048.html)
- **checked again.** The state's order of March 11, 2026 repeats the 61 against 6. The state's reason: the company left large areas out of its checks, so it found far fewer spots than EPA did. [Order](https://www.oregon.gov/deq/nr/202603valley.pdf)
- In June 2024 EPA went back, checked part of it again, and found 41. The company's own check in March 2024 found 11.
- The company's side: a filing for it says about 10 of the 61 were in a spot where it was building new gas pipes at the time. **One source**, a letter in the Benton County record.
- Be fair: the state says these spots "are not violations in and of themselves". They mean a fix is needed. The company has said it will work with the state.
- It is not only one landfill. Industrious Labs read EPA inspections of 29 landfills in 8 states. At 48% of them, inspectors found many leaks where the landfill had reported few or none. **One source**, and those 29 were not picked at random. [Grist](https://grist.org/regulation/landfill-emissions-methane-inspections/)

### Numbers 3 and 4: two answers

- Coffin Butte's two answers, and the 840 and 508, are **our own count** from the EPA reports saved in `data/raw/landfills.json`. EPA's site is blocked here, so they were not looked up again.
- **checked, close match.** A Harvard paper also counts 840 landfills that "had the flexibility to report their emissions either with the recovery-first or generation-first model". 570 took the first, 219 the second. [Paper](https://arxiv.org/html/2408.10957v1)
- **checked.** Same paper: the 19% drop "reflects an increasing preference for the recovery-first model by the reporting landfills, rather than an actual emission decrease".
- Our count: these 840 reported 2.44 million tons for 2023. If each had reported its higher answer, it would be 5.20 million, about 2.1 times as much. The higher answer is not always the right one.

### Number 5 and other studies of how far off reports are

| Study | What it says | Status |
|---|---|---|
| Cusworth and others, Science, 2024 | "significant point-source methane emissions at 52% of sites". "Aerial emission rates were a factor 2.7 higher" than EPA reports. It covers about 20% of open US landfills. [Press release](https://www.eurekalert.org/news-releases/1038910) | checked |
| The same study, told by Carbon Mapper | "1.4 times higher". The paper has both numbers, for different groups of landfills. If you need one, say "1.4 to 2.7 times". [Phys.org](https://phys.org/news/2024-03-landfill-source-emissions-outsized-impact.html) | checked, two numbers |
| Harvard, 2024 | "methane emissions from landfills are 51% higher compared to EPA estimates". For 70 single landfills, the middle one was 77% higher than its report. [Harvard](https://seas.harvard.edu/news/epa-underestimates-methane-emissions-landfills-urban-areas), [paper](https://acp.copernicus.org/articles/24/5069/2024/) | checked |
| Harvard, 2024, on gas pipes | EPA assumes pipes catch 75% of the gas, "but we find that it's actually much closer to 50%" | checked |
| This app | The middle landfill on our map with 4 or more gas days measured 1.45 times its report. That sits close to the 1.4 above | our count |

**How many have been measured?** Carbon Mapper told the Senate in January 2024 that since 2016 it had flown "over 300 of roughly 1200 open landfills in the US" and found large leaks "at over 200 of these sites". [Testimony](https://www.epw.senate.gov/wp-content/uploads/meetings/03C479FC-5267-497B-99FA-2278F02771DA/01-31-2024%20Scarpelli%20Testimony.pdf) **checked.** Satellites have looked at more since then.

**EPA's own warning.** In September 2024 EPA put out two alerts. "More than 100 EPA inspections over the past three years reveal that many MSW landfill operators are not complying". Some spots were "100 times higher than the regulatory limit". [EPA](https://19january2025snapshot.epa.gov/enforcement/enforcement-alert-epa-finds-msw-landfills-are-violating-monitoring-and-maintenance), [Waste Dive](https://www.wastedive.com/news/epa-warns-landfill-owners-gas-monitoring-collection-enforcement-alert/728128/) **checked.**

## 2. Claims already in the app

| Claim | Right? | What the source shows |
|---|---|---|
| 242,409 people, nine landfills in Lazio, Italy, hydrogen sulfide | **Yes, checked** | "The cohort included 242 409 individuals", living "within 5 km of the nine MSW landfills". 5 km is 3.1 miles, about the same circle the app draws. [Study](https://academic.oup.com/ije/article/45/3/806/2572780) |
| More hospital stays for breathing problems, most of all children | **Yes, checked, and the effect is small** | All ages, about 2% more: "HR = 1.02, 95% CI 1.00-1.03". Children 0 to 14 with breathing infections, about 6% more: "HR = 1.06, 95% CI 1.02-1.11". That is for each step up in gas |
| Methane counts 28 times carbon dioxide over 100 years in EPA rules | **Yes, checked** | Table A-1 lists 28 since January 1, 2025. Before that it was 25. [EPA rule](https://www.law.cornell.edu/cfr/text/40/appendix-Table_A-1_to_subpart_A_of_part_98) |
| About 80 times over 20 years | **Yes, checked** | "Over 20 years, the methane would trap about 80 times as much heat as the CO2." [MIT](https://climate.mit.edu/ask-mit/why-do-we-compare-methane-carbon-dioxide-over-100-year-timeframe-are-we-underrating). The UN climate panel's 2013 table says 84 |
| A typical car makes 4.6 tons a year | **Yes, checked** | "A typical passenger vehicle emits about 4.6 metric tons of carbon dioxide per year." Tailpipe only. [EPA](https://www.epa.gov/greenvehicles/greenhouse-gas-emissions-typical-passenger-vehicle) |
| $3 million fine, March 2026 | **Yes, checked** | $3,016,128 on March 11, 2026. "the largest civil fine that the agency has ever issued". It was for checking its surface badly, leaving out large areas, and not running its gas controls steadily. [Oregon DEQ](https://www.oregon.gov/deq/nr/202603valley.pdf) |
| It is being appealed | **Yes, checked** | The state's own slides list the company's appeal on March 27, 2026. In December 2026 a state spokesperson said the company has appealed and the case is not settled. [Slides](https://www.oregon.gov/deq/Programs/Documents/CoffinButteHearingSlides2026.pdf), [Capital Chronicle](https://oregoncapitalchronicle.com/2026/12/11/state-fines-coffin-butte-landfill-among-largest-in-state-24k-on-top-of-3m-earlier-this-year/) |
| $24,500 fine, December 2026 | **Almost, and it is not about gas** | $24,447. Storm water permit and dirty water spills. [Waste Dive](https://wastedive.com/news/regulators-eye-violations-at-washington-oregon-landfills/886581/) |
| Landfills with gas collection work out the leak two ways and pick | **Yes, checked** | "Choose the methane emissions from either Equation HH-6 or Equation HH-8 of this subpart that best represents the emissions from the landfill." EPA's form takes the larger one if nobody picks. [Rule](https://www.ecfr.gov/current/title-40/chapter-I/subchapter-C/part-98/subpart-HH/section-98.346) |

## 3. Health studies near landfills

Say **linked**, never caused.

**Found a link**

| Study | What it found | Limits |
|---|---|---|
| Italy, 2016, 242,409 people | See part 2 | The gas was worked out by a model, not measured at each home. A UK review rated it medium quality |
| North Carolina, 2011, people next to one landfill | Neighbors kept a diary twice a day for 14 days. When wind blew from the landfill and the gas went up, the smell got stronger. When it smelled, the odds of a cough, runny nose, sore throat or trouble breathing were 3.9 times higher (2.2 to 7.0), and the odds of changing plans for the day were 9 times higher (3.5 to 23.5). [Study](https://pubmed.ncbi.nlm.nih.gov/21679938/) | Small: 23 people, one landfill. Trouble breathing on its own was not clear (1.9, from 0.9 to 4.2) |
| Britain, 2001, 9,565 landfills | Low birth weight about 5% more common within 2 km: "1.05 (1.047 to 1.055)". [Study](https://pubmed.ncbi.nlm.nih.gov/11509424/) | The authors say there is no known cause and other things could explain it |

**Found no link**

| Study | What it found |
|---|---|
| Southern US, 2026, 15,605 neighborhoods, 10 states | "Asthma prevalence was not associated with landfill proximity at any distance." It used CDC PLACES. [Study](https://link.springer.com/article/10.1186/s12982-026-03167-4) |
| Bridgeton, Missouri, survey in 2016 of homes near a burning landfill | Asthma 26.7% near it, 24.7% farther away, too close to call. More people near it had attacks of short breath. [Study](https://www.sciencedirect.com/science/article/abs/pii/S0013935118302779) |
| Britain, 2002, same 9,565 landfills | "no excess risks of cancers of the bladder and brain, hepatobiliary cancer or leukaemia". [Study](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC2375392/) |
| UK health agency review, 2024, hydrogen sulfide | The studies on children "did not suggest an association" with long-lasting breathing problems. [Review](https://assets.publishing.service.gov.uk/media/675ab0e17e419d6e07ce2b8e/Chronic_low-level_exposure_to_hydrogen_sulphide_and_adverse_health_outcomes_rapid_review.pdf) |

**One fair sentence:** "The evidence is mixed. Some studies link landfill gas to breathing problems nearby, and some find nothing. The link between smog and asthma is much better known." This is our reading.

## 4. How this is different

Their own sites could not be opened here. "Did not see" means it did not come up in search. It does not mean they do not have it.

**Carbon Mapper.** A nonprofit. Its words: "Our mission is to drive greenhouse gas emission reductions by making methane and carbon dioxide data accessible and actionable." It finds the gas in readings from satellites (built and run by Planet) and planes, and our gas readings come from it. It also tells states and landfills about leaks directly, which is stronger than a letter. By November 30, 2026 it counted over 700 notices and 77 confirmed fixes, for all kinds of sites. Did not see: people nearby in the ranking, wind by the hour, or a letter anyone can send. [About](https://carbonmapper.org/about), [2026 review](https://carbonmapper.org/articles/2026-year-in-review)

**GHGSat.** A company that sells methane readings from its own satellites and planes. It can see leaks "as small as ~100 kg per hour". It has worked with EPA on 60 North American landfills, and its pictures helped a landfill in Madrid find leaks. Its customers include landfill companies and governments. Did not see: a free tool for neighbors, or a ranking by people. [Landfills](https://www.ghgsat.com/en/markets/waste-management/), [Madrid](https://www.esa.int/Applications/Observing_the_Earth/FutureEO/Space_for_our_climate/Satellites_help_tackle_landfill_methane_leaks)

**EDF.** Its Landfill Methane Map already compares satellite readings with EPA reports ("67% of landfills have emissions exceeding levels reported to the EPA") and says about 2 million people live within a mile of a landfill. It also counts landfills with violations in overburdened neighborhoods. So reports against space is **not** new, and we should say so. The page says its data was last updated in March 2024. Its satellite, MethaneSAT, lost power in June 2025. Did not see: wind by the hour, where to inspect first, a letter, or a past test. [Map](https://landfills.edf.org/), [MethaneSAT](https://www.edf.org/media/methanesat-loses-contact-satellite)

**RMI WasteMAP.** A free world map of landfill methane, made with Clean Air Task Force. It mixes measured, modeled and reported numbers, and lets a city or landfill try out fixes and see the change. It uses Climate TRACE estimates for single sites, so it **does** give a number for landfills nobody measured. Did not see: people nearby, wind, or a letter. [WasteMAP](https://wastemap.earth/), [RMI](https://rmi.org/resources/waste-methane-assessment-platform/)

**Climate TRACE.** Estimates pollution from millions of places in the world, landfills too, using models. So it also **does** guess at landfills nobody measured. In 2025 it added maps of who is in the path of soot from power plants, factories, ports, refineries and mines. So showing who is downwind is **not** new either. Landfills were not on that list. A 2025 study found almost no match between its landfill numbers and satellite readings one by one (r = 0.18). [Air pollution FAQ](https://climatetrace.org/news/plumes-frequently-asked-questions), [Study](https://www.nature.com/articles/s41586-025-09683-8)

**Industrious Labs, now Full Circle Future.** The closest one. Its Waste Impact Tracker covers more than 2,600 US landfills, with Carbon Mapper gas, EPA reports, and the health and income of people within 5 miles. So gas **and** people on one map is **not** new. Did not see: one list of where to inspect first, wind by the hour, a letter, or a past test. [How it works](https://www.fullcirclefuture.org/impact-tracker-methodology)

| | Gas from above | Against reports | People nearby | Inspect first list | Wind by the hour | Letter to the right office | Test on the past | Guess for unmeasured |
|---|---|---|---|---|---|---|---|---|
| Carbon Mapper | yes | in studies | did not see | did not see | did not see | tells offices itself | did not see | did not see |
| GHGSat | yes, sold | in studies | did not see | did not see | did not see | did not see | did not see | did not see |
| EDF | yes | **yes** | **yes** | did not see | did not see | did not see | did not see | did not see |
| WasteMAP | yes, shown | side by side | did not see | did not see | did not see | did not see | did not see | **yes** |
| Climate TRACE | uses models | in studies | **yes**, not for landfills | did not see | a sample day, not for landfills | did not see | did not see | **yes** |
| Full Circle Future | yes, shown | shows both | **yes** | did not see | did not see | did not see | did not see | did not see |
| This app | shows Carbon Mapper's | yes | yes | yes | yes | yes | yes | only if it passes its test |

**Fair way to say it:** "Good maps already exist. We used one of them. What we add is the next step: where to go first, who is in the wind right now, and a letter you can send."

### The table in the demo

Checked on each tool's own site on December 25, 2026. An empty spot means we did not find it there. It does not prove they lack it.

- [Carbon Mapper](https://carbonmapper.org/about) and [GHGSat](https://www.ghgsat.com/en/markets/waste-management/) measure the gas. We do not, and the table says so.
- [EDF's map](https://landfills.edf.org/) and [Full Circle Future](https://www.fullcirclefuture.org/impact-tracker-methodology) compare it with reports and show who lives nearby.
- GHGSat flags spots inside one customer's site to follow up on. That is not a public list of which landfill to inspect first.
- Carbon Mapper has compared some landfills with their reports in a study, so the note under the table says that.

## 5. Has this ever worked?

Yes. No landfill case here comes with a clean "this much gas was cut" number, so do not give one.

| Case | What happened | Status |
|---|---|---|
| **California's satellite program** | "Today, that tally has grown to 50 large leaks, including 20 leaks at oil and gas facilities and 30 at landfills." October 27, 2026. [State](https://www.gov.ca.gov/2026/10/27/governor-newsom-doubles-down-on-methane-tracking-as-trump-moves-to-weaken-pollution-protections/) | checked. The state's own count. On October 1 the state air board's chair had said 18, so the way of counting may have changed |
| **California flights, 2020 to 2023** | Planes found leaks, the state told the landfills, and about half of the leaks got fixed, though nobody had to. [Canary Media](https://www.canarymedia.com/articles/methane/state-landfill-emissions-rules). The state says nearly half of the methane seen in 2020 and 2021 could be cut. [State](https://ww2.arb.ca.gov/our-work/programs/californias-methane-research-program/airborne-remote-sensing-methane) | one source for "fixed about half" |
| **Sunshine Canyon, Los Angeles** | A NASA plane saw huge plumes in fall 2016. The team told the landfill, which found bad cover and gas pipes and fixed them. By October 2017 there was less gas. Smell complaints fell too: "correlated with a 55-60% reduction in community odor complaints". [NASA](https://earthobservatory.nasa.gov/images/148806/mapping-methane-emissions-in-california), [Carbon Mapper](https://wastemethane.carbonmapper.org/) | checked for the fix, one source for the 55-60%. **Not solved for good.** Public comments say complaints rose again after 2022 |
| **Near Monterey, California** | The landfill and Carbon Mapper watched its gas from above while it added gas wells and cover. New wells and cover cut the gas quickly. [Study](https://pmc.ncbi.nlm.nih.gov/articles/PMC13872266/) | checked, no amount seen |

If you want one sentence with health in it: "At one Los Angeles landfill, a NASA plane found the leak, the landfill fixed it, and smell complaints dropped by more than half." Say "after 2016" next to it, because they came back later.

## 6. What happens after someone reports a leak

| Where | Now | Status |
|---|---|---|
| **EPA, whole country** | There is a "super emitter" program for big leaks seen from above, but only for oil and gas. Landfills do not have to act when one is seen from above. On October 29, 2026 EPA proposed to end the program. It is not final. [Federal Register](https://www.federalregister.gov/documents/2026/10/29/2026-22082/additional-reconsideration-standards-of-performance-for-new-reconstructed-and-modified-sources-and) | checked |
| **EPA reports** | In September 2025 EPA proposed to "remove the reporting requirements of subpart HH", the landfill part. Not final. 2025 reports are now due March 10, 2027, and groups sued over the delay in October 2026. [Deadline](https://www.federalregister.gov/documents/2026/10/14/2026-20982/extending-the-reporting-deadline-under-the-greenhouse-gas-reporting-rule-for-reporting-year-2025-to), [Lawsuit](https://www.edf.org/media/groups-file-lawsuit-challenging-delay-greenhouse-gas-reporting-program) | checked |
| **California** | New rule passed November 20, 2025, starts January 1, 2027. After the state tells a landfill that gas was seen from above, it has to look for the leak, fix it and report back. Until then it is a choice. The state expects the whole rule to cut about 17,000 tons of methane a year. [State](https://ww2.arb.ca.gov/news/carb-strengthens-protections-curb-methane-emissions-landfills), [Overview](https://ww2.arb.ca.gov/sites/default/files/2025-10/LMR_Overview_October%202025_EJAC.pdf), [Final approval](https://ca-rta.org/oal-approves-amendments-to-the-landfill-methane-regulation/) | checked. Did not find how many days they get |
| **Colorado** | Rule passed December 18, 2025, started February 14, 2026. Once the state hears about a plume, it has 7 business days to tell the landfill. The landfill has 5 days to look into it, then 15 days to report what it found and fixed. The state also hired Carbon Mapper for $1.5 million through June 2027. [Rule](https://natlawreview.com/article/colorado-adopts-new-state-regulations-methane-emissions-landfills), [Contract](https://www.wastedive.com/news/colorado-carbon-mapper-partnership-monitoring-fugitive-methane-emissions/876944/) | checked, one source for the 5 and 15 days |
| **Oregon** | Senate Bill 726 passed in June 2025. It makes landfills in Benton County, which means Coffin Butte, look for methane with drones, planes or satellites, starting in 2027. [High Country News](https://www.hcn.org/articles/an-oregon-law-tries-to-tackle-garbage-gases/), [Bill](https://olis.oregonlegislature.gov/liz/2025R1/Downloads/MeasureDocument/SB726/B-Engrossed) | passing checked. Could not see the governor's signature or the final state rules |

**Short version to say:** "In Colorado, and soon in California, a landfill has to act when a leak is seen from above. We found no rule like that for the whole country, so a letter is still a good way to start."

## 7. Pace, from teams that won

Pace only. Thin results: nobody posted a minute by minute plan of a winning demo.

| Who | What they said or did | What to take |
|---|---|---|
| Cal Hacks 12, 1st of 695 projects, 2025. [Blog](https://blog.dylanlu.com/cal-hacks-12/) | Put nearly all their effort into one user's story and the demo. Took out the part that broke most often. Kept a saved backup | One person, one city, one landfill. Cut anything that is shaky |
| A 22-time winner. [Devpost](https://info.devpost.com/blog/user-story-nathan) | About 60% explaining, 40% showing. Talk slowly enough to follow | Let the hold bar finish before talking again |
| HackUVA grand prize. [Guide](https://www.nicksingh.com/posts/win-hackathons-a-how-to-guide) | Say it in a few words, then one sentence, then two minutes | Have a five word version ready |
| Nvidia hackathon grand prize, 1st of 20. [Blog](https://blog.nota.ai/insights/nemotron-hackathon-winner) | Five minutes on stage, all spent on one idea. The rest was behind a QR code | Put extra tabs behind the Live button |
| 81 judged winners, read by one developer. [Post](https://dev.to/arknetdigital/we-read-all-91-winning-projects-from-9-devpost-hackathons-here-is-what-they-had-in-common-4ada) | 79 of 81 had a demo video | Record one as a backup |

A common split in the guides for 3 minutes: 30 seconds on the problem, 90 seconds live, 30 on how it works, 30 on what is next.

## Could not check, so do not use

- How much gas any one landfill fix cut, in tons.
- "775,000 asthma hospital visits" is real (UN, if methane is cut 45%), but it is for all methane in the world. Do not put it next to landfills.
- "10 leaks fixed equals 18,000 cars" is real, but all 10 were oil and gas sites.
- Which landfill in the US leaks the most. Lists do not agree.
- Any claim to be first at anything.
