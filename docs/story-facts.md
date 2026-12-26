# Story facts

What is true in the world of _Ashes of Eden_, with the sums. Every text and line of dialogue follows this sheet; where the [design bible](design-bible.md) or a number in `src/data` says otherwise, they win and this sheet is wrong. Lines marked **(assumed)** are decided here because nothing else says. How the story is told is in [voice.md](voice.md).

Constants used: 1 g = 9.81 m/s². Light travels 299,792 km in a second.

## Jumps (assumed, except that they exist)

1. **A jump is made in the open.** The drive wrecks whatever stands within a few kilometres of it, so it is never used in a dock. It needs about half an hour to charge.
2. **Every jump takes about an hour and a half for those aboard, however far it goes,** and the same time passes outside. A ship comes out where she aimed, some tens of thousands of kilometres from a planet.
3. **Nothing carries a message between stars but a ship.** Radio crawls at the speed of light, so a signal from Steadfast to Harrow would take longer than a lifetime. Nobody on Eden can hear from home, and a voice on an old channel has to come from close by. The first probes to Harrow were small ships that jumped there and back: they _brought_ their pictures home.
4. **A jump leaves no trail.** The Pale cannot follow a ship that has jumped, because nothing shows where she went. They have to search.

## The Pale

- **One rule: they give nothing back.** A Pale hull gives off no light, heat or radio, and radar does not return from it. It can be found only by what it blots out: a star that goes out for a moment, or a gap in the faint radio hiss of the sky.
- **They arrive by drifting.** They come out of the dark far from a planet, stop their engines and fall inwards for weeks. From the Outers' ring in three weeks: 18.3 million km ÷ 1.81 million s = **10 km/s**.
- **Why nobody saw them.** To see one, somebody must be looking at the right star at the right second. At 18,000 km a hull 19 km long covers 3.6 minutes of arc, about a ninth of the width of a full moon.
- **Their size.** The _Ember_ is about 1.6 km long **(assumed)**; the hulls in the picture are twelve times that, 19 km, and the cutter that comes after her is twice it.
- **A harvest takes about a day.** At Calder the outposts went silent, the fleet was overhead within the hour, and the planet was ash within the day. They finish what they start: nobody has ever seen a world half harvested.
- **A sweep** is a long line of small listening probes, coasting through a system at about a tenth of the speed of light **(assumed)**. It cannot turn or stop. It takes two hours to go by (`SWEEP_MINUTES` 120), and in that time travels 216 million km, one and a half times the distance from a sun to a temperate planet.
- **What a sweep hears.** Whatever has had time to reach it. A probe ten light-hours out hears what we did ten hours ago, and Wren sees it as it was ten hours ago. A sweep that passes over Harrow itself hears us as we are, which is why noise counts double then (`SWEEP_SPIKE_FACTOR` 2). Any probe that notices something carries the news home; Detection is how near they are to having enough.
- **Why the machines hear it first.** The Aegis has masts all over the system and ten thousand years of practice. Wren has one ship. She usually sees a sweep an hour ahead (`SWEEP_WARNING_MINUTES` 60). The one that ends Act II comes from the side of the sun, whose own radio noise covers the gap she looks for, so she gives four minutes: the line was then 0.4 light-minutes away.

## Steadfast on the day it fell

**The Outers.** A ship at a steady 1 g, turning over halfway, covers ½ × 9.81 × 43,200² × 2 = **18.3 million km** in 24 hours. That is the radius of the ring: one light-minute. Neighbouring stations are 2 × 18.3 × sin 36° = **21.5 million km** apart, 26 hours' flight. Going from one to the next in two minutes would take 60% of the speed of light. So there was an attacker beside each of the five, and all were silenced together. The reports are missed one by one only because they are due one by one, two minutes apart; the minute that light takes is the same for all five, so it does not alter the order.

**The clock.**

