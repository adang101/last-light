# M4 balance report, Acts I and II

Written by `npm run balance:act2`; do not edit by hand. Margins are 95%. **out** means outside the band by more than the margin.


**Which rows are old.** The story, the calls and the Plough rows are from the run before the hand-play pass: the rules they measure did not change, and they were not re-run. Kel-Vas, the convoy and the plain missions are from the hand-play passes. The calls fought by the new competent player instead of the calls' bot won 72% of 104 (all pairings, two each).

## The story (24 seeds)

Players: the Act I gate player (a first-time player, three short sessions a day, every fight on Auto but Kel-Vas, which it wins four times in five by a die roll) and the Act II gate player (from that end state; it prepares for the Plough and fights it in the engine). The answering player is the same, and also sends squads to calls where Auto offers 60% or more.

|  | sessions: median (range) | finished | band |
| --- | --- | --- | --- |
| Act I | 15 (14 to 20) | 24/24 | every seed 20 or fewer, median 15 to 17 |
| Act II, calls ignored | 21.5 (18 to 30) | 24/24 | every seed 32 or fewer, median 21 to 26 |
| Act II, calls answered | 22 (17 to 39) | 24/24 | sooner or stronger, by no more than a quarter |

- **Story blockers:** none: every seed finishes both acts. The longest stay in one Act II chapter was 12 sessions.
- **Hunger:** longest spell 0 minutes in Act I, 0 in Act II (limit 60). Detection at most 50 (cap 50).
- **Resources at the end of Act II, median (range):** rations 1742 (987 to 3492); alloys 1500 (779 to 3500); data 1750 (1000 to 3500); cryo 86.5 (52 to 114); salvage 81 (43 to 168); colonists 101 (93 to 109); settlements 3 (3 to 3).
- **Losses:** 11 soldiers, all at the Plough (24 of 24 battles won); 172 contested hexes lost over both acts.
- **Calls:** 7 (5 to 10) a seed met in Act II when ignored; the answering player met 164 and sent 56 squads (Auto). Of the calls that closed in that run: won 17, partial 5, failed 13, let go 132.

## Calls, by hand and on Auto

Player: the calls' scripted battle player (`tests/calls/bot.ts`): the tactical bot, which knows only what a player sees, taught the objective, to fetch survivors and hold the way out for them, and to break a hard light's pylon; it uses no class abilities. The stage's squad of five (Act I: Privates in Mk I; Act II: Sergeants in Mk II), unscouted; each fight its own draw of the call; a false call is that draw, bait or not as fought by `contact` (bait). A people call won with nobody out counts as lost.

|  | by hand | seeds | margin | band |  | Auto |
| --- | --- | --- | --- | --- | --- | --- |
| pod_beacon | 70% | 96 | ±9 | 55 to 80 (M4k) | in | 81% (73 to 86) |
| supply_column | 68% | 96 | ±9 | 55 to 80 (M4k) | in | 71% (61 to 79) |
| downed_drone | 82% | 96 | ±8 | 55 to 80 (M4k) | in | 73% (61 to 79) |
| precursor_cache | 58% | 80 | ±11 | 55 to 80 (M4k) | in | 67% (60 to 80) |
| listening_post | 73% | 80 | ±10 | 55 to 80 (M4k) | in | 76% (69 to 81) |
| cut_off_crew | 80% | 96 | ±8 | 55 to 80 (M4k) | in | 74% (65 to 86) |
| garrison_relief | 78% | 80 | ±9 | 55 to 80 (M4k) | in | 69% (60 to 84) |
| courier_hunt | 56% | 64 | ±12 | 55 to 80 (M4k) | in | 70% (57 to 80) |
| storm_salvage | 53% | 80 | ±11 | 55 to 80 (M4k) | in | 66% (45 to 79) |
| quiet_ground | 83% | 64 | ±9 | 55 to 80 (M4k) | in | 67% (60 to 79) |

By pairing (52, 16 fights each): median 75%, 19 to 100%; 23 in 55 to 80, 9 under, 20 over.

