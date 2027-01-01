# Lab book: guessing where to measure next

Most landfills have never been measured from above. This is a record of every way we tried to guess which of them leak the most, including what failed.
Everything is learned again from the saved files by `node scripts/predict.mjs` (about 15 seconds, no internet). The same files always give the same numbers.

## The answer

A simple model beats both plain guesses, "same as reported" and "same as the average". It is much better at putting landfills in order than at naming the exact amount.

| 284 landfills, whole states hidden, 10 different splits | Gas found by first 50 | Right in top quarter (71) | Rank match | Off by |
|---|---|---|---|---|
| **Our model** | **36%** (34 to 37) | **40** (38 to 42) | **0.52** (0.49 to 0.53) | **1.95 times** (1.88 to 2.02) |
| Same as reported | 25% | 32 | 0.35 | 2.11 times |
| Same as the average landfill | 18% | 18 | 0 | 2.25 times |
| Reported times one number | 25% | 32 | 0.34 | 2.11 times |
| A straight line on reported | 25% (23 to 26) | 32 | 0.32 | 2.01 times |
| Higher of its two EPA answers, times one number | 32% (32 to 33) | 37 | 0.43 | 2.01 times |
| Gas its trash makes by EPA's formula, times one number | 30% (29 to 31) | 36 | 0.45 | 2.09 times |
| Random order | 18% | 18 | 0 | |
| A perfect list | 49% | 71 | 1 | 1 |

How to read it:

- **Gas found by first 50:** send planes to the 50 landfills on top of the list. This is how much of all the measured gas they find.
- **Rank match:** 1 is the perfect order, 0 is no better than luck.
- **Off by:** half the guesses are closer than this, half are farther off. 2 times means half as much or twice as much.
- The numbers in brackets are the lowest and highest of the 10 splits.

**Do not compare these with run 1.** Run 1 had 236 landfills and found 40% (reports 31%, random 21%). With more landfills, any 50 of them hold a smaller share. The lead over the reports went from 9 points to 10.

### Is the win real, or luck?

We shuffled the states 2,000 times and scored both lists again each time. This is how far ahead the model is in 9 out of 10 shuffles.

| Compared with | Gas found | Rank match | Off by |
|---|---|---|---|
| Same as reported | 5 to 15 points more | 0.06 to 0.28 better | 0.07 worse to 0.46 better |
| Reported times one number | 5 to 15 points more | 0.07 to 0.29 better | 0.07 worse to 0.43 better |
| Higher of its two EPA answers | 1 point less to 7 more | 0.03 to 0.13 better | 0.07 worse to 0.20 better |
| Gas its trash makes by EPA's formula | even to 9 points more | even to 0.11 better | 0.05 worse to 0.32 better |

So the win over the reports is clear for finding gas (ahead in 99.8% of the shuffles) and for the order. It is likely but not certain for the exact amount.
**Two single EPA numbers do nearly as well alone.** The model is ahead of the higher answer in 88% of the shuffles for gas found, and ahead of EPA's formula in 94%. Likely, not certain.

### A second test, on landfills left out of everything

EPA holds two spots on the map for most landfills, one in the gas reports and one in its landfill list. For 198 of 1,125 they are more than 2 km apart. 44 landfills had been measured since 2023, but nobody matched the gas to them, because the spot in the gas reports was off.
The model was finished in run 1 before it was scored on these 44. Now that they are on the map, `scripts/predict.mjs` still runs this test every time: it learns from the other 240 only, then guesses the 44.

| 44 landfills the model never saw | Gas found by first 9 | Right in top quarter (11) | Rank match | Off by |
|---|---|---|---|---|
| **Our model** | **49%** | **8** | **0.54** | **1.88 times** |
| Same as reported | 28% | 4 | 0.44 | 1.95 times |
| Higher of its two EPA answers, times one number | 44% | 6 | 0.48 | 2.10 times |
| Random order | 20% | 3 | 0 | |
| A perfect list | 55% | 11 | 1 | 1 |

First 9 is about the same share as first 50 out of 240. Be careful with this one:

- It is small. Shuffled, the lead over the reports runs from 1 point less to 32 points more.
- The lead is at the top of the list. In run 1, by the first 20 it was gone.
- Some of the 44 are in states the model learned from.

## How it works