| Time | What | Why it holds |
| --- | --- | --- |
| 1310 | You take the watch | |
| 1321, 1323, 1325, 1327, 1329 | Outer Four, Five, One, Two and Three miss their reports | In turn, two minutes apart |
| about 1327 | The dock's power goes to the guns; the reactor is lit | The Cradle has raised the alarm. The sleepers' batteries last an hour |
| 1341 | The Pale are seen, 18,000 km out | At 10 km/s that is half an hour away |
| 1344 | The _Ember_ is ordered away; the drive starts to charge | |
| 1352 | She leaves the dock | |
| 1400 | The shift whistle, heard over Slip Control's channel | A whistle cannot be heard through space |
| from about 1355 | The fleet meets the Pale | Sixty-one ships answering; thirty-eight by 1403 |
| about 1409 | Towns on the southern continent put out their lights | A blackout, so as not to be seen. At a tenth of a g for twenty minutes the _Ember_ is 700 km from the Cradle, close enough to see a town |
| 1411 | The Pale reach the Cradle | |
| 1412 | She jumps | 28 minutes of charge |
| 1540 | Eden | 88 minutes |
| about 1625 | The three lances | |
| 1640 | The damage parties seal the burnt decks | |
| about 1715 | “First orbit”: the fallen Kindlings are down and their beacons start | From the height of the Vigil they take about an hour to come down |

Nobody aboard sees the harvest begin. The grey ground is known from the recordings of other worlds.

The **Cradle** is a ring of docks in low orbit. The **clamps** are worked by hand cranks because the dock has lost its power, and the crank of the sixth is on the dock side. **Rask** cuts it from behind and cannot get back across. The **tug** pushes from about 1354 to 1406 and keeps enough fuel to go home.

## People

| | |
| --- | --- |
| Aboard at Steadfast, asleep | 40,000 |
| Of those, the Kindlings' crews | 16 × 300 = **4,800**, asleep at their stations in the gunships **(assumed)** and woken at 1341. Two hours is enough (`THAW_MINUTES` 60) |
| Colonists left in the holds | **35,200**: “thirty-five thousand” |
| Awake when the clock starts | 20 (`START_COLONISTS`), and the officers |
| Kindlings lost | 14, with 4,200 people. Five in Ashfall, eight beyond the rim, one (K-16) silent |
| Alive in a wreck that kept its crew | 20 to 45% of 300: 60 to 135. Four crews died, and two were taken by the Aegis with 35 to 50% alive: 105 to 150, “more than a hundred” |

K-01 and K-02 reached the hangar; their survivors went back into cold sleep except the few who are among the twenty. A muster, a supper or a night watch is therefore a matter of **ten or twenty people**, not hundreds. The _Ember_ is worked by Wren and by machines.

**Living through a crash.** The Kindlings came down under what power they had left, about an hour after the fight, and the hulls broke at the ends. **Living afterwards.** A gunship carries a month's stores for 300, which is three months' for a hundred. Nobody in a wreck starves while the player looks for it. They have not had a hot meal, because the galley is gone.

**Food and air.** The first stores are 300 Rations for twenty people at one an hour: fifteen hours, unless Hydroponics works. Bad air comes sooner. The text says which is shorter and gives no figure.

## Eden (Harrow IV)