| pairing | by hand | Auto |
| --- | --- | --- |
| pod_beacon + scattered | 75% | 81% |
| pod_beacon + guest | 100% | 86% |
| pod_beacon + false_call | 31% | 73% |
| pod_beacon + no_dropship | 69% | 86% |
| pod_beacon + borrowed_ground | 69% | 79% |
| pod_beacon + hard_light | 75% | 82% |
| supply_column + second_wave | 69% | 72% |
| supply_column + double_prize | 44% | 66% |
| supply_column + scattered | 88% | 74% |
| supply_column + borrowed_ground | 69% | 61% |
| supply_column + hard_light | 56% | 75% |
| downed_drone + already_looted | 100% | 79% |
| supply_column + guest | 81% | 79% |
| downed_drone + borrowed_ground | 69% | 61% |
| downed_drone + no_dropship | 75% | 79% |
| downed_drone + scattered | 94% | 74% |
| downed_drone + false_call | 69% | 66% |
| downed_drone + guest | 88% | 79% |
| precursor_cache + double_prize | 44% | 60% |
| precursor_cache + hard_light | 56% | 69% |
| precursor_cache + second_wave | 38% | 80% |
| precursor_cache + already_looted | 69% | 61% |
| precursor_cache + borrowed_ground | 81% | 66% |
| listening_post + second_wave | 81% | 79% |
| listening_post + scattered | 75% | 81% |
| listening_post + hard_light | 44% | 69% |
| listening_post + no_dropship | 88% | 79% |
| listening_post + borrowed_ground | 75% | 74% |
| cut_off_crew + second_wave | 63% | 68% |
| cut_off_crew + scattered | 81% | 68% |
| cut_off_crew + false_call | 88% | 72% |
| cut_off_crew + guest | 94% | 86% |
| cut_off_crew + no_dropship | 88% | 86% |
| cut_off_crew + borrowed_ground | 69% | 65% |
| garrison_relief + second_wave | 56% | 60% |
| garrison_relief + hard_light | 81% | 62% |
| garrison_relief + borrowed_ground | 75% | 72% |
| garrison_relief + guest | 94% | 67% |
| garrison_relief + scattered | 81% | 84% |
| courier_hunt + scattered | 75% | 57% |
| courier_hunt + borrowed_ground | 44% | 67% |
| courier_hunt + guest | 56% | 74% |
| courier_hunt + hard_light | 50% | 80% |
| storm_salvage + already_looted | 81% | 79% |
| storm_salvage + no_dropship | 50% | 79% |
| storm_salvage + double_prize | 19% | 55% |
| storm_salvage + borrowed_ground | 56% | 72% |
| storm_salvage + false_call | 56% | 45% |
| quiet_ground + borrowed_ground | 75% | 60% |
| quiet_ground + guest | 88% | 67% |
| quiet_ground + no_dropship | 88% | 79% |
| quiet_ground + scattered | 81% | 62% |

## Bosses and the convoy

Kel-Vas: the squad, research and gear the Act I gate player brings on that seed (one Sergeant, three Corporals and a Private or Recruit, mostly in Mk I gear); well prepared: the same five, every one a Sergeant in Mk II. Fought by the competent battle player (`tests/battle/fairBot.ts`). Under the older rules: the whole garrison, 4 to 6 damage and 6 Motes. The old test player is the calls' bot. Auto is the briefing's figure, capped at 50. Convoy: the first ambush of that seed's column, the competent player; Auto is the strike's odds. Plough: its own battle player (`tests/campaign/ploughBot.ts`), which knows where the core stands and shoots only what the squad sees, with High trust's Will. Auto on the Plough is capped at 50.

|  | by hand | seeds | margin | band |  | Auto |
| --- | --- | --- | --- | --- | --- | --- |
| Kel-Vas (8 colonies) | 63% | 64 | ±12 | 45 to 65 (hand play) | in | 50% |
| Kel-Vas, well prepared (8 colonies) | 67% | 64 | ±12 | 65 to 85 (hand play) | in | 50% |
| Kel-Vas under the older rules (8 colonies) | 0% | 64 | ±5 | none given |  | 50% |
| Kel-Vas, the old test player (8 colonies) | 20% | 64 | ±10 | none given |  | 50% |
| Long Convoy ambush (6 colonies) | 77% | 48 | ±12 | none given |  | 95% |
| Plough, recruits | 0% | 48 | ±6 | 0 to 9 (plough.test) | in |  |
| Plough, recruits_mk2 | 38% | 48 | ±14 | 20 to 100 (plough.test) | in |  |
| Plough, unprepared | 42% | 48 | ±14 | 35 to 55 (plough.test) | in |  |
| Plough, prepared | 69% | 48 | ±13 | 60 to 85 (plough.test) | in |  |
| Plough, mk3 | 92% | 48 | ±8 | 86 to 100 (plough.test) | in |  |