1. **What it learns:** the logarithm of the average measured gas, so being off by two times counts the same at a small and a big landfill.
2. **Who counts more:** a landfill measured on more days, but gently. One day counts 0.5, three days 0.75, ten days 0.91.
3. **The model:** ridge regression, a weighted sum that is held back so no single input gets a big say.
4. **What it looks at (15 inputs):** newest and average report, the higher of its two EPA answers, gas made, caught and not caught (EPA equations HH-1, HH-4 and HH-5), gas flow, wells, area, open or closed, trash taken in per year, trash held, usual rain, usual temperature.
5. **What pushes a guess up most:** trash taken in per year, rain, gas made by EPA's formula, the higher of its two answers, and warmth. The newest report hardly matters once those are known.

### How the test is kept honest

- Whole states are hidden together (8 groups), so neighbors never leak into the test.
- The set of inputs and how hard to hold the model back are both chosen again inside the training states each time, never by looking at the hidden ones. In 80 rounds it picked "reports, EPA and weather" 71 times, "reports and EPA" 6 times, and "plus people" 3 times.
- A test in `test/learn.test.mjs` changes the answers of one hidden state and checks that its guesses do not move.
- Nothing from the measuring is an input: not days, not where gas was seen, not whether anyone looked.
- The guesses were worked out a second time in Python. The biggest difference was 0.00000000000001.
- The low and high ends come from held-out misses, set to hold the truth 8 times out of 10. In the test the truth was inside 79% of the time (78 to 81), and for the 44 left-out landfills 35 of 44 times.

### What is not fully clean

The groups of inputs were put together after a first look at how columns line up with measured gas, by us and by whoever made `data/features.json`. Using every input with no picking at all scores 0.52 and 39%, nearly the same, so this did not make the difference. Letting the computer pick inputs one by one did much worse.

## Tries in run 2, on 284 landfills

Each source was written down in full before any score was looked at. All use the same 10 splits as the table at the top. Today's model finds 35.6% (34.1 to 36.7), rank match 0.515, off by 1.95 times.

**The ground from above, read again at the right spot.** Run 1 left these columns out because the spot in the gas reports was wrong for many landfills nobody had measured. With EPA's better spot that is mostly fixed (no hill at 2.8% of measured landfills and 3.3% of others the same size). They still do not help.

| Try | Found by 50 | Rank match | Off by | What we decided |
|---|---|---|---|---|
| Weather and people read at the better spot | 34.9% | 0.50 | 1.99 | no gain |
| Plus how much it has piled up (USGS maps, old and new) | 34.4% | 0.50 | 1.99 | no |
| Plus how high it stands | 34.9% | 0.50 | 1.99 | no |
| Plus bare ground in 2021 (ESA WorldCover) | 36.5% (35.3 to 37.8) | 0.52 | 2.01 | **closest, still no.** Ahead in only 62% of the shuffles, and the amount is off by more |
| Plus all three | 35.3% | 0.50 | 2.03 | no |
| Plus bare ground now (Sentinel-2, 2024 and 2025) | 35.0% | 0.50 | 1.99 | no |
| Plus piled up, height and bare ground now | 34.9% | 0.50 | 1.99 | no |
| Plus piled up since about 2013 | 34.9% | 0.50 | 1.99 | no |

**Methane seen by another satellite.** Europe's Sentinel-5P passes over every place, every day, so it does not give away who was measured. It is blurry: one pixel is about 5 by 7 km, and a leak of 2,000 kg an hour adds only about 1 part per billion. So we added up 10,303 orbits from 2019 to 2026 and followed the wind. The first five rows use 2023 to 2026.

| Try | Found by 50 | Rank match | Off by | What we decided |
|---|---|---|---|---|
| Methane over the landfill minus around it | 35.4% | 0.51 | 1.98 | no. Mostly shows bright or dark ground |
| Downwind minus upwind | 36.0% | 0.51 | 1.96 | no gain |
| A fit that follows the wind | 35.8% | 0.51 | 1.98 | no gain |
| The first and the third together | 35.9% | 0.51 | 1.99 | no gain |
| The wind fit in plain kilograms | 36.2% (34.8 to 37.3) | 0.51 | 1.96 | highest gas found, but far inside the spread |
| Over minus around, not held back | 35.5% | 0.51 | 1.98 | no |
| The wind fit, 2019 to 2026 | 36.0% | 0.51 | 1.96 | no gain, even with twice the years |
| The wind fit with the town taken out, 2019 to 2026 | 36.1% | 0.51 | 1.99 | no gain |
| Same, but the recipe chooses if it wants it | 36.0% | 0.51 | 2.01 | no gain |

With shuffled answers it fell to luck, so nothing leaked. **On its own, with no paperwork at all, this satellite puts the measured landfills in order about as well as their own EPA reports do** (rank match 0.36 against 0.35). The model already knows most of what it can say, so it adds nothing there.