- **Day:** 24 hours, near enough that the ship's clock is kept to it **(assumed; the game runs on a real clock)**. **Gravity** 0.96 g and **radius** 6,100 km **(assumed)**.
- **The Vigil** over Ashfall keeps pace with the ground, 34,000 km up, as anything does that goes round once a day. From the canyon it is the one star that never moves. Its lances spread with distance: close by they burn through a deck at once, and from far off they must be held on one room.
- **The Ember** is in a high orbit, 10,000 km up, and goes round in six hours. She comes under the Vigil once every eight hours (1 ÷ (1/6 − 1/24)), which is `PASS_MINUTES`. At that moment 24,000 km lie between them. Lower down she would pass more often; higher up she would be nearer to it.
- **Seeing the canyon.** She is above its horizon for three hours in every eight. For the rest she talks through buoys she dropped behind her on the first pass round **(assumed)**; the first beacons from the canyon come in through them, because by then the planet stands between her and it. One of them, torn off when the Vigil attacked, is the tone in “A tone on the old band”.
- **Low orbit** is safe only with the Vigil blind. That is why the first Cinder drop has to wait for the Uplink: from about 300 km a pod falls for a quarter of an hour (`DROP_MINUTES` 15), and the ship can see it. From 10,000 km it would take nearly an hour. The static is the pods striking the roof.
- **Up and down the canyon.** The canyon falls towards its mouth. The Landfall Base is above the mouth, so the Aegis comes _up_ the canyon to it and goes back _down_.
- **On the ground** a hex takes 8 to 14 minutes in the squads' carriers. At about 30 km/h that is some **5 km across (assumed)**, and Ashfall is a day's walk from end to end. The Aegis column walks: one night's march, eight hours at 5 km/h, is 40 km. The board differs in every campaign, so no text gives a distance between two places on it.
- **The convoy** covers five hexes: about an hour by the highway and two by the river, so the carts are powered and the escort rides.

## Kel-Vas's last broadcast (hidden until Act III)