## Plain missions, by kind

The stage's squad of five (Act I: Privates in Mk I; Act II: Sergeants in Mk II) against a hex's own garrison (defense: a counterattack on the settlement the squad guards). By hand is the competent player (`tests/battle/fairBot.ts`), unscouted, the draws as the game makes them; plain draws and Elite draws are the same draws with an Elite presence forced off or on (Act II only); scouted is with full intel; older rules is that player against the whole garrison; old player is the calls' bot under today's rules. A blank was not measured: scouted and old player were not re-run for rows whose rules changed last, nor were most Elite splits on these seeds (see the fresh seeds). A battle still going after 80 turns counts as not won. Story sites other than Kel-Vas are not in this report. Recovery and Rescue are met in the calls above.

|  | by hand | seeds | margin | band |  | Auto | plain draws | Elite draws | scouted | older rules | old player |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| act1 scout | 83% | 48 | ±11 | 55 to 80 (hand play) | in | 95% |  |  | 92% | 67% | 88% |
| act1 gather | 73% | 48 | ±13 | 55 to 80 (hand play) | in | 84% |  |  |  | 0% |  |
| act1 capture | 65% | 48 | ±13 | 55 to 80 (hand play) | in | 95% |  |  | 79% | 0% | 50% |
| act1 assault | 31% | 48 | ±13 | 15 to 55 (hand play) | in | 13% |  |  | 73% | 2% | 25% |
| act1 defense | 54% | 48 | ±14 | 55 to 80 (hand play) | in | 95% |  |  |  | 54% |  |
| act2 scout | 81% | 48 | ±11 | 55 to 80 (hand play) | in | 95% | 83% |  |  | 40% |  |
| act2 gather | 77% | 48 | ±12 | 55 to 80 (hand play) | in | 95% | 81% |  |  | 4% |  |
| act2 capture | 69% | 48 | ±13 | 55 to 80 (hand play) | in | 95% |  |  |  | 2% |  |
| act2 assault | 58% | 48 | ±14 | 15 to 55 (hand play) | in | 33% |  |  | 94% | 0% | 46% |
| act2 sabotage | 85% | 48 | ±10 | 55 to 80 (hand play) | in | 95% |  |  |  | 0% |  |
| act2 defense | 73% | 48 | ±13 | 55 to 80 (hand play) | in | 86% |  |  |  | 50% | 71% |

## Fresh seeds

The same shares on seeds they were not tuned on (`--offset=500`: other hexes and battle seeds of the same colony; Kel-Vas on 48 other Act I colonies, one fight each). Added by hand to this report.

|  | by hand | seeds | margin | band |  | plain draws | Elite draws |
| --- | --- | --- | --- | --- | --- | --- | --- |
| act1 scout | 83% | 48 | ±11 | 55 to 80 (hand play) | in |  |  |
| act1 gather | 79% | 48 | ±12 | 55 to 80 (hand play) | in |  |  |
| act1 capture | 56% | 48 | ±14 | 55 to 80 (hand play) | in |  |  |
| act1 assault | 25% | 48 | ±12 | 15 to 55 (hand play) | in |  |  |
| act1 defense | 46% | 48 | ±14 | 55 to 80 (hand play) | in |  |  |
| act2 scout | 81% | 48 | ±11 | 55 to 80 (hand play) | in | 77% | 81% |
| act2 gather | 73% | 48 | ±13 | 55 to 80 (hand play) | in | 81% | 71% |
| act2 capture | 71% | 48 | ±13 | 55 to 80 (hand play) | in | 73% | 54% |
| act2 assault | 58% | 48 | ±14 | 15 to 55 (hand play) | in | 58% | 23% |
| act2 sabotage | 83% | 48 | ±11 | 55 to 80 (hand play) | in | 79% | 85% |
| act2 defense | 67% | 48 | ±13 | 55 to 80 (hand play) | in |  |  |
| Kel-Vas (48 new colonies) | 73% | 48 | ±13 | 45 to 65 (hand play) | in |  |  |
| Kel-Vas, well prepared (48 new colonies) | 56% | 48 | ±14 | 65 to 85 (hand play) | in |  |  |