**Columns nobody had used yet in EPA's landfill list.** Written down first, then scored once.

| Try | Found by 50 | Rank match | Off by | What we decided |
|---|---|---|---|---|
| Plus how often the landfill pumps its liquid back into the trash, which makes it rot faster | 35.4% | 0.51 | 1.95 | no gain |
| Plus how the gas system runs: how full, methane strength, wells per acre, open vents | 33.1% | 0.50 | 1.98 | worse |
| Plus years left until it closes | 35.7% | 0.51 | 1.96 | no gain |
| Plus all of those | 33.1% | 0.49 | 1.98 | worse. More columns than 284 landfills can teach |

**Mixing our guess with a simpler order, half and half.** Written down first, then scored once. Places in line were averaged.

| Try | Found by 50 | Rank match | What we decided |
|---|---|---|---|
| Our guess alone, as it is today | 35.6% | 0.52 | kept |
| Half ours, half the reports | 31.7% | 0.48 | worse |
| Half ours, half the higher of the two EPA answers | 34.3% | 0.50 | no gain |
| Half ours, half the gas EPA's formula says the trash makes | 34.3% | 0.51 | no gain |

## Which answer a landfill picks says a lot

This came out of the try above. The higher of the two EPA answers finds more gas (32% by landfill 50) than the reports do (25%). So we split the measured landfills by which answer they picked. Run it again with `node scripts/two-answers.mjs`.

| Measured landfills | Picked the lower answer | Picked the higher answer |
|---|---|---|
| How many | 169 | 99 |
| Reported, average kilograms an hour | 469 | 870 |
| Measured, average kilograms an hour | 896 | 826 |
| **Measured, against the report** | **1.9 times** | **0.9 times** |
| Same, for the landfill in the middle | 1.6 times | 0.8 times |
| Same, without the 20 biggest leaks | 1.5 times | 0.9 times |
| Same, only landfills measured on 5 days or more | 1.9 times | 0.9 times |
| Same, outside California | 1.9 times | 0.9 times |
| Same, only ones that reported 200 to 500 | 2.3 times | 1.6 times |
| Same, only ones that reported 500 to 1,000 | 1.9 times | 1.2 times |
| Same, only ones that reported 1,000 or more | 0.9 times (16 landfills) | 0.7 times |
| Range when whole states are shuffled 4,000 times | 1.7 to 2.3 | 0.8 to 1.1 |

The lower side was ahead in every one of the 4,000 shuffles.

**Then we asked a satellite that had no part in finding this.** Sentinel-5P has a number for 536 more landfills with two answers, none of them in our plane data.

| No plane data | Picked the lower answer | Picked the higher answer |
|---|---|---|
| How many | 317 | 219 |
| Reported, average kilograms an hour | 143 | 376 |
| Seen by the second satellite, average | 198 | 178 |
| **Seen, against the report** | **1.4 times** | **0.5 times** |
| Range when whole states are shuffled 4,000 times | 0.9 to 1.8 | 0.3 to 0.6 |

One side reported 2.6 times as much as the other, and the satellite sees about the same gas at both. It is not just blur, because its number grows with the landfill: 28, 200 and 368 from the smallest third to the biggest on the lower side, and 28, 104 and 403 on the higher side. At landfills that reported about the same (297 and 277), it sees 368 where they picked the lower answer and 104 where they picked the higher one. It is rough for any one landfill, and it seems to read a little low, so trust the difference between the two sides more than the exact times.

What it does not prove:

- **Part of it is only that small reports look worse.** When both sides reported about the same, the lower side is still ahead, but by less: 1.9 against 1.2 times, not 1.9 against 0.9.
- Part of this is plain math. The lower of two rough numbers is often too low, and the higher one is often too high. That is a reason not to let anyone pick, but it is not proof that anyone cheated. Both picks are allowed.
- The higher answer is not simply right. For the 169, it averages about 1,340, which is 1.5 times what was measured. The truth is in between.
- These are only landfills where gas was seen at least once, so both sides may look leakier than all landfills are.
- A Harvard paper already says the drop in reported landfill methane comes from which answer landfills pick, not from less gas ([paper](https://arxiv.org/html/2408.10957v1)). In one search we did not find anyone who split measured landfills this way. That is not proof that nobody has.

**Telling the model which answer each landfill picked.** Written down first, then scored once. No gain, because it already sees the report and the higher answer.

| Try | Found by 50 | Rank match | Off by | What we decided |
|---|---|---|---|---|
| Plus "picked the lower one" | 35.5% | 0.50 | 1.96 | no gain |
| Plus how far apart its two answers are | 35.8% | 0.51 | 1.96 | no gain, ahead in only 28% of the shuffles |
| Plus both | 35.2% | 0.50 | 1.96 | no gain |

## A second satellite checks our work

That satellite does not help the model, but it makes a good judge, because it knows nothing about our data. The code is in `scripts/second-satellite/` and the results are in `data/second-satellite.json`.

**How.** 10,303 orbits, 2019 to 2026. For each place we find the leak that best explains how the methane moves when the wind turns, after taking out bright ground, which stays put. We work it out two ways, one of them with a wide source around the landfill for the town or gas wells nearby. We only call it sure when both are at least 3 times their own error. That rule was written down before the next step.

**Is it any good?** We ran the same thing on spots with no landfill, twice. The first 800 were random spots at least 30 km from any reporting landfill. Then we noticed that landfills are closer to towns than random spots are, and towns have gas of their own. So we picked 1,200 new spots, each with about as many people within 10 km as a real landfill. Before running it, we wrote down that landfills had to stand out at least 5 times as often, or the satellite would come off the screen.

| Places | With a number | Sure | Share |
|---|---|---|---|
| First test: random spots with no landfill | 756 | 3 | 0.4% |
| Second test: spots with no landfill and as many people nearby | 1,184 | 1 | 0.1% |
| All landfills | 1,090 | 59 | 5.4% |
| Landfills measured by planes and satellites | 277 | 46 | 16.6% |
| Measured at 1,000 kg an hour or more | 78 | 26 | 33.3% |

So when it is sure, there is nearly always extra gas. The three spots that fooled it the first time are in coal country in Virginia, rice country in California and oil country in Texas. All three of those make methane. On screen we add both tests up: 4 of 1,940. When it is not sure, that means nothing: it misses two out of three big leaks. It cannot tell a landfill from a coal mine or a big farm next door.

**What a skeptic would say, and they would be right:**

- A landfill cannot take methane out of the air. Still, one of our two ways gives a clear number below zero at 9 of 1,090 landfills. Both ways do at 1 (Arden, PA). So the real errors are bigger than the ones we work out, and a few of the sure ones are probably wrong.
- 16 of the 59 sure landfills have another reporting landfill within 15 km, and this satellite cannot tell those two apart. The app says so. Our empty spots are all at least 20 km from a landfill, so the test does not cover this.
- It sees methane coming from around a place. It does not say the landfill reported too little. The list of leads only holds the ones that are above their report by at least 2 times the error.
- It is not sure about Coffin Butte (470, give or take 300).

**What it says about our guesses.** This check was also written down first. 456 landfills with no public measurement, close enough to what the model knows:

| Order | Average at the first 50, against the average of all | Rank match |
|---|---|---|
| Our guess | 2.2 times | 0.26 |
| Going by the reports | 2.0 times | 0.14 |
| Gas made by EPA's formula | 1.9 times | 0.19 |

Our order matches the satellite better than the reports do in 99.5% of 2,000 shuffles of the states. At the first 50 it is a tie: ahead in only 64%. If we count the 288 landfills we refuse to list, it is a tie on both.

## Every try in run 1

All with whole states hidden, 236 landfills. "Set" rows use the inputs of the final model plus or minus what is named. These were explored in Python on the same 10 splits, with settings fixed ahead, so they run a little higher than the honest score above.

| Try | Off by | Rank match | Found by 50 | What we decided |
|---|---|---|---|---|
| Ridge, reports only | 1.91 | 0.44 | 34% | not enough |
| Ridge, reports and EPA numbers | 1.93 | 0.50 | 35% | better order, same gas found |
| **Ridge, plus rain and warmth** | 1.90 | 0.54 | 41% | **kept.** Weather is the biggest step up |
| Ridge, plus people nearby | 1.87 | 0.54 | 41% | no gain |
| Ridge, everything on paper (trend, owner, age, space) | 1.90 | 0.52 | 39% | a bit worse |
| Ridge, people and ground from space | 1.93 | 0.56 | 40% | **left out on purpose, see below** |
| Ridge, everything and ground from space | 1.95 | 0.54 | 38% | left out, same reason |
| Ridge, plus inspections and fines | 1.88 | 0.56 | 40% | left out. An inspection may have happened because a plane saw gas |
| Ridge, plus Climate TRACE | 1.90 | 0.54 | 41% | no gain, and it may be built from plume data |
| Gaussian process, two settings | 1.88 and 1.89 | 0.54 | 40% and 41% | as good, harder to explain |
| Support vector machine | 1.90 | 0.53 | 40% | no gain |
| Random forest | 2.03 | 0.51 | 38% | worse |
| Extra trees | 2.08 | 0.50 | 37% | worse |
| Boosted stumps | 1.92 | 0.51 | 38% | worse |
| Boosted trees | 1.93 | 0.51 | 39% | worse |
| LightGBM | 1.95 | 0.51 | 39% | worse |
| Mix of ridge, Gaussian process and boosted trees | 1.91 | 0.54 | 40% | no gain |

Tried earlier, on fewer splits or slightly different inputs, so compare them only with the note beside them:

| Try | Off by | Rank match | Found by 50 | What we decided |
|---|---|---|---|---|
| Computer picks inputs one by one, 4 splits | 2.06 | 0.47 | 37% | failed. With 236 landfills it picks lucky columns |
| Same, without EPA's landfill list, 4 splits | 2.09 | 0.46 | 37% | failed |
| Whole recipe without EPA's landfill list | 1.92 | 0.53 | 39% | with it: 1.91, 0.54, 40%. A small gain, kept |
| Reports of landfills within 3 km added together | 2.00 | 0.51 | 39% | without it: 1.96, 0.53, 40%. No |
| Learning from 29 more landfills last measured before 2023 | 1.89 | 0.53 | 40% | without them: 1.90, 0.53, 41%. No |
| Every landfill counts the same, or days counted harder | 1.87 to 1.93 | 0.52 | 40% | no real difference |

### Why ground from space is left out

It scores well in the test and would still make the list wrong. Those columns are read at the spot in the gas report. For measured landfills that spot is nearly always right, because the gas had to be found there (four of the 236 lose their gas at the other spot: Prairie View IL, Finley Buttes OR, Short Mountain OR and Woolworth Road LA). For the others it is often wrong: 140 of 889 show no hill at all, against 2 of 236. The model read that as "no bare ground" and pushed those guesses up. No test on measured landfills could have caught it.
Run 2 read the ground again at the better spot. It did not help. See above.

## What it does not know

- **It only learned from landfills where gas was seen.** It cannot tell when a landfill leaks nothing. We have no list of places where people looked and saw nothing. (An earlier version said there were 21. That was wrong: gas is on record at all of them, but the amount was held back.)
- **It is weaker on small, dry and unusual places.** The landfills that get measured are bigger than the rest. The middle one makes about 3 times as much gas by EPA's formula, and 94% of them collect gas. Shown one measured landfill and one other, a simple check can tell which is which 85% of the time.
- **Landfills unlike the ones it learned from are flagged** (`isUnlike` in `data/model.json`) and stay off the list. That is 288 of 755, and some are famous: Puente Hills, Fresh Kills, Rhode Island's Central Landfill, Turnkey in New Hampshire. In the test, flagged landfills were not missed by more, but their real numbers ran about 1.5 times higher than the guess.
- **It guesses less than reported for 24 of the 60 on the list.** In the test, when it guessed well under the report, the measured gas was also under it 63% of the time. When it guessed well over, the measured gas was over it 82% of the time. (Overall, 60% of the measured landfills are over their report.)
- **An older check did not go well.** On 29 landfills last measured before 2023, the model did worse than the reports: a rank match of 0.24 against 0.44, and off by 3.9 times against 3.4. Older flights saw much smaller leaks, down to 12 kg an hour, and 29 is few, but it lost there.
- NASA's EMIT list has only 2 landfills that are not measured by anyone else here. They ranked 94 and 333 out of 759. Too few to say anything.
- The low to high range is weak on older data: on those 29 landfills it held the truth only 12 times.
- One of the 44 landfills in the second test (Earthmovers IN) shares two gas readings with a landfill used in training.
- South Side Landfill IN was taken off the list by hand. GHGSat measured it in 2023 and 2024, and our data does not include that company. There may be others.
- "No public measurement" means no public reading in our data within 5 km of either spot EPA has. Someone may have looked and published nothing.

## What to do next

1. Find a list of places where people looked and saw nothing, and learn from it. Planes flew over more than 200 landfills from 2018 to 2022 and saw gas at about half, so roughly 100 such places exist.
2. Learn from the 2024 reports too. They are saved in `data/newer-reports.json` (from the Environmental Integrity Project) and shown in the app, but the model has not seen them.
3. More measured days. The amounts we learn from are averages of a few days, so part of the miss is not the model's fault.

## A second pair of eyes

A separate checker tried to prove this wrong without changing any code. It wrote its own test in Python and got 40.0% and a rank match of 0.53. It put garbage answers on each hidden group and the guesses for that group did not move at all. With shuffled answers the score fell to luck (19 to 20%). It found the false words listed above, and they were fixed.