**What it was** (the owner's; [design bible](design-bible.md), hidden truth 7): an alarm. The humans are too loud to be put down one post at a time, so every machine is to go quiet and hide what it guards. Wren knows that the rest of it is an order, and that it is about us. She gives one word, says truthfully that it is one word, and stops.

- **Who heard it, on Eden:** every machine there. The Vigils pass it round the planet in about a quarter of a second (up to one of them and down again is 2 × 36,000 km). It drowned the squad's radios because they stood beside it, and the _Ember_'s because it was on every band.
- **How strong it was (assumed):** a thousand million watts for nine seconds, spread over ten gigahertz, which was all the machine had left. That is the output of a power station, and far more than anything the colony lets slip.
- **How far it carries:** at the speed of light, and weaker with the square of the distance. Ten light-hours out (10.8 billion km) it is 7 × 10⁻¹⁹ watts on a square metre, or about seven thousandths of a jansky over that band: faint, but within reach of a large radio telescope, and so of a line of probes built for nothing but listening. It gets there ten hours later. One light-year out it is 770,000 times weaker again, and lost under the noise of the sky. No other star will ever hear it.
- **It did not bring the sweep** at the start of Act II. Wren sees that line ten light-hours out, as it was ten hours before. Had it set off because of the alarm, the alarm would have had to get there and the sight of it to come back: twenty hours at the least, and a line of probes that coasts at a tenth of the speed of light has been years on its way. No text may say or hint that the alarm summoned it.
- **The sweep may have heard it.** If Kel-Vas had been dead for more than ten hours when Wren looked, the alarm had already reached the line. Wren says only that she does not believe the Pale know we are here, which is true: a probe can carry the noise home but cannot tell what made it. A later act may use this.
- **What the machines do afterwards:** they stop calling to each other in the open. They do not stop working. The Alert, the strikes, the Skiffs and the garrisons go on, because silence is about radio and not about fighting. Orders go by tight beam between things in sight of each other (the Uplink and its Vigil) or are carried by hand: from Act II on, couriers walk from garrison to garrison. No text after Kel-Vas may have the Aegis talking on an open band.
- **The hints in Acts I and II:** one word out of nine seconds; Moreau asking twice; Wren answering exactly and stopping; the masts silent in the first lines of Act II. Nobody remarks on what they add up to.

## Ten thousand years

- **What everybody may know:** ruins, glass and machines are dated to ten thousand years; the Precursors lived here and built the Aegis; the Pale were here once, because of the probe (from chapter 6).
- **Glass** lasts. Storms grind it and cover and uncover what lies in it. The probe is set _in_ the glass, so it came down when the glass was still soft.
- **The ash** is too even to have burned. It stops at a line. People ask whether the Pale made it, and Takeda says no for a good reason: they never leave a world half done. At the end of Act II she finds that they did. Nobody asks yet what stopped them.
- **The machines** still work because Foundries go on making them. Their parts are new and their design is old.
- **The dampener** swallows sound and radio, completely inside a small ring and more faintly over the basin and the country round it. It is why eight Kindlings' beacons were not heard until Act II.
- **The first grain** is a wild one that was ripe when the settlers came. Nothing sown on Eden could have been harvested so soon. **The first grass in the ash** is turf laid on river mud, not seed.
- **Grass in ash:** the ash has nothing living in it. River mud supplies what is missing. Restoring a hex takes a day in the game; Takeda's dish has been growing “ever since the basin was opened”, and no time is given for the ground.

## Loose numbers

| Number | Where | Reason |
| --- | --- | --- |
| Nineteen of forty pumps | First log | Two decks burnt, the rest never commissioned |
| Nine hundred drones | The wing breaks | Three swarms of 300, one for each lance of the Vigil **(assumed)**. Sixteen gunships cannot stop them |
| Nine seconds | Kel-Vas's alarm | One word would take less than one, so there is more in it. Moreau is right to ask |
| Four minutes of air | The drill | A lance's hole is small; a room does not empty at once |
| Twelve hours for the Skiff | Chapter 6 | It gathers drones from each garrison on its way |
| Six hours for a jacket beacon | “A faint beacon” | The event can come eight hours after chapter 1 begins, so any longer rating could be overtaken by the game. It lasted because the wearer kept the battery warm |
| Four times a minute | K-12's crew | Counted by a drone at an air shaft, not from orbit |
| Four hundred metres | The canyon's mouth | A dozen Sentinels thirty metres apart can cover it, and five soldiers can break it |
| Sixty rations | The sealed crate | A day's food for two or three people, or one good meal for the whole crew |

## What the player may have done already

The board is open, so a text may not assume an order the rules do not enforce.

- **K-12's crew** can be freed on foot before chapter 7, because their Foundry is an ordinary target until then. Chapter 7 has its own opening and end for that (`campaign.chapter.act2.7.intro.freed` and `.outro.freed`, chosen by `actTwoText`).
- **Why the Cinders are wanted even then.** The warning of a strike is 30 minutes, or 50 near a Sensor Mast (`WARNING_MINUTES`, `SENSOR_MAST_WARNING_MINUTES`), a soldier sent out to a settlement counts after 60 (`STATION_ARRIVE_MINUTES`), and a drop takes 15 (`DROP_MINUTES`) wherever no Vigil is watching. Hale's figures in the second opening are these.
- **Ash** can be restored from the start of Act II. Chapter 8 says only that ash left to itself grows nothing, and Takeda asks for a piece of ground the crew will walk past.
- **Settlements:** up to three in Act I and six in Act II (`MAX_SETTLEMENTS`, `MAX_SETTLEMENTS_ACT_TWO`). No text numbers them: the convoy founds “a new settlement”.
- **Farms** stand in the canyon from chapter 2. What makes the first harvest of the basin new is that the grain is Eden's own.
- **A sweep** passes only from Detection 26 (`SWEEP_FROM_DETECTION`), so a quiet colony may meet its first at the end of Act II. The ending does not speak of an earlier one.
- **The probe** may have a Skiff standing on it before the squad is briefed. The brief says one was sent, which is true either way.
- **How long it has been** depends on the player. No text says days or weeks where the game's own clock could show otherwise.
- **What a brief knows** has to have been seen by somebody: the scouts hurt Kel-Vas and saw what it did, and the escort watched the Plough.

## Known oddities

Left as they are, for the owner to decide:

- Three days' worth of squads, farms and factories fit into an afternoon of play. The text does not mention how long a build takes.
- A region is only seven hexes across, about 35 km. That is small for a canyon and very small for a desert. Texts say “the basin” and “the Flats” and give no size.
