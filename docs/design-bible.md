# Ashes of Eden: Game Design Bible

Dec 14, 2026 · @Alvin

## Premise, tone and pillars

***Ashes of Eden*** is a sci-fi survival strategy game for the browser, on desktop and phone. Four games in one, all sharing one clock:

- **The ship:** humanity's last flagship, run like a Fallout Shelter vault.
- **The planet:** a living world claimed hex by hex, like a game of Civilization.
- **The battles:** XCOM-style turn-based squad fights.
- **Orbit:** real-time-with-pause ship combat in the FTL style.

Every acre you claim makes you a little louder, and something out in the dark is listening.

**The title.** The chosen title is *Ashes of Eden*. The other candidates are kept as names inside the game:

| Candidate | Used as |
| --- | --- |
| *The Quiet Frontier* | The title of Act II |
| *Last Vigil* | The title of Act IV |
| *Silent Harvest* | The title of Act V |
| *Beyond the Pale* | The Exodus ending, and the soldiers' slang for harvested space |

**The story in one paragraph.** Humanity is losing a war of survival against **the Pale**. They are a silent, hyper-advanced alien empire that harvests a world's bioavailability, its capacity to support life, and leaves only ash and dust behind. As commander of the **UTSC *Ember in the Dark***, the last heavy flagship of the United Terra Space Corps, you lead a covert colonization mission far beyond the frontier. The *Ember* carries 40,000 people in cold sleep.

The target world, which the crew name **Eden**, is alive, and it is guarded. **The Aegis**, the automated defense network of an extinct precursor civilization, still holds its surface. Its vaults hold the weapons and energy technology humanity needs to survive. You must salvage that technology and grow a foothold on Eden without making enough noise to draw the Pale's deep-space scans.

**The fire motif.** Humanity is the last fire in a dark, harvested galaxy, and the names follow from that:

- The ship is the ***Ember***.
- The orbital assault troopers who fall burning through the atmosphere are the **Cinders**.
- The precursor-augmented super-soldiers are the **Sparks**.
- The enemy is the **Pale**: cold, colourless, and leaving ash.
- Fire can save Eden, or it can burn Eden to ash, which is where the title comes from.

**Tone.** Grim but human:

- The weary heroism of military sci-fi and its big, silent alien architecture.
- XCOM's tension of losing named people.
- Fallout Shelter's warm, busy life inside the vault.
- Civilization's pull of "one more hex".
- The pause-and-plan panic of a ship fight.

Victories are small, costly and quiet.

**Design pillars**

1. **Every success makes you louder.** Expansion, orbital drops, industry and research breakthroughs raise your **Signature**, which the Pale hear. Growth also raises your **Footprint**, which the Aegis answers. Growth is a bet, and staying hidden is a strategy you build for.
2. **Named people matter.** Colonists and soldiers have faces, traits and histories. Losing a veteran should hurt in a three-minute session.
3. **The ship is home; Eden is the future.** Everyone lives aboard the *Ember* at first. Eden gives what the ship cannot: food, ore, precursor technology and room for 40,000 people. Every system pulls the player downward toward the planet, and every step down is a risk.
4. **Two enemies, two different rules.** The Aegis punishes what you hold. The Pale hunt what you emit. The player can play loud and strong, or quiet and spread, but never both at once.
5. **Short sessions, long arcs.** Meaningful play in 3 minutes; strategic play across weeks.

## World, the enemies and the crew

**Eden (Harrow IV).** A temperate world of river basins, alien forests, mountains and coasts, rich enough in life that the survey teams cried when they saw it. It is also scarred:

- **The Ashfall:** grey canyons and plains of ash, where nothing grows.
- **The Glass Flats:** a desert of fused glass.

Both scars are ten thousand years old, and the campaign reveals what made them.

**The Pale (the apex threat).** A silent, hyper-advanced alien empire that drains worlds of their bioavailability, the biological capacity to support life. Humanity named them for what they leave behind: grey, colourless worlds of ash and dust.

- **They are quiet.** No transmission from a Pale ship has ever been intercepted. Their ships run cold and dark. They are found only by what they leave behind.
- **They listen.** They sweep neighbouring systems for signatures of intelligent life, because an active civilization means a rich, viable ecosystem worth harvesting. Power grids, comms traffic and industrial emissions read to them as beacons.
- **Their motive is not faith or hatred.** It is cold, industrial resource stripping.
- **"Beyond the Pale"** is the soldiers' slang for harvested space, where nothing lives any more.
- **Where they appear.** In the first four acts the Pale are only seen in orbit: whisper probes, then shade cutters, then the harvest itself. In Act V they land.

**The Aegis (the frontier opponent).** The automated defense network built by **the Precursors**, the civilization that lived on Eden and died out ten thousand years ago. The Aegis is made of drones, constructs, fortified Foundries that build more constructs, and orbital Vigil platforms.

- It is hostile to every intruder and does not negotiate, so the enemy stays clear and readable: there are no alien politics, only machines to outfight, hack and take apart.
- **It scales.** The Aegis was built to answer a threat in proportion to its size. A small landing party draws patrols; a growing colony draws a war. As the player's **Footprint** grows (hexes held, settlements, captured nodes, military strength), the Aegis Alert rises, and counterattacks come more often, in greater numbers and with heavier units. See The Signal and the Aegis Alert.
- **It hates noise.** A Signature spike in an Aegis region raises the local Alert for a day.
- **Its vaults hold the technology humanity needs:** shields, energy weapons, dampening fields and the augments that make Sparks.

| Aegis tier | Units | Role | Counter |
| --- | --- | --- | --- |
| 1 | Motes, Pickets | Drones and light crawlers: scouting, harassment, raiding | Overwatch, cheap kinetic fire |
| 2 | Sentinels, Lancers, Stalkers | Shielded garrison infantry, marksmen, cloaked hunters | Shield-breakers, flanking, pulse sensors |
| 3 | Bulwarks, Breakers, Skiffs | Heavy constructs, siege walkers, dropships | Anti-armor, explosives, Engineers |
| 4 | Castellans | Command nodes that coordinate the network and call reinforcements | Marksmen, hacking, Sabotage missions |
| Structures | Foundries, pylons, Vigils | Build units, project control, guard orbit | Sabotage missions and orbital strikes |

**The United Terra Space Corps (UTSC).** Humanity's unified military and the *Ember*'s chain of command. The crew wear UTSC rank; the soldiers are UTSC Marines. The orbital assault arm are the Cinders, and the augmented few are the Sparks.

**The crew of the *Ember*.** There are no political factions aboard. The voices of the story are the ship's officers, who each lead a department (and a research tree) and argue for their view at every big choice. Their trust in the commander rises and falls with those choices. It decides who stays at their post, who speaks up, and who is still alive at the end.

- **Wren**, the ship's AI: calm, precise, and slowly breaking her own orders. Leads Signals and Starcraft.
- **Commander Adaeze Okafor-Reyes**, executive officer: a hard realist who carries UTSC High Command's sealed orders. Leads Tactical (Doctrine).
- **Dr. Imani Takeda**, chief of life sciences: Eden's fiercest defender, who wants to live on the planet, not just take from it. Leads Life Sciences.
- **Dax Moreau**, chief engineer: a scavenger at heart who wants to take the Aegis apart and see how it ticks. Leads Precursor Engineering.
- **Sgt. Kestrel Hale**, the first Cinder: the player's first veteran, whose fate varies with your choices.

## Systems at a glance

| Layer | Plays like | Where | What you do |
| --- | --- | --- | --- |
| The *Ember* | A Fallout Shelter vault | Orbit | Wake colonists, build and staff rooms, make power, data, gear and soldiers, heal, research |
| Eden | A Civilization hex map | The planet | Found settlements, work and improve hexes, capture Aegis nodes, garrison borders |
| Ground battles | XCOM | Eden's surface | Clear Aegis sites, capture nodes, sabotage Foundries, defend settlements |
| Orbital encounters | FTL-style ship combat | Orbit | Stop Pale whisper probes before they jump, break Aegis Vigils, survive the harvest |

Two meters tie it together:

- **Signature:** how loud you are. Its overflow builds **Detection**, which brings the Pale.
- **Footprint:** how big you are. It sets the **Aegis Alert**, which brings counterattacks.

## Core loop and how a session plays

The game runs in **real time with offline progress**, like Fallout Shelter: timers keep ticking while you are away, and you return to a report of what happened. The player is the commander of the *Ember* and the colony, and never controls one character directly outside battle.

**How the layers feed each other**

1. **The *Ember* makes people and power.** Colonists are woken from cryo. Rooms make Power, Data, Rations and Alloys, train and heal soldiers, and fabricate gear.
2. **Eden makes what the ship cannot.** Settlements work hexes for far more Rations and Alloys than the ship can make, plus Precursor salvage from captured Aegis nodes and room for people to live.
3. **The Shuttle Bay is the bridge.** Every 3 hours the shuttle carries the surface's stockpile up to the ship and carries colonists and supplies down. How much it carries depends on the Shuttle Bay's tier and crew, so the vault and the hex map are always tied together. Every run risks interception by Aegis orbital defense drones, and transports can be upgraded to survive them (see The shuttle run).
4. **Soldiers live aboard and fight below.** Squads drop by dropship into a hex, or as Cinders by orbital pod into any hex not covered by an Aegis Vigil.
5. **Growth has two prices.** Every settlement, hex and node adds to your Footprint, which raises the Aegis Alert and its counterattacks. Every launch, drop, reactor and breakthrough adds to your Signature, which the Pale can hear.
6. **The answer is built, not given.** Dampeners, captured sensor nodes and running the *Ember* dark keep you quiet. Garrisons, walls and well-placed settlements keep you strong. You cannot max both.

**Micro loop (30 seconds to 3 minutes).** Open the game and read the report. Collect the vault's trays, tap idle colonists into rooms, answer one or two events, queue a build, glance at Signature and the Aegis Alert, close the game.

**Meso loop (daily).** Choose research, send a squad, place an improvement on Eden, staff the ship's stations, rebalance dampening against growth, repair what the last counterattack broke.

**Macro loop (weekly).** Push the frontier: scout, assault an Aegis site, capture its node, found or grow a settlement on the cleared land, then hold it through the Aegis's answer and keep the Signature spike from reaching the Pale.

**Active play.** Big missions can be played by hand as turn-based fights or auto-resolved with worse results. Orbital encounters can be flown by hand or left to Wren. These are the skill ceiling and keep the player from being just a timer clicker.

## Perspective, camera and controls

The player is the commander and never controls one character directly. The game uses four views, each built for one job, and every action works with one finger or a mouse.

| View | Used for | Camera |
| --- | --- | --- |
| The *Ember* (vault) | Building rooms, assigning colonists, incidents, boarders | Side-on cutaway of the ship's decks with a slight 3/4 tilt; drag to pan, 3 zoom levels |
| Eden (hex map) | Settlements, improvements, borders, missions, nodes, the Signal and the Alert | Top-down hex map of Eden shown as a holographic war table; zoom from region to continent |
| Tactical battle | Hand-played fights | Isometric 3/4 view, 4 fixed rotation angles, 2 zoom levels |
| Orbit | Orbital encounters, ship systems | Side-on view of the *Ember*, Eden's moon, Aegis Vigils and incoming Pale probes and ships; pausable real-time combat |

**Controls**

| Action | Touch | Mouse and keyboard |
| --- | --- | --- |
| Select | Tap | Left click |
| Pan | Drag | Drag, or WASD |
| Zoom | Pinch | Scroll wheel |
| Context menu | Long-press | Right click |
| Assign colonist | Drag onto a room, or tap colonist then tap room | Drag, or click then click |
| Switch view | Bottom tab bar | Keys 1 to 5 |
| Back or close | Swipe down, or back button | Esc |
| Battle: move | Tap soldier, tap tile, tap Confirm | Click soldier, click tile, click again |
| Battle: ability | Tap ability, tap target, tap Confirm | Hotkeys 1 to 6 |
| Battle: rotate camera | Rotate button | Q and E |
| Battle: end turn | Hold End Turn for half a second | Hold Space |

**Control rules**

- Every drag has a tap-tap alternative, so the game works one-handed in portrait.
- Anything that spends a soldier's turn or a rare resource asks for confirmation.
- Tap targets are at least 44 px, with the main actions in the bottom third of the phone screen.
- Hovering on desktop shows the same detail a long-press shows on touch.

## Screens, UI and onboarding

Five tabs hold the whole game: **Ship, Eden, Squads, Research and Orbit**. The Ship tab (the vault) is home. On phones they sit in a bottom tab bar; on desktop they become a left rail, and detail opens in side panels instead of full-screen sheets.

A top bar is always visible with resource counts, the Signature meter (with Detection under it), the Aegis Alert, a notification bell and the store. A **Wren button** opens the advisor: hints, the Codex and the current objectives.

| Screen | What it shows | Reached from |
| --- | --- | --- |
| Vault | The *Ember*'s decks, rooms, colonists, Build button, event bubbles | Ship tab (home) |
| Eden | Hexes, settlements, improvements, nodes, garrisons, squads in transit, Signature and Alert overlays, mission launcher | Eden tab |
| Settlement | Population, worked hexes, stockpile, next shuttle run, improvements | Tap a settlement |
| Mission briefing | Intel, modifiers, success odds bar, doctrine, support, Launch | Tap a hex |
| Squads | Roster, squad presets, readiness | Squads tab |
| Soldier sheet | Class tree, rank, gear, traits, bonds, history, appearance | Tap any soldier |
| Research | Four trees, queue, costs | Research tab |
| Orbit | Ship systems and levels, Charge, fuel, orbit position, running dark | Orbit tab |
| Orbital encounter | Ship and enemy systems, power bars, crew stations, pause | A probe, Vigil or ship arrives |
| Battle HUD | Tile grid, ability bar, hit %, turn counter, objective | Launching a manual mission |
| After-action report | Outcome, XP, loot, casualties, story beat | A mission returns |
| Report | What happened aboard and on Eden while you were away | Opening the game after 10 minutes or more |
| Memorial Wall | Every fallen colonist, with cause and date | The Chapel aboard |
| Codex | Archive fragments, enemy files, Wren's logs | Wren button |
| Store | Cryo-stock, opt-in ad rewards, cosmetics | Top bar |

**Unit overlays in battle.** Keep them minimal so the board stays clean. Each unit has one compact health strip directly above its head: thin pips, blue for the squad, red for the Aegis, with a small shield segment when shielded. Class letters and names appear only for the selected or hovered unit and in the bottom panel, not over every unit. Status icons (overwatch, hunker, bleeding) are small single glyphs beside the strip. Overlays never stack into a tower over a crowd: when units are adjacent, strips stay small and do not overlap.

**Onboarding: the first 30 minutes.** Each step teaches one thing, and nothing is locked behind reading text.

1. **Prologue, The Last Burn (5 min):** the *Ember* arrives under a Vigil's fire; pause, route power and pick which module to save. Teaches pausing, tapping and choices.
2. **First room (3 min):** restore Hydroponics and drag in three colonists. Teaches building and assignment.
3. **Power (2 min):** the lights flicker; build a Reactor. Teaches resources and upkeep.
4. **First Light (8 min):** a scripted three-soldier battle against Motes at the landing hex. Teaches move, shoot, cover and overwatch.
5. **Landfall (3 min):** found the Landfall Base and work its first hexes. Teaches the hex map, borders and the shuttle.
6. **Eyes Out (5 min):** send a scout across the map, with the timer shortened to one minute. Teaches missions and timers.
7. **First research (2 min):** pick a Doctrine or Life Sciences node. Teaches research and the officers' briefings.
8. **Free play:** Act I objectives appear in the Wren panel.

Later systems (Signature, the Aegis Alert, dampening, orbital encounters) are taught by a short Wren prompt the first time each one matters. XCOM veterans can skip the battle tutorial, and every tutorial can be replayed from the Codex.

## The *Ember*: the vault

The UTSC *Ember in the Dark* is home. It sits in orbit over Eden, and at first everyone lives aboard. It is managed like a Fallout Shelter vault: a side-on cutaway of the ship's decks, filled with rooms that colonists staff, upgrade and live in.

**Resources**

| Resource | Made by | Used for |
| --- | --- | --- |
| Rations | Hydroponics aboard; farms on Eden (via the shuttle) | Upkeep, morale |
| Power | Reactors aboard; Aegis power relays on Eden | Every room; shortages stop production |
| Alloys | The Salvage Bay aboard; mines on Eden | Rooms, improvements, armor, weapons |
| Data | Labs aboard; scouting and ruins on Eden | Research |
| Precursor salvage | Captured Aegis nodes, Aegis wrecks, missions | Precursor research, Spark augments, advanced gear |
| Cryo-stock | The Cryo Bay, 5 free a day; store and ads | Waking colonists, speed-ups |

**Colonists.** Each has a name, age, three traits (for example *Steady Hands*, *Haunted*, *Born Farmer*), skills in Engineering, Combat, Medicine, Agriculture and Command, and a morale meter.

- Assign them to rooms aboard, to hexes on Eden, or to the barracks roster; the better the fit, the better the output.
- Moving between the ship and Eden takes one shuttle trip.
- Soldiers who survive gain ranks and scars. The fallen are added to the **Memorial Wall** in the ship's chapel. Honouring them lifts morale; wasting lives costs the officers' trust.

**The ship's shape.** The *Ember* was damaged on arrival, so most of its decks start sealed.

- **The hull ring:** a row along the top where the docking and launch rooms sit (Shuttle Bay, Drop Bay). It is the first place hit by boarders, fires and hull breaches.
- **Decks below:** up to six of them, each 10 cells wide. Two are open at the start.
- **Restoring a deck:** seal it, pressurize it and clear the wreckage, for Alloys and time, much like digging a new layer in a vault. Deeper decks are safer from boarders and breaches, but each room there draws 1 extra Power.

**Incidents.** Fallout Shelter's hazards, ship-flavoured, answered by tapping the room:

- **Fires** in a room.
- **Hull breaches** on the hull ring.
- **Power surges** in the Reactor.
- **Boarders:** Pale lampreys from Act IV, fought off by the room's own crew or by a squad.

**Production priorities.** The player sets ship-wide priorities (Food, Industry, War, Science, Quiet). Each shifts what idle colonists drift toward. *Quiet* sends them to dampening and low-power work, so the priority dial also controls Signature.

## Building and crew control aboard the *Ember*

The vault plays exactly as the M2 colony prototype does: the rules are unchanged, and the cutaway is redrawn as the ship's decks.

**Placing rooms**

1. Tap **Build** and pick a room; valid cells glow.
2. Tap a cell to place it. Construction starts and needs at least one free colonist; Engineers build 50% faster.
3. Rooms are 1 to 3 cells wide. Placing the same room next to itself merges them, up to 3 cells, for a 10% output bonus per merged cell.
4. Tap a finished room to **Upgrade** it (3 tiers), **Move** it (only when empty) or **Demolish** it (50% refund).

**Restoring decks.** Restoring deck *n* costs Alloys and time (see Colony rules in the M2 plan, where it is called digging).

**Assigning colonists**

- Tap a colonist to see skills, traits, morale and job. Drag them to a room, or tap **Assign** for a list of rooms sorted by fit.
- **Auto-assign** fills every room by best skill match and skips anyone you have **locked** in place.
- Each room holds 2 workers per cell. Output scales with the sum of the matching skill, so a Born Farmer in Hydroponics is worth two average workers.
- Idle colonists follow the ship's production priorities.

**Collecting and overclocking.** Finished output floats above a room as an icon; tap to collect. A room can be **Overclocked** to finish its cycle at once, with a chance of an incident (fire, power surge, injured worker) that you must answer within a minute.

**Colonist needs.** Each colonist eats 1 Ration per hour and needs a bed in Quarters. Morale comes from food, rest, victories and the Mess Hall. Below 40 morale a colonist works 25% slower; below 15 they stop working.

**Speech bubbles.** Colonists raise small requests and problems (a feud, an idea, an injury, a wish to go down to Eden) as bubbles. Tapping one opens a short event with a choice. These are the ship's everyday stories.

**The *Ember*'s look and feel.** The vault reads as a working military starship: XCOM's cutaway "ant farm", the hard-surface weight of a military sci-fi carrier (in our own designs), and Fallout Shelter's busy, tappable rooms.

- **Decks:** every room is a prefab module set into its own bay in the hull frame. Neighbouring rooms are separated by a bulkhead with a pressure door. Decks sit on thick floors of ribbed steel with conduit and cable trays.
- **The lift:** a lift shaft runs down one side of the cutaway, from the hull ring to the deepest restored deck. Colonists ride it between decks. It is scenery only and costs nothing.
- **Room shells:** angular gunmetal and olive bulkhead frames, a stencilled UTSC sign plate (type code and number, for example HAB-02) and a thin light strip in the room's family colour. Status lights show green when running, amber when idle or the tray is full, red when unpowered.
- **Lighting:** habitat rooms have warm sodium lights; industry and science rooms have cold white work lights.
- **Fixtures:** real military and industrial objects in a worn state: bunks and lockers, a serving counter, a fusion core in a cage, grow racks under lamps, a salvage claw over a wreckage pit, a holo-table, crates on pallets.
- **Sealed decks:** dark, with emergency lighting, floating debris and frosted wall panels.
- **The hull ring:** windows onto Eden turning below. A docking clamp holds the shuttle.
- **Life:** colonists walk to their room when assigned, ride the lift, and spread over Quarters and the Mess Hall when idle. Each room shows staffing pips, a tray progress bar and a "+N" when collected.

**Room catalog**

Costs are in Alloys (A) and Precursor salvage (S); effects show tier 1 / 2 / 3.

| Room | Family | Cells | Unlock | Cost | Effect by tier |
| --- | --- | --- | --- | --- | --- |
| Bridge | Command | 3 | Start, fixed | None | Squad slots 1 / 2 / 3; the Helm station in orbital combat |
| Quarters | Habitat | 1–3 | Start | 100 A | Beds 8 / 12 / 16 per cell |
| Mess Hall | Habitat | 2 | Start | 150 A | Ship morale +5 / +10 / +15 |
| Medbay | Habitat | 1–3 | Start | 200 A | Heals 1 / 2 / 3 wounded at once; speed +0 / 25 / 50% |
| Chapel and Memorial | Habitat | 1 | Act I | 120 A | Holds the Memorial Wall; morale +3 / 6 / 9 after a loss |
| Rec Deck | Habitat | 2 | Act II | 250 A | Morale +5 / 10 / 15; tier 3 clears one trauma per day |
| Reactor | Industry | 1–3 | Start | 120 A | Power +40 / 90 / 150 per hour; Signature +1 per cell |
| Hydroponics | Industry | 1–3 | Start | 100 A | Rations +60 / 140 / 240 per hour |
| Salvage Bay | Industry | 1–3 | Start | 150 A | Alloys +40 / 100 / 180 per hour from wreckage and sealed decks |
| Storage Hold | Industry | 1 | Start | 80 A | Resource caps +500 / 1,200 / 2,500 |
| Foundry | Industry | 2 | Act I | 250 A | Crafts armor; turns 1 S into 5 A |
| Fabricator | Industry | 2 | Act I | 300 A | Crafts weapons, gadgets, drones; 1 / 2 / 3 queues |
| Cryo Bay | Industry | 2 | Start, fixed | None | Wakes 5 / 6 / 7 colonists per standard wake |
| Lab | Science | 1–3 | Start | 150 A | Data +20 / 45 / 80 per hour; tier 3 adds a second research queue |
| Construct Workshop | Science | 1 | Act I | 150 A | Teardowns of Aegis wrecks unlock enemy files and +10% damage against that unit |
| Precursor Vault | Science | 2 | Act II | 400 A + 50 S | Unlocks Precursor research; small chance of a reactivation incident |
| Barracks | Military | 2 | Start | 150 A | Roster cap +8 / 16 / 24; fatigue recovery +25 / 50 / 100% |
| Armory | Military | 2 | Act I | 200 A | Attachment slots 1 / 2 / 3; Mk II and Mk III crafting |
| Training Range | Military | 2 | Act I | 200 A | 10 / 20 / 30 XP per hour to assigned soldiers, up to Sergeant |
| Hangar | Military | 2 | Act II | 350 A | Holds 2 / 4 / 6 vehicles and drones; repairs them |
| Spark Forge | Military | 3 | Act III | 600 A + 100 S | Augments 1 / 2 / 3 Sparks at a time |
| Shuttle Bay | Hull ring | 2 | Start, fixed | None | Carries 300 / 800 / 2,000 of each surface resource per 3-hour run; Signature +1 per run; repairs and upgrades the shuttle |
| Drop Bay | Hull ring | 2 | Act II | 400 A | Cinder drops: 1 / 2 / 3 a day |
| Sensor Suite | Hull ring | 1 | Act I | 150 A | Early warning of counterattacks and probes +10 / 20 / 30 min; the Sensors station |
| Shield Deck | Ship systems | 2 | Act II | 300 A | Shield layers in orbital combat; the Shields station |
| Weapons Deck | Ship systems | 2 | Act II | 300 A | Rail cannon and volley pods; the Weapons station |
| Dampener Core | Ship systems | 2 | Act I | 250 A | Signature −3 / −6 / −10 when staffed by Engineers; half with others |
| Comms Array | Ship systems | 1 | Act I | 200 A | Mid-mission events 5 min earlier; Signature +2 unless set to tight-beam |

**Build and upgrade rules**

- Tier 1 takes 5 to 30 minutes, depending on size.
- Tier 2 costs 2.5 times the base cost and takes 2 hours.
- Tier 3 costs 6 times the base cost plus 20 S, takes 8 hours, and needs its research node.
- Every room cell draws 3 Power per hour. A power shortage shuts rooms down from the lowest priority up.

## Eden: the hex frontier

The planet is played like a game of Civilization, in real time with offline progress. Eden is a hex map; the player founds settlements, works and improves the hexes around them, pushes borders outward, and captures the Aegis's precursor nodes. Everything starts fogged.

**Terrain.** Every hex has a terrain with base yields per hour when worked, and a movement cost for squads travelling the map.

| Terrain | Rations | Alloys | Other | Notes |
| --- | --- | --- | --- | --- |
| Grassland and river flats | 30 | 0 | +10 with a river | Best farmland; Silverrun Basin |
| Forest | 15 | 10 | Data +5 | Short sight lines; Thornwood hides Stalkers |
| Canyon and badlands | 0 | 25 | | Ashfall Canyon; good mines |
| Mountains | 0 | 35 | Sight +2 | Hard to cross; Shardspine |
| Glass flats | 0 | 10 | Data +10 | Ancient fused glass; storms |
| Ash plain | 0 | 0 | | Harvested ground; nothing grows until Life Sciences restores it |
| Coast and shallows | 20 | 5 | Salvage +5 | The Drowned Coast |

**Settlements.** The surface's cities.

- **Founding:** the first is the **Landfall Base**, founded in chapter 1. Later settlements are founded by sending a settler team down (10 colonists and 300 Alloys) to a cleared hex at least 3 hexes from another settlement.
- **Borders:** a settlement's border starts at radius 1 (7 hexes) and grows to 2 and then 3 as its population and age grow.
- **Working hexes:** a settlement can work one hex inside its border per 2 colonists living there. Worked hexes yield their terrain, improvement and node output, which goes into the settlement's stockpile. The shuttle carries the stockpile up to the *Ember*.
- **Housing:** each settlement holds 12 colonists, raised by Habitat improvements to 30. Moving people down is the long game: endings and late research count the share of the 40,000 sleepers who live on Eden.

**Improvements.** Built on worked hexes by colonists, for Alloys and time.

| Improvement | Where | Cost | Effect | Signature |
| --- | --- | --- | --- | --- |
| Farm | Grassland, river, coast | 80 A | Rations +30 | 0 |
| Mine | Canyon, mountains, badlands | 120 A | Alloys +30 | +2 |
| Habitat | Any, next to a settlement | 150 A | Housing +6 | +1 |
| Road | Any | 20 A | Squad travel ×2; links settlements so they share a stockpile | 0 |
| Landing Pad | Any | 200 A | Dropships land here; squad travel from the ship −50% to this region | +1 |
| Turret Nest | Any | 150 A | Garrison +3; fires in defense battles | +1 |
| Wall | Border hex | 60 A | Garrison +2; cover in defense battles | 0 |
| Sensor Mast | Hills, mountains | 120 A | Reveals hexes within 3; counterattack warning +20 min | +1 |
| Dampener Pylon | Any | 250 A + 20 S | Signature −2 in this hex and its 6 neighbours | −2 |
| Dig Site | Ruin | 100 A | Data +15 and a chance of Precursor salvage | 0 |

**Aegis nodes.** Precursor sites that the Aegis holds. Capturing one needs a Capture mission with an Engineer in the squad, and it is the main source of precursor technology.

| Node | When held | Signature | Footprint |
| --- | --- | --- | --- |
| Power relay | Power +60 to the *Ember* via a beamed link, and to the settlement | +1 | +3 |
| Sensor dampener | Signature −4 in this hex and its 6 neighbours | −4 | +3 |
| Fabrication vault | Precursor salvage +10 per hour; a blueprint on capture | +3 | +4 |
| Uplink | Disables the Vigil over this region (see orbit) | 0 | +5 |
| Ruin | A one-time lore file and Data; then a Dig Site can be built | 0 | 0 |

**Aegis structures.** Enemy sites that the player destroys rather than captures.

- **Foundries** build one Aegis unit every 6 hours (faster at high Alert) and project an **Aegis zone** 2 hexes around them, where counterattacks are stronger and settlements cannot be founded. Sabotage destroys them.
- **Pylons** extend a zone by 1 hex and are guarded by a small pod.
- **Strongholds** are fortified Aegis garrisons on key hexes. An Assault clears them.

**Garrisons and the border.** Every held hex has a **garrison** value from soldiers stationed there, turrets, walls and its settlement. The Aegis counterattacks the hex whose garrison is weakest against its local pressure (nearby Foundries, Castellans and the Alert level). An unanswered counterattack turns the hex Contested, and losing a settlement hex sends its colonists back to the ship. Spreading wide gives yields and Footprint but thins the line. That is when Cinders save the day: they drop from the *Ember* into any threatened hex not under a Vigil, turning overextension into a dramatic save. A drop is loud and adds a Signature spike.

**Missions**

| Mission | Duration | Risk | Reward |
| --- | --- | --- | --- |
| Scout | 5 to 30 min | Low | Reveals hexes, their terrain, nodes and garrisons; small Data |
| Gather | 30 min to 4 h | Medium | Alloys, salvage, rations from outside your borders |
| Rescue | 1 to 2 h | Medium | Survivors from the *Ember*'s lost escape pods, or a hero |
| Capture | Tactical battle or 1 to 4 h auto | High | Takes an Aegis node intact; needs an Engineer |
| Sabotage | Tactical battle or 1 to 3 h auto | High | Destroys a Foundry, pylon or Castellan |
| Assault | Tactical battle or 2 to 6 h auto | Very high | Clears a stronghold and claims its hex |
| Defense | Triggered | Forced | Holds a hex or settlement against a counterattack |

**Squads.** Four or five soldiers picked from the barracks roster, plus one vehicle or drone. The six classes and the two elite trooper types are set out under Military structure, classes and customization.

**Tactical battle (optional, hand-played).** A large generated map (see Procedural battle maps) for the hex's biome. Any mission can be auto-resolved from squad strength, scouting intel and chosen doctrine.

**Scouting matters.** Intel reveals the garrison, the node, hidden objectives and reinforcement timers. A well-scouted assault is much safer than a blind one.

**Taking and holding land.** After an assault or capture the hex is *Contested* for a countdown. Station a garrison, put it inside a settlement's border, or build a turret or dampener, or the Aegis retakes it.

**The hex map's look.** A holographic UTSC war table: the terrain in the restrained map palette, borders as clean blue lines, Aegis zones in violet, Signature as a soft pulse around loud hexes, fog as dark static. Settlements and improvements appear as small models on the table, Civilization-style, and squads move across it as markers.

## The shuttle run: between the *Ember* and Eden

The shuttle is the lifeline between the vault and the hex map. Every 3 hours it flies a **run**:

- **Down:** colonists, settler teams and supplies the player has queued.
- **Up:** each settlement's stockpile.

Every run has to cross Eden's orbit, which the Aegis still guards.

**Interception.** Each run rolls once against the Aegis's orbital defense drones, swarms launched from the Vigils. It is luck-based, but the odds are shown before every run and the player can shift them.

| Factor | Interception chance |
| --- | --- |
| Base, by Aegis Alert | 5% / 10% / 15% / 20% / 25% at tiers 1 to 5 |
| The run's landing region is under an active Vigil | +15% |
| The run lands at a Landing Pad | −5% |
| The run carries colonists or a settler team | +5% (the Aegis reads a bigger signal) |
| The run flies while the *Ember* runs dark | −10% (and no other ship activity is allowed) |
| Transport upgrades | See below |

The chance never goes below 2% or above 60%.

**What an interception does.** If the roll hits, the shuttle's defense decides the outcome. Each upgrade shifts the odds one step toward Evaded.

| Outcome | Base odds | Effect |
| --- | --- | --- |
| Evaded | 40% | The drones are shaken off; the run arrives on time |
| Damaged | 45% | 25 to 50% of the cargo is lost; the shuttle needs 1 hour of repair, so the next run is late |
| Shot down | 15% | The cargo is lost and the shuttle is destroyed; colonists aboard are injured (each has a 10% chance to die); a new shuttle costs 300 Alloys and 6 hours |

**Flying it yourself.** When an interception happens while the player is online, they can choose **Fly it**. This is a 30 to 60 second orbital encounter using the same real-time-with-pause rules as the *Ember*'s fights: evade the drones, use countermeasures, call for covering fire from the *Ember*. Winning counts as Evaded, and a good run can even down drones for Aegis salvage. Otherwise the roll resolves on its own.

**Offline runs.** While the player is offline, runs carry cargo only: colonists and settler teams wait for the player to be online. The worst an offline interception can do is cost cargo or the shuttle, never people.

**Transport upgrades.** Bought in the Shuttle Bay with Alloys. The later ones need research.

| Upgrade | Cost | Effect | Unlock |
| --- | --- | --- | --- |
| Armor plating | 200 A | Shot down becomes Damaged once per run | Start |
| Countermeasure pods | 250 A | Interception chance −5%; one step toward Evaded | Act I |
| Point-defense turret | 400 A | One step toward Evaded; a downed drone gives 5 Precursor salvage | Doctrine: Ballistics I |
| Escort drone | 300 A + 20 S | Interception chance −5%; Damaged keeps all cargo | Precursor Engineering: Drone Hijack |
| Baffled hull | 500 A + 30 S | Interception chance −10%; the run adds no Signature | Signals: Emission Discipline |
| Second shuttle | 600 A | Runs every 90 minutes instead of 3 hours; each shuttle rolls separately | Life Sciences: Settler Charter |

**Shutting the door.** Capturing a region's Uplink silences its Vigil, which removes the +15% for that region. Destroying the Vigil in orbit removes it for good, so taking the sky back over the settlements is a long-term goal. Uplink Override research goes further: the turned Vigil escorts your shuttles (−10%).

## Military structure, classes and customization

The *Ember*'s soldiers are **UTSC Marines**, organized like a modern space-faring military and levelled like XCOM: pick a class, earn ranks, branch into specializations, and make each soldier your own. They live aboard, train in the Barracks and on the Training Range, and deploy to Eden.

**Chain of command.** Rank is earned by XP and unlocks both power and responsibility.

| Rank | Squad role | Unlocks |
| --- | --- | --- |
| Recruit | Trainee, one ability | Basic class choice after first mission |
| Private | Line soldier | Second ability, secondary weapon |
| Corporal | Fireteam lead | Squad aura (small team buff) |
| Sergeant | Squad lead | Specialization branch, leadership perk |
| Lieutenant | Platoon lead | Command ability usable by the whole team |
| Captain | Company lead | Can command a settlement's garrison or run an operation from the Bridge |
| Major and above | Staff | Only through story or Legacy |

The commander and the *Ember*'s officers sit above this ladder. A promoted veteran can be pulled from the field into a **staff post** (quartermaster, intel, training, or a settlement's garrison commander), which gives a permanent bonus but removes them from combat. That is the Fallout Shelter hook: everyone is useful somewhere.

**Base classes (six, XCOM-style)**

| Class | Role | Branches at Sergeant |
| --- | --- | --- |
| Rifleman | Frontline versatility, suppression | *Fireteam Lead* (support) or *Breacher* (close assault) |
| Marksman | Long-range precision, overwatch | *Warden* (defensive overwatch) or *Reaper* (assassin) |
| Heavy | Suppression and anti-armor | *Bastion* (shielded tank) or *Demolisher* (explosives) |
| Engineer | Turrets, hacking Aegis constructs and nodes, cover repair; staffs Dampener Cores | *Fabricator* (gear) or *Saboteur* (traps, shield breaking) |
| Medic | Field triage, revive, buffs | *Field Surgeon* (sustain) or *Combat Chemist* (stim boosts) |
| Scout | Recon and flanking | *Pathfinder* (map intel) or *Ghost* (stealth strikes) |

Each class has a **skill tree of three tiers** with a choice at every rank, so two Marksmen rarely play alike. Respeccing costs Data and a rest cycle.

**Roster and squads.** The barracks holds a deeper roster than any one squad (8 at the start, up to 40 with Barracks upgrades), and each deployment picks 4 or 5 of them. Fatigue, injury and specialization mean the whole roster gets used, and soldiers stationed as garrisons on Eden are away from the ship.

**Elite troopers.** Two special programs unlock through the story and research.

- **Cinders (Orbital Assault Sabotage Troopers, OAST).** Rapid orbital-drop shock infantry, launched in pods from the *Ember*'s Drop Bay. They burn through the atmosphere like falling embers, hence the name.
  - They can drop into any hex not covered by an Aegis Vigil, for a flanking strike, a sabotage raid deep behind Aegis lines, or an emergency defense of a hex under attack.
  - They ignore travel time and supply lines, but arrive with limited ammo and no extraction, and every drop adds a Signature spike.
  - In battle, a Cinder team lands mid-map on any open tile in the drop zone and gets +1 AP on the landing turn.
  - Any soldier can be trained as a Cinder (a 12-hour course) and keeps their class.
  - Unlocked in Act II. Sgt. Kestrel Hale is the first.
- **Sparks.** Late-game super-soldiers, augmented with deep precursor technology in the Spark Forge. The name is the crew's: a Spark is what catches when an Ember meets the old fire.
  - Each is a named hero with powered armor, a personal shield, a unique precursor ability and a personal story.
  - Only a few can exist at once: the Forge's tier sets the limit, and each costs Precursor salvage and time.
  - Augmentation carries a real cost. Sparks lose morale faster, and each has a chance of a breakdown after a hard loss.
  - Unlocked in Act III.

**Customization**

- **Appearance:** body, face, hair, voice, callsign, and flags for squad colors.
- **Armor:** modular pieces (helmet, torso, arms, legs) with visual and stat effects; paint schemes and decals earned from missions. Cinders get scorched drop armor and Sparks get precursor-lit powered armor.
- **Loadout:** primary weapon, sidearm, grenade or gadget and a utility slot, each with attachments.
- **Personality:** every soldier has two traits and a short backstory that affect morale, squad chemistry and mission dialogue.
- **Bonds:** pair two soldiers for shared abilities, at the risk of grief if one falls.

**Injury and trauma.** Wounds heal over real time in the Medbay. A soldier who sees too many losses can gain a trauma trait (for example *Shaken* or *Reckless*), which can be treated in the Rec Deck or turned into a strength through certain upgrades.

## Squad deployment and mission resolution

Players run missions from the **Bridge**: pick a hex, pick a mission, build a squad, set orders, and launch. The squad then travels, fights and returns in real time.

**Squad setup**

- **Slots:** start with 1 active squad; unlock up to 4 through Bridge upgrades and Captain-rank leaders.
- **Composition:** 4 soldiers at first, 5 after Fireteam Doctrine, picked from the roster, plus 1 support unit (drone, light vehicle or turret kit). A squad needs a leader of Corporal rank or higher.
- **Presets:** save named squads (for example *Night Owls*) and redeploy them in one tap.
- **Synergy:** class mix gives bonuses, such as Medic plus Heavy for sustain, or Scout plus Marksman for ambush strikes.

**Readiness.** A squad cannot launch unless it is ready.

| Factor | Effect | Fix |
| --- | --- | --- |
| Fatigue | Lower accuracy and morale after back-to-back missions | Rest in barracks (30 to 120 min) |
| Injuries | Soldier unavailable or deployed at reduced stats | Medbay, or speed up with Cryo-stock |
| Supplies | Ammo, medkits and fuel must be stocked | Fabricator output, supply runs |
| Morale | Low morale raises retreat and panic chance | Mess hall, leave, victories |
| Vehicle repair | Damaged support units reduce options | Garage |

**Orders and doctrine.** Before launch, choose one stance:

- **Cautious:** slower, lower risk, smaller rewards.
- **Standard:** balanced.
- **Aggressive:** faster, higher risk, bonus loot.
- **Silent:** avoids notice, adds no Signature spike, suited to scouting, rescues and capturing dampeners.
- **Overwhelming force:** big Signature spike, big reward, higher chance of clean success.

**Resolution.** Auto-resolve compares *squad power* (levels, gear, class synergy, morale) against *hex difficulty* (garrison, elites, terrain, Aegis Alert) modified by intel and doctrine, then rolls an outcome:

| Outcome | Result |
| --- | --- |
| Decisive success | Full rewards, no casualties, bonus XP |
| Success | Full rewards, minor injuries |
| Costly success | Objective met, casualties or lost gear |
| Retreat | Partial loot, squad returns wounded, hex unchanged |
| Rout | No rewards, heavy casualties, possible captured soldier |

Players can **take over any mission by hand** as a tactical battle, which usually beats the auto-resolve odds if they play well.

**Mid-mission events.** About one in three missions sends a decision to the player while the squad is out: an ambush on the road, a stranded civilian, an unexpected cache, or an Castellan waking. The player has a few minutes to respond, and if they do not, the squad uses its leader's judgment. These make the push notification worth opening.

**Support options**

- **Orbital strike:** the *Ember* fires once, spending Charge and adding a Signature spike.
- **Cinder reinforcements:** drop extra troops into a failing battle (not under an active Aegis Vigil).
- **Extraction:** pull out a doomed squad, abandoning loot.
- **Medevac:** recover wounded and stop a Rout.

**Mission modifiers.** Every mission rolls one or two of: *Night* (reduced vision, stealth bonus), *Storm* (no air support, slower travel), *Elite presence* (a Castellan buffs the garrison), *Timed* (a countdown for a bonus), *Hostages*, *Contested* (another squad's rival claim), *Ambush site*, or *Precursor relic* (extra salvage with a risk). This makes the same sector feel different on each visit.

**Signal link.** Every deployment adds a small Signature spike, scaled by size, doctrine and support used. Silent missions add none, so scouting, rescues and dampener captures can be done safely, while Overwhelming force plus orbital strikes and Cinder drops should be saved for moments that matter.

**Timers and F2P.** Mission timers, healing and fatigue can be shortened with Cryo-stock or an opt-in ad, but never skipped entirely, and nothing that affects combat strength is for sale.

## Tactical battle rules

Hand-played battles are turn-based squad fights on a grid, built to finish in about 10 to 20 minutes and to pause and save at any turn, so a phone player can play one in several short sittings.

**The battlefield**

- Maps are large and unexplored: about 56 by 56 (skirmish) to about 64 by 64 (assault and set-piece), in the spirit of XCOM's large urban and wilderness maps, often with several areas joined by chokepoints. Pods sit 12 to 20 tiles apart, so the squad spends a few turns travelling and scouting between fights and each fight has room to spread out. The squad starts in a small cleared landing zone and everything else is under fog of war.
- **Exploration.** The player does not know the layout, the objective's exact position or where the enemy is. The squad pushes into the fog, clearing ground area by area, and runs into pods it did not know were there. Explored ground stays revealed but dimmed; only what the squad can see right now shows live enemies.
- Pods are placed out of sight of the landing zone and spread across the map (typically 5 to 8 on a skirmish map), some guarding objectives, some patrolling, some dormant until a noise or a seen soldier wakes them. Their number and composition are never shown before contact.
- Tiles are open, half cover, full cover, high ground, hazard (fire, acid, precursor energy fields) or destructible.
- Cover shows as shield icons on tile edges.
- Soldiers see 8 tiles, Scouts 11. Enemies wait in groups (pods) that activate when first seen; on activation a pod scrambles to cover instead of taking a free shot (the XCOM "pod reveal").

**Turn flow**

1. **Player phase:** each soldier has 2 action points (AP).
2. **Actions:** Move (1 AP), Dash (2 AP, double distance), Shoot (ends the soldier's turn), Ability (1 or 2 AP), Overwatch (ends turn; fires at the first enemy that moves in view), Hunker (ends turn; cover doubled), Reload (1 AP), Use item (1 AP), Interact (1 AP: hack, carry, revive, objective).
3. **Enemy phase:** every Aegis unit acts, and overwatch fires as they move.
4. **Environment phase:** fire spreads, reinforcements drop, timers tick.
5. Repeat until the objective is met, the last soldier evacuates, or everyone is down.

**Range.** Almost every attack is ranged and needs line of sight. Each weapon has an ideal band in tiles: short 1 to 4 (SMGs, shotguns, Motes), medium 2 to 7 (rifles, machine guns, Pickets, Sentinels), medium-long 3 to 9, long 4 to 12 (DMR) and very long 5 to 14 (anti-materiel rifle). Inside the band there is no penalty; closer costs 4 aim per tile and farther costs 5. The only melee weapon is the late Spark grav maul. Maps are sized so most fights open at 6 to 10 tiles.

**Hit chance.** Hit % = Aim + range modifier − target Defense − cover (half 20, full 40) + 10 for high ground, kept between 5% and 95%. Flanked targets lose cover and give +25% crit chance. Hit and crit chances always show before firing.

**Shot results.** Every shot rolls once and lands as one of four results, shown as floating text and in the combat log: **Hit** (full damage), **Crit** (1.5 times damage), **Graze** or **Miss**. A graze is a near miss: a roll that misses by 10 or less (so a 65% shot grazes on rolls 66 to 75) still deals half damage, rounded down with a minimum of 1, and can never crit. The shot preview shows Hit %, Graze % and Crit % before firing, with the breakdown of every modifier (aim, range, cover, high ground, flank, grit, hunker). A graze counts as a miss for Grit.

**Overwatch.** A soldier on overwatch fires once at the first enemy that moves or acts in their line of sight, at −15 aim and without crits. Enemies on overwatch follow the same rule. Overwatch is lost when the soldier is hit or the turn comes round again.

**Evac.** Every map marks an extraction zone on the landing zone, outlined from turn 1. A soldier standing in it can **Evac** (1 AP): they leave the battle safe and keep all their gear and experience. Downed soldiers cannot be evacuated (no carrying in M1), so a retreat leaves them behind. The battle ends when no soldier is left on the map. The result is a **Victory** if the objective is done (every enemy destroyed, or the relay hacked), otherwise an **Abort**, which counts as a defeat in which the evacuated soldiers survive. On Hack relay the squad wins by hacking the relay and then evacuating every soldier still standing.

**Grit.** Each miss on a shot of 60% or better gives that soldier +10 aim on their next shot, shown openly. This keeps the tension but cuts the run of frustrating misses.

**Damage**

- Weapons deal a range, such as 3–5. Crits deal 1.5 times damage.
- Armor subtracts its value from each hit, to a minimum of 1.
- Aegis shields are a separate pool that takes damage first and recharges 3 per turn if the unit was not hit.
- **Kinetic** (human guns): full damage to health, half to shields.
- **Energy** (salvaged precursor weapons): double damage to shields, 0.75 times to health.
- **Explosive:** ignores and destroys cover, and strips 1 armor.
- The core tactic is **strip and drop**: break shields with energy, finish with kinetic.

**Statuses**

| Status | Effect | Ends when |
| --- | --- | --- |
| Suppressed | −30 aim, cannot overwatch | The soldier leaves the line of fire, or the suppressor dies |
| Burning | 2 damage per turn, no abilities | After 2 turns, or a Medic treats it |
| Stunned | Loses 1 AP next turn | It wears off |
| Marked | Attacks against the target get +20 aim | After 1 turn |
| Bleeding out | Downed; dies after 3 turns | An adjacent ally revives (1 AP), or a Medic at range |
| Panicked | Acts on its own for 1 turn | Rally, or it wears off |
| Shield-broken | Aegis shield stays down for 2 turns | It wears off |

**Will and panic.** When an ally dies or goes down, soldiers within 6 tiles roll Will; a failure means panic. A Sergeant or higher gives +10 Will to nearby soldiers. Bonded pairs give each other +15, or −30 if the partner falls.

**Command abilities.** A Lieutenant or higher brings one squad-wide ability per battle: **Rally** (clears panic, +1 AP to one soldier), **Coordinated Fire** (+15 aim for everyone for one turn) or **Fall Back** (everyone moves 3 tiles for free).

**Enemy behavior**

- Drones and Pickets swarm the weakest or most exposed soldier.
- Sentinels advance in pairs between full cover and try to flank.
- Lancers hold high ground and overwatch lanes.
- Walkers push forward and destroy cover.
- Castellans stay back, buff constructs and call reinforcements every 3 turns.
- Higher difficulty makes enemies smarter, not just tougher.
- Enemies focus-fire the soldier who is wounded, out of cover or already hit this phase. They weigh incoming fire and walk around overwatch lanes when they can (that caution fades after turn 5). Motes are expendable and care least.

**Lethality and balance targets (tuned in M1).** Victories are hard fought: the player is expected to take losses for small gains. Soldiers are fragile (base HP 4 before armor: Rifleman 6, Marksman 6, Heavy 8, Medic 4) and accurate (Aim: Rifleman 82, Marksman 92, Heavy 77, Medic 72); Aegis Aim is Mote 65, Picket 75, Sentinel 80. Cover, flanking and overwatch decide fights. Automated bots check the targets: a careless squad wins under 10% of skirmishes, a competent one roughly 35–55%, and wins usually cost at least one downed or dead soldier. Maps may define reinforcement waves that drop in the environment phase.

**Mobile pacing**

- The battle saves at the start of every player turn, so you can quit and resume at any time. There is no turn timer.
- Lengths: skirmish 12–20 turns (about 10–15 minutes); assault 20–30 turns over 2 stages; set-pieces up to 3 stages, saved between stages. Because every player turn is saved, a fight can be split across several short sessions.
- Enemy turns can play at double speed or be skipped.
- Random rolls are seeded when the battle starts, so reloading never rerolls a shot.

## Procedural battle maps

Every hand-played battle runs on a map generated from a seed. The same seed, biome, mission type and difficulty always give the same map, so a battle can be replayed, shared or checked by the server. Maps must feel designed rather than random: a readable street layout, buildings that make sense, clear points of interest, and enemy groups placed where a defender would put them.

**Inputs.** `seed`, `biome` (for example colony outskirts, ruined town, canyon wilds, precursor site), `missionType`, `difficulty` (act and Detection) and optional `modifiers` (Night, Storm, Elite presence and so on, from Squad deployment). The mission also picks the lighting mood.

**Pipeline.** Each stage is a pure function that reads the blueprint so far and adds to it. Each stage takes its own sub-seed, so changing one stage does not reshuffle the others.

1. **Plot.** A biome picks a plot template: the large-scale skeleton of the map. Examples are a grid of city blocks, a main road through outskirts, or a canyon with side pockets. The template lays the roads or paths and splits the rest into zones of standard sizes (8 by 8, 8 by 16 or 16 by 16 tiles). It marks which map edges the landing zone may sit on.
2. **Parcels.** Each zone is filled with a parcel from a hand-authored library: a small ASCII stamp such as a shop, a warehouse, a clinic, a yard, a car park, a plaza, a ruin, a graveyard or a Aegis pylon field. Parcels may be rotated and mirrored, and each comes in several variants. Each parcel declares its size, biomes, kind, which edges have entrances (they must meet a road or path) and its sockets.
3. **Sockets.** Sockets are named spots inside a parcel that later stages fill in:
   - `poi`: a point of interest, tagged by what can go there (terminal, cache, captive, pylon, vehicle, defend point, extraction).
   - `pod`: a defensible spot for an enemy group.
   - `lz`: a possible landing zone.
   - `scatter`: an area for loose cover.
4. **Mission layer.** The mission type chooses its points of interest from the sockets: what it needs, how many, and how far each must be from the landing zone. It places the objective there and records it on the map. A mission type that finds no fitting socket asks for a different parcel and the map is regenerated.
5. **Enemy groups.** A pod budget comes from difficulty and mission. Groups are drawn from the act's enemy roster, then placed on `pod` sockets. At least one group guards each objective. Others hold buildings dormant or patrol the roads between points of interest. No group may see the landing zone, groups sit 12 to 20 tiles apart, and the group nearest the landing zone is the weakest.
6. **Dressing.** Loose cover is scattered in `scatter` areas and along streets, surfaces are set (road, pavement, dust, turf), and lighting comes from the mission.
7. **Validation.** Every open tile is reachable from the landing zone. Every objective and extraction point is reachable. The landing zone is out of sight of every group. Group spacing and cover density per area are within their bands, and generation is fast enough (under 200 ms on a phone). A map that fails is retried with the next sub-seed, up to a few times. If that also fails, a hand-made fallback map for the biome is used. Generator tests run many seeds and must never fall back.

**Biomes.** Each biome belongs to a region of Eden and has its own plots, parcels and art theme. Every biome uses the same terrain rules (open, half cover, full cover, high ground, hazard); only the art changes what a tile looks like. All biomes keep the restrained map palette.

| Biome | Region (act) | Plots | Parcels and landmarks | Art theme |
| --- | --- | --- | --- | --- |
| Colony outskirts | Ashfall Canyon edge (I) | City grid, main road | Shops, clinic, warehouses, yards, car parks, plazas, ruins, graveyard, water tower | Concrete, prefab huts, containers, asphalt |
| Ashfall Canyon | Ashfall Canyon (I) | Winding canyon floor with side pockets; a dry wash between two mesas | Rock outcrops, boulder fields, mesa shelves (high ground) with ramps, a wrecked lander (landmark), a miners' camp of tents and containers, a dry wash | Rust-brown rock, ash, scrub; full cover is rock and boulders, high ground is a rock shelf |
| Silverrun farmland | Silverrun Basin (II) | Country road with farmsteads; field grid with an irrigation channel | Farmhouse and barn (walk-in), silo (landmark), fields with crop rows, hedgerows, fences, hay bales, an orchard, a pump station | Muted olive fields and grey timber; full cover is hedges, stone walls, silos and machinery, half cover is fences and hay bales |
| Precursor site | The Glass Flats (II) | Concentric rings around a central node; a causeway between pylon fields | Pylon fields, monolith rows, energy pools (hazard), raised daises (high ground), a central node (landmark), human salvage camps at the edge | Black fused glass and grey stone; Aegis structures keep their own violet and teal accents, which count as actor colour |

**Points of interest.** A map always has a few landmarks the player can navigate by, such as a tall building, a plaza, a crashed ship or a Aegis pylon. The mission's objective always sits at one of them, and its parcel is built to be fought over: several approaches, cover on the way in, and a defensible spot.

**Mission types.** Each mission type is one definition that names its point-of-interest needs, pod rules, win and loss conditions and turn timer, if any. A new mission type is added by writing that definition, plus any new parcels or sockets it needs and the engine rule for its objective. Biomes, plots, parcels, pod templates and mission types are all registries, so content can grow without touching the generator.

| Mission type | Point of interest | Win | Notes |
| --- | --- | --- | --- |
| Eliminate | None (landmarks only) | Every Aegis unit is destroyed | The current skirmish |
| Hack relay | A terminal at least 26 tiles' walk from the landing zone, guarded by two groups | A soldier spends 1 AP beside the terminal, then every standing soldier evacuates from the landing zone (the dropship is the extraction point), or the squad clears the map | First objective mission. Guards stay near the terminal until it is hacked. Downed soldiers not carried out are left behind |
| Recover | A supply cache | A soldier carries the cache to the extraction point | Carrying slows the carrier |
| Rescue | Captive colonists | The captives reach the extraction point alive | Captives follow the nearest soldier |
| Sabotage | A Aegis pylon or factory core | It is destroyed (explosives or damage) | Destroying it wakes nearby groups |
| Capture node | A precursor node console | An Engineer hacks the console (2 turns of Interact) while the squad holds the area | The hack can be interrupted; holding wins the node intact |
| Defend | A defend point near the centre | Hold it for a set number of turns | Waves arrive from the edges |

The first build ships Eliminate and Hack relay. Capture node and Sabotage come with the hex map in M3; the others are added later on the same framework.

## Auto-resolve and manual play

Every mission can be fought by hand or auto-resolved. Auto-resolve is quick and fair, but a well-played manual battle always pays more.

**Choosing a mode.** At launch the player picks Manual or Auto. A manual squad travels the map in real time; on contact the player gets a "Squad in contact" notification. The battle waits up to 60 minutes, then auto-resolves on Cautious if nobody opens it. An auto mission can be taken over when a mid-mission event offers **Take Command**.

**The formula**

- **Soldier power** = 10 × rank level (Recruit 1 to Captain 6) + 8 × weapon tier + 8 × armor tier + 5 per bonded pair. Wounded soldiers count half.
- **Squad power (SP)** = total soldier power + support unit power, × class synergy (1.00 to 1.15) × morale (0.80 to 1.10).
- **Hex difficulty (SD)** = garrison power × Aegis Alert (tier 1: 1.0, each tier +10%) × modifiers (Night +10%, Storm +10%, Elite presence +25%, Hostages +15%) × intel (unscouted 1.0, scouted 0.9, deep-scouted 0.8).
- **Power ratio (R)** = SP ÷ SD. The briefing shows R as a green, amber or red odds bar.

**Outcome odds by power ratio**

| R | Decisive | Success | Costly | Retreat | Rout |
| --- | --- | --- | --- | --- | --- |
| 1.5 or more | 60% | 30% | 10% | 0% | 0% |
| 1.2 to 1.5 | 30% | 45% | 20% | 5% | 0% |
| 1.0 to 1.2 | 10% | 40% | 30% | 15% | 5% |
| 0.8 to 1.0 | 0% | 20% | 35% | 30% | 15% |
| Under 0.8 | 0% | 5% | 20% | 40% | 35% |

**Doctrine effects.** Cautious counts R as 0.2 higher but cuts loot by 25% and adds 50% to duration. Aggressive adds 25% loot, cuts duration by 25% and adds 10 points to Rout. Silent adds no Signature spike but has a 20% chance of being detected, which turns it Standard. Overwhelming force counts R as 0.3 higher and triples the spike.

**Casualties.** Each soldier rolls once after the outcome.

| Outcome | Injury | Death | Captured |
| --- | --- | --- | --- |
| Decisive success | 0% | 0% | 0% |
| Success | 10% | 0% | 0% |
| Costly success | 30% | 5% | 0% |
| Retreat | 40% | 8% | 0% |
| Rout | 60% | 20% | 10% |

A Medic in the squad halves death chance, and each armor tier lowers it by 1 more point. A captured soldier can be saved with a Rescue mission within 72 hours. In Story mode, deaths become severe injuries.

**Manual versus auto rewards**

- Manual: full loot, +25% XP, and kills go on the soldier's service record.
- Auto: 90% loot and 80% XP.
- Set-piece and boss missions are manual by default. Story mode lets them auto-resolve at half rewards.

**After-action report.** Both modes end with a short report: outcome, loot, XP, a kill feed, the squad's MVP, and one line naming the moment that decided the fight (for example, *Hale's overwatch shot saved Ortiz*). Auto battles generate this line from their rolls, so every fight leaves a story.

## Enemy roster

The ground war has 9 Aegis units, 4 Pale units and 5 bosses. Stats are listed as health / shield / armor. The ships and platforms fought in orbit are in the ship defense section. In the code, Aegis units keep the internal faction id `vael` and their first-draft unit ids (`warden`, `skitter` and so on), so the art and data files do not need renaming; only the shown names change.

**The Aegis (precursor constructs)**

All Aegis units are machines: smooth, elegant shells with glowing seams, built to last ten thousand years. They never panic, never retreat and never talk.

| Unit (code id) | Tier | First seen | HP / Sh / Ar | Attack | Behavior and counter |
| --- | --- | --- | --- | --- | --- |
| Mote (`mote`) | 1 | Act I | 3 / 0 / 0 | Arc zap 1–2 | Drone that swarms in threes and bursts for 1 on death. Overwatch and kinetic fire. |
| Picket (`skitter`) | 1 | Act I | 4 / 2 / 0 | Needle pistol 2–3 | Light crawler that falls back when its Sentinel is destroyed. Kill the Sentinel first. |
| Sentinel (`warden`) | 2 | Act I | 8 / 6 / 0 | Arc rifle 3–5 | Shielded garrison construct; works in pairs that flank and recharge. Strip and drop. |
| Lancer (`sentry`) | 2 | Act I | 5 / 0 / 1 | Beam rifle 4–6 | Marksman with a frontal shield gauntlet; holds high ground. Flank it or use grenades. |
| Stalker (`stalker`) | 2 | Act II | 7 / 4 / 0 | Energy blade 5–7 | Cloaked until within 3 tiles or scanned. Pulse sensors and Scouts. |
| Bulwark pair (`colossus`) | 3 | Act II | 20 / 0 / 3 each | Grav cannon 5–8, area | Heavy constructs, always two; if one falls the other gains +1 AP. Its back takes double damage. Flank and explosives. |
| Breaker (`walker`) | 3 | Act II | 40 / 10 / 4 | Mortar 4–6 in 3×3 | Siege walker that advances and destroys cover; legs can be disabled. Anti-armor and Engineers. |
| Skiff (`skiff`) | 3 | Act II | 30 / 10 / 2 | Turret 3–4 | Dropship from the nearest Foundry; lands 3 units every 3 turns until shot down. Heavy weapons. |
| Castellan (`hierarch`) | 4 | Act III | 18 / 8 / 1 | Grav maul 6–9, knockback | Command node that gives constructs +15 aim and calls reinforcements every 3 turns. Mark it and focus fire, or hack it. |

**The Pale (Act V)**

The Pale's landing force is cold, quiet and industrial, built to harvest, not to hold ground. They make no sound on the battlefield: Pale units are never announced in the enemy-phase log unless a soldier can see them, and their pods do not stir when they wake. Every unit drains something, and anything they kill crumbles to ash.

| Unit | HP / Sh / Ar | Attack | Behavior and counter |
| --- | --- | --- | --- |
| Hush | 5 / 0 / 0 | Siphon 2–3 | Silent drone that heals itself by the damage it deals; soldiers it hits cannot overwatch next turn. Kill it before it feeds. |
| Gleaner | 9 / 4 / 1 | Hook arm 4–6, pulls a soldier 2 tiles | Hunter that drags soldiers out of cover. Stay in pairs; shotguns and flashbangs. |
| Winnower | 15 / 0 / 2 | None | Rooted extraction spike. Every turn it stands, soldiers within 4 tiles lose 1 HP and the ground around it turns to ash (cover tiles crumble). Explosives and focus fire. |
| Thresher | 16 / 8 / 2 | Extraction beam 5–7 in a line | Heavy that strips shields and armor from everything it hits. Break its shield with energy, then flank. |

**Escalation.** Each enemy escalates by its own meter. The Aegis Alert sets which Aegis units garrison and counterattack (see The Signal and the Aegis Alert). Detection sets what the Pale send (see the same section and Ship defense).

| Aegis Alert | Change to Aegis forces |
| --- | --- |
| 1 Dormant | Motes, Pickets and Sentinels |
| 2 Watchful | Sentinels gain +2 shield; Lancers and Skiffs join counterattacks |
| 3 Roused | Lancers start cloaked; a Stalker guards every stronghold; Bulwarks appear |
| 4 Mobilized | A Castellan commands every stronghold; Breakers join counterattacks |
| 5 Purge | All Aegis units +20% HP; Ascendant elite versions of every unit appear |

**Difficulty.** Recruit gives enemies 20% less HP. Veteran is standard. Legendary gives +25% HP, one extra enemy per pod, smarter target choice and a faster Alert.

**Bosses**

| Boss | Act | Mechanic |
| --- | --- | --- |
| Kel-Vas, Sentinel Prime | I | An overshield that only energy or explosives break. At half health it cloaks and calls in 6 Motes. |
| The Plough, a Breaker | II | Three legs and a core. Destroy two legs to bring the core down; it erases cover each turn. |
| The Triad, a Castellan cell | III | Three linked Castellans; each one destroyed makes the rest stronger. They counter your most-used tactic from earlier battles, such as smoke against heavy overwatch. |
| The High Vigil, the Aegis's orbital citadel | IV | An orbital duel while a ground squad destroys its anchor pylons. Each pylon destroyed drops its shields for 20 seconds of the orbital fight. |
| The Ashen Herald, a Pale harvest engine | V | A colossal drill that lands on the battlefield and drains it: every turn, cover turns to ash and soldiers lose max HP. Cut its three siphon roots, then breach the core. |

## Weapons, armor, gadgets, vehicles and crafting

Every soldier carries a primary weapon, a sidearm, one gadget, one utility item and armor. Squads can add one vehicle or drone. Gear is crafted, never rolled from random loot, so progress is always a choice.

**Weapons**

| Weapon | Classes | Damage | Range | Ammo | Type | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| CR-7 Service Rifle | Rifleman, Engineer | 3–5 | Medium | 4 | Kinetic | Can suppress |
| BR-9 Burst Rifle | Rifleman, Scout | 4–6 | Medium to long | 3 | Kinetic | +10 aim at long range |
| M-12 SMG | Scout, Medic | 2–4 | Short | 5 | Kinetic | +1 Mobility |
| SG-4 Breacher | Rifleman (Breacher) | 5–8 | Short | 3 | Kinetic | +20 crit when adjacent |
| DMR-11 Marksman Rifle | Marksman | 5–7 | Long | 3 | Kinetic | No aim penalty after moving |
| AM-50 Longbow | Marksman | 7–10 | Very long | 1 | Kinetic | Cannot fire after moving; ignores 2 armor |
| HMG-6 Saw | Heavy | 4–6 | Medium | 6 | Kinetic | Suppresses a 3-tile cone |
| RL-3 Hammer | Heavy | 6–9 | Medium | 2 | Explosive | 3×3 blast |
| P-9 Sidearm | All | 2–3 | Short | Unlimited | Kinetic | Swap costs no AP |
| Arc Caster | Any, after Precursor research | 3–5 | Medium | 4 | Energy | Breaks shields fast |
| Beam Lance | Marksman, after Precursor research | 6–9 | Long | 2 | Energy | Pierces Lancer gauntlets |
| Grav Maul | Spark | 7–10 | Melee | None | Energy | Knocks the target back 2 tiles |

Each weapon has three marks. Mk II and Mk III each add +1 damage and +5 aim, and need Ballistics I and II.

**Attachments** (Armory, 1 to 3 slots): Scope (+10 aim), Extended magazine (+1 ammo), Stock (+10 crit), Laser sight (+5 aim, +5 crit), Suppressor (halves Silent-mission detection chance, −1 damage).

**Armor**

| Armor | Classes | Armor | Mobility | HP | Notes |
| --- | --- | --- | --- | --- | --- |
| Light | Scout, Medic | 1 | +1 | +0 | Second utility slot |
| Medium | Rifleman, Marksman, Engineer | 2 | 0 | +2 | None |
| Heavy | Heavy | 3 | −1 | +4 | None |
| Cinder drop armor | Cinders | 2 | 0 | +3 | Survives orbital drops; +1 AP on the landing turn |
| Powered armor | Spark | 4 | +1 | +6 | Personal shield of 4 that recharges |

Armor Mk II and Mk III each add +1 armor and +2 HP.

**Gadgets** (one slot; Doctrine research adds a second)

- **Frag grenade:** 4 damage in 3×3, destroys cover.
- **EMP grenade:** removes up to 6 shield; disables drones and vehicles for 1 turn.
- **Smoke grenade:** +20 Defense in 3×3 for 1 turn.
- **Flashbang:** stuns in 3×3 and reveals Stalkers.
- **Medkit:** heals 4 or stabilizes a downed soldier.
- **Combat stim:** +1 AP now, −10 aim next turn.
- **Drop wall:** full cover on one tile edge for 2 turns.
- **Shield dome:** blocks all shots into a 3×3 area for 1 turn.
- **Grapple line:** move up to 6 tiles to high ground, or pull a light enemy out of cover.
- **Pulse sensor:** reveals cloaked units within 8 tiles for 2 turns.
- **Repulsor:** pushes adjacent enemies back 3 tiles.
- **Thruster pack:** a free 2-tile move, once per battle.

**Utility items:** Ammo pouch (+1 ammo), Plating (+1 armor), Trauma kit (self-revive once), Comms unit (+5 Will to allies within 4 tiles).

**Vehicles and drones** (one support slot per squad)

| Support unit | Unlock | Stats | Role |
| --- | --- | --- | --- |
| Recon drone | Act I | HP 6 | Sees 12 tiles; marks targets |
| Turret kit | Act I | Two turrets, 3–4 damage | Deployable fire support |
| Mule light vehicle | Act I | HP 20, armor 1, gun 3–5 | Squad travel +20%; carries 2 soldiers across the grid |
| Bulldog APC | Act II | HP 35, armor 3 | Mobile full cover; soldiers inside can be revived |
| Walker suit | Act III | HP 30, armor 3, HMG and rockets | One-pilot exosuit for a Heavy or Engineer |
| Ironclad tank | Act IV | HP 50, armor 5, cannon 8–12 area | Breaks strongholds; slow |

**Crafting**

- Weapons, gadgets, drones and turret kits come from the Fabricator; armor from the Foundry; vehicles from the Garage.
- Mk I costs 50–150 A. Mk II costs 3 times that plus 10 S. Mk III costs 8 times that plus 40 S. Crafting takes 10 minutes to 4 hours.
- Blueprints unlock through research.
- Gear sits in a shared armory. It is only lost when a soldier dies in a Rout, and a Recovery mission can bring it back.

**Unique items.** No random rarity and no loot boxes. Instead there are **Relics**, named precursor artifacts from bosses and Precursor relic missions with one special effect each, and **Legacy weapons**: a fallen hero's weapon passed to a new soldier, carrying the hero's name and +5 aim.

**Cosmetics.** Paint schemes, helmet variants, emblems and colony decor are earned in play, and some are sold in the store. They never change stats.

## The Signal and the Aegis Alert

Two enemies, two meters, two different answers. The Pale hear how **loud** you are. The Aegis answers how **big** you are. A player can grow wide and quiet behind dampeners, or strong and loud behind walls, but the two pull against each other: dampeners cost the Alloys and Engineers that walls and soldiers need, and every settlement adds to both meters.

### Signature and Detection (the Pale)

- **Signature** is how loud you are right now, recomputed whenever anything changes. It counts the ship's reactors and comms, settlements, mines, landing pads and shuttle runs, minus dampening. Dampening comes from Dampener Cores aboard, Dampener Pylons and captured sensor-dampener nodes on Eden, tight-beam comms, and running the *Ember* dark.
- **The noise floor** is the level the Pale's sweeps cannot pick out of Harrow's background radiation. It starts at 8.
- **Detection** (0 to 100) is how close the Pale are to finding Eden. Every hour it rises by 0.1 for each point of Signature above the floor. It falls by 0.25 an hour while Signature is at or below the floor, twice as fast while the *Ember* runs dark.
- **Spikes** add Detection at once: an orbital drop, an orbital strike, a research breakthrough, a big battle. A whisper probe that escapes alive adds the most.

| Detection | What the Pale do |
| --- | --- |
| 0 to 25 | Nothing; the Aegis is the only enemy |
| 26 to 50 | Pale recon sweeps pass through Harrow; the Aegis goes still while they pass |
| 51 to 75 | A whisper probe arrives every 24 hours; one that escapes locks your system |
| 76 to 90 | Probes every 12 hours, plus shade cutters that hunt the *Ember* |
| 91 to 100 | The harvest fleet is inbound with a countdown |

Detection cannot pass the current act's cap until that act's finale (see Economy and balance), so the first probe arrives in Act III, as the story intends.

### Footprint and the Aegis Alert (the Aegis)

- **Footprint** measures how much of a threat you are to the Aegis. It counts what you hold and what you can fight with: hexes, settlements, captured nodes, soldiers, Sparks and vehicles (numbers in Economy and balance).
- **The Aegis Alert** has five tiers and follows Footprint, so the Aegis's counterattacks come **more often, in greater numbers and with heavier units** as the player grows in power.
- **It adapts slowly and forgets slowly.** The Alert can rise at once, but it drops by at most one tier every two days, so a player cannot shed territory to dodge it.
- **It hates noise.** A Signature spike in an Aegis region raises the Alert there by one tier for 24 hours.

| Alert | Footprint | Counterattack every | Counterattack size | Also |
| --- | --- | --- | --- | --- |
| 1 Dormant | 0–19 | 24 hours | 1 pod | Foundries build every 6 hours |
| 2 Watchful | 20–44 | 12 hours | 2 pods | Patrols probe your borders |
| 3 Roused | 45–79 | 8 hours | 2 pods and a heavy | Foundries build every 4 hours |
| 4 Mobilized | 80–129 | 6 hours | 3 pods, a heavy and a Castellan | Two hexes can be hit at once |
| 5 Purge | 130+ | 4 hours | A full assault group | Pylons rebuild; Ascendant units |

- **Targets.** Each counterattack hits the hex whose garrison is weakest against its local pressure; a settlement is hit only when no border hex is weaker.
- **Answering.** A counterattack can be fought by hand as a Defense battle, auto-resolved against the hex's garrison, or met by a Cinder drop.
- **Offline protection.** Counterattacks only start while the player is online or within 30 minutes of their last session. Otherwise at most one waits for their return, so nobody loses a settlement overnight without a chance to respond.
- **Act caps.** The Alert cannot pass tier 2 in Act I, 3 in Act II or 4 in Act III. Footprint earned above the cap becomes **Pressure**: every 10 points adds an extra counterattack that day. Players can push hard, but they cannot skip the story's pacing.

**Aegis Vigils.** Precursor platforms orbit over several regions of Eden. While a Vigil is active:

- Its region cannot receive Cinder drops or orbital strikes.
- The *Ember* takes fire if it crosses the region.

Capturing the region's **Uplink** node silences the Vigil, and destroying the Vigil in orbit opens the region for good.

## Ship defense and ship upgrades

The *Ember* is the player's strategic engine and their biggest liability. It cannot flee at no cost, and it cannot be replaced: losing it ends the campaign.

**What the ship gives the ground war**

- **Orbital strikes:** one-shot strikes that break a stronghold or save a failing squad. Limited by Charge.
- **Cinder drops:** emergency troops into any hex not under a Vigil.
- **Cryo wakes:** new colonists in batches, spent from Cryo-stock.
- **Fabrication:** high-tier gear and improvements dropped to the surface.
- **Scanning:** wider map vision and Aegis movement forecasts.

**Orbital encounters** are **real time with pause**: the player can pause at any moment to give orders, then let the fight run. An encounter lasts about 1 to 3 minutes. The design takes the genre's pause-and-plan feel; the ship, systems, enemies and layout are our own.

**When they happen**

- A Pale whisper probe arrives (see The Signal and the Aegis Alert).
- The *Ember* crosses an active Aegis Vigil's region, or the player attacks one.
- Shade cutters at Detection 76 and above, and the harvest fleet at 91 and above.
- Story: the prologue (a Vigil), Act II chapter 7 (the first Vigil you choose to fight), Act III chapter 9 (the first probe) and the Act IV boss.

**The vault is the ship.** Every combat station is a room in the vault, and the crew who staff that room man the station. A well-run vault fights better.

| Station | Vault room | What it does in combat |
| --- | --- | --- |
| Helm | Bridge | Evasion; burns, hiding and jumps |
| Power | Reactor | Power bars to share between systems |
| Shields | Shield Deck | Shield layers and recharge speed |
| Weapons | Weapons Deck | Rail cannon, volley pods and targeted subsystem shots |
| Sensors | Sensor Suite | Reveals enemy intent, subsystems and jump charge |
| Repair crews | Quarters and Medbay crews | Repair damaged systems and hull breaches |

An unstaffed station still works at half effect, so the ship never fully shuts down. Wounded crew go to the Medbay and are missing from their station until healed.

**How the fight plays**

1. **Power.** The Reactor gives 6 power bars (up to 10 with upgrades). Drag bars between Shields, Weapons, Engines and Sensors at any time.
2. **Weapons.** Each weapon charges over time. When it is ready, pick a target. On a probe or ship, pick a **subsystem**: Engines, Comms, Weapons or Shields. A destroyed subsystem stops working.
3. **Orders:**
   - **Evasive burn** (1 fuel): doubles dodge for 10 seconds.
   - **Run dark:** weapons and shields off; enemies must keep finding you with sensors.
   - **Emergency repair.**
   - **Launch Cinders:** drops troops into a ground battle in that region.
4. **Pause** with the space bar or the pause button. Orders given while paused happen the moment play resumes.

**Whisper probe interception.** Pale probes are **fast and evasive, not tanky**, and utterly silent until they are close.

- A probe scans for 40 to 60 seconds, then charges its jump drive.
- If it jumps out alive with its comms intact, it reports your coordinates: Detection +15 and a system lock.
- The goal is not just to survive but to **disable its comms or engines before it jumps**:
  - Destroyed comms stop the report.
  - Destroyed engines stop the jump.
  - A destroyed probe yields Pale salvage for research.

**Win and loss.** Win by destroying or disabling every enemy, or by staying dark until they lose you. At 0 hull the *Ember* must make an emergency burn (3 fuel) to escape. With no fuel left the ship is lost and the campaign ends; outside Ironman the player can retry from the start of the act.

**Persistent damage.** A system hit to zero stays broken after the fight. Its room aboard shows the damage and stops working until it is repaired for Alloys and 2 to 8 hours: a broken Weapons Deck means no orbital strikes, a broken Drop Bay means no Cinder drops.

**Ship systems**

| System | What it does | Level 1 to 5 |
| --- | --- | --- |
| Hull | Ship health | 100 / 140 / 180 / 240 / 300 |
| Shields | Layers that each block one hit, then recharge | 1 / 1 / 2 / 2 / 3 layers |
| Point defense | Shoots down missiles and drones | 30 / 40 / 50 / 60 / 70% intercept |
| Spinal rail cannon | One huge shot after a long charge | 40 / 55 / 70 / 85 / 100 damage |
| Volley pods | Fast missile salvos; good against evasive probes | 6 / 8 / 10 / 12 / 15 damage |
| Engines | Dodge chance | 10 / 15 / 20 / 25 / 30% |
| Sensors | What you can see of the enemy | Basic / subsystems / intent / jump timer / cloaked ships |
| Stealth plating | Lowers the ship's share of Signature | −0 / 10 / 20 / 30 / 40% |
| Strike array | Orbital strikes on the ground | Charge 3 / 3 / 4 / 4 / 5; unlocks precision, line and carpet strikes |

**Enemies in orbit**

| Enemy | Side | First seen | HP / Shield | Behavior |
| --- | --- | --- | --- | --- |
| Vigil | Aegis | Prologue | 80 / 2 layers | Stationary platform; fires a heavy beam on a timer; silenced by its Uplink on the ground |
| Whisper probe | Pale | Act III | 20 / 0 | Very fast and evasive; scans, then jumps. Disable comms or engines |
| Shade cutter | Pale | Act IV | 60 / 1 layer | Hunts the *Ember* and calls probes; flees at half health to report |
| Chaff tender | Pale | Act IV | 80 / 1 layer | Releases swarms of harvest drones every 10 seconds; point defense counters them |
| Lamprey | Pale | Act IV | 50 / 2 layers | Fast; latches on and boards the *Ember* if shields are down |
| The High Vigil | Aegis | Act IV boss | 400 / 4 layers | The Aegis's orbital citadel, anchored by pylons on the ground |

**Boarding actions.** When a lamprey latches on, boarders cut into a room on the hull ring. The room's crew fight back with their Combat skill (Fallout Shelter style), or the player sends a squad aboard for a short tactical battle in the *Ember*'s corridors.

**Running dark.** A switch on the ship screen. While dark, the ship's share of Signature drops to zero and Detection falls twice as fast. But the vault runs on emergency power: production drops 70%, and there are no orbital strikes, cryo wakes, drops or shuttle runs.

**Fuel and hiding.** The tank holds 10 fuel. A Fuel Refinery on Eden (an improvement unlocked by research) adds 1 per day. Evasive burn costs 1. Hiding behind Eden's moon costs 2 and halves new Detection for 24 hours. Hiding in Harrow's asteroid belt costs 4 and stops new Detection from the ship for 24 hours, but the shuttle cannot reach Eden while there.

**Auto option.** Wren can command any orbital encounter at 80% efficiency, for players who prefer to stay below. Wren always targets probe comms first.

## Campaign in five acts

The campaign is a **hidden-truth story told through play**: each act answers one question and raises a bigger one. Every act has four chapters, one set-piece mission, one irreversible choice, a boss and a cliffhanger. Roughly 6 to 10 hours of active play per act, spread over weeks.

**What really happened on Eden (revealed across the campaign)**

1. **Ten thousand years ago, the Pale came to Eden.** The Precursors had no fleet. They had the **Pyre**: a planetary weapon that burns everything in the sky above it.
2. **They fired it once.** The Pyre destroyed the harvest fleet in orbit. The backlash fused the Glass Flats, and the harvest that had already begun left the Ashfall. Most of the Precursors died in that one day.
3. **The survivors built the Aegis** with what they had left. They gave it a single mandate: keep Eden silent, so that the Pale never hear it again. Destroy anything loud. Answer any threat in proportion to its size.
4. **Then they died out.** For ten thousand years the Aegis has kept Eden quiet, and that is why Eden is still alive. The Aegis is not hostile to life; it is hostile to noise.
5. **Humanity is the loudest thing Eden has heard since the Pyre.**
6. **UTSC High Command knew.** Probes had found the Vigils and the Glass Flats. The *Ember*'s sealed orders, carried by Commander Okafor-Reyes, are not to settle Eden. They are to find the Pyre, take it, and bring it home as a weapon. The colonists in cryo were cover, and a reserve.

**Recurring cast**

- **Wren**, the ship's AI. She has read the sealed orders and is not allowed to say so. Over the campaign she breaks her orders one at a time.
- **Commander Adaeze Okafor-Reyes**, executive officer: loyal to UTSC, sure that a weapon is the only way humanity survives, and not wrong.
- **Dr. Imani Takeda**, chief of life sciences: the first to realize what the ash is, and the voice of Eden's life.
- **Dax Moreau**, chief engineer: cheerful, irreverent, and the first human to understand how the Aegis thinks.
- **Sgt. Kestrel Hale**, the first Cinder: blunt, brave, and still looking for the OAST squad she lost in the war at home.
- **The Archive**: fragments of precursor records, recovered from Aegis vaults and read aloud by Wren, which tell the Precursors' own story in pieces.

**Prologue: The Last Burn (tutorial, 15 minutes).** The *Ember* drops out of its jump over Eden and an Aegis Vigil opens fire. In the first orbital encounter, the player chooses which of three modules to save as the ship takes hits: Hydroponics, the Reactor or the Barracks. The loss sets your starting weakness, and the *Ember* limps into a high orbit with most of its decks sealed.

**Act I: Landfall (Detection cap 25, Alert cap 2).** Restore the *Ember*'s first decks, wake the first colonists, and found the **Landfall Base** in Ashfall Canyon.

- *Set-piece:* **Hold the Landfall**, a timed defense of the base on its first night, which you can only win by sacrificing something.
- *Choice:* wake the 50 colonists you need, or the 50 who volunteered. Skill or heart.
- *Boss:* Kel-Vas, Sentinel Prime, at the canyon mouth.
- *Cliffhanger:* the dying Sentinel Prime broadcasts a pulse on every band at once. Wren translates one word and hides the rest. The word is *quiet*.

**Act II: The Quiet Frontier (cap 50, Alert cap 3).** Push into Silverrun Basin and the Glass Flats. Found new settlements, capture the first sensor-dampener node, and learn to grow without being heard. Cinders are born.

- *Set-piece:* **The Long Convoy**, escort the first settler teams across the basin under Aegis attack.
- *Choice:* in the Glass Flats lies the wreck of a Pale whisper probe, ten thousand years old. Strip it for its technology (Moreau), at a Signature spike, or bury it and its silence with it (Takeda).
- *Boss:* the Plough, a Breaker tearing up the basin.
- *Cliffhanger:* the first live Pale sweep passes through Harrow. Every Aegis construct on the planet goes still until it is gone, and Takeda's instruments read the ash on the Ashfall as harvested life.

**Act III: The Long Dark (cap 75, Alert cap 4).** Whisper probes enter the system and the *Ember* must run dark. The vault strains, and the crew start to ask questions.

- *Set-piece:* **Silent Running**, a survival chapter in which the ship hides on emergency power while the ground fights unsupported.
- *Choice:* a fever spreads through the settlements. Send the scarce power to the Medbay and save the sick, or to the Spark Forge and finish the first Sparks before the Triad strikes.
- *Boss:* the Triad, a Castellan cell that has learned your tactics.
- *Cliffhanger:* Wren breaks her orders and plays the sealed orders to the commander. Okafor-Reyes confirms them: the mission was always the Pyre.

**Act IV: Last Vigil (cap 90, Alert cap 5).** The Archive gives up the truth about the Pyre and the Aegis. The Pyre lies in the **Vault** under the Spire on the Drowned Coast, guarded by the Aegis's last and greatest defenses.

- *Set-piece:* **The Vault Assault**, a multi-stage battle with persistent damage across several play sessions, while the High Vigil fights the *Ember* above.
- *Choice:* what to do with the Vault.
  - **Take the Pyre** (Okafor-Reyes): bring humanity a weapon that can kill a harvest fleet.
  - **Seal the Vault** (Takeda): leave the Pyre where it lies, keep Eden alive, and hope silence is enough.
  - **Take the Aegis** (Wren and Moreau): rewrite the network's mandate so that it protects humanity too, with its dampening, Vigils and constructs on your side.
- *Boss:* the High Vigil, the Aegis's orbital citadel.
- *Cliffhanger:* the Vault's waking is heard, or a probe gets out. Somewhere in the dark, a harvest fleet turns toward Harrow.

**Act V: Silent Harvest (cap 100).** The Pale arrive, quietly. Their extraction engines land on Eden and the ash begins to spread. Every system is a trade between saving the *Ember*, the settlements or the Vault, and your earlier choices decide who is still alive to fight beside you.

- *Set-piece:* **Silent Harvest**, a final battle across orbit, the settlements and the Vault at once.
- *Ending:* see Endings.

**Between acts:** a short interlude from Wren's logs, an Archive fragment, a Memorial Wall tally, and the officers' verdicts on the commander: who trusts you, who doubts you, who is gone.

**Consequences that carry forward.** Every major choice sets a flag: who lives, which officers trust the commander, how loud the colony has been, how much of Eden has turned to ash. Act V checks about 20 of these, so two campaigns rarely end the same way.

## Campaign chapters and the map of Eden

The full campaign is a prologue plus 20 chapters, four per act, played across about 90 hexes of interest in eight regions. Each chapter is one story mission, 2 to 4 ship or settlement goals and 1 to 3 side missions, about 2 hours of play over a day or two.

**Regions of Eden**

| Region | Act | Terrain | Focus |
| --- | --- | --- | --- |
| Ashfall Canyon | I | Grey ash canyons, wrecked landers, mesas | Alloys, the Landfall Base |
| Silverrun Basin | II | River flats and farmland | Rations, the first settlements |
| The Glass Flats | II | A desert of fused glass, frequent storms | Data from precursor ruins, the probe wreck |
| Thornwood | III | Alien forest, short sight lines | Rations, Stalker ambushes |
| Shardspine Mountains | III | Peaks, passes, high ground | Alloys, the Triad's command node |
| The Drowned Coast | IV | Flooded precursor ruins and tides | Salvage, the Spire |
| The Spire and the Vault | IV–V | The Precursors' last structure | Relics, the Pyre |
| The Pale Reach | Optional | Polar ice and ash: the one region the first harvest finished | Challenge hexes and unique gear |

**Act I: Landfall (Ashfall Canyon)**

| # | Chapter | Story mission | Ship or settlement goal | Unlocks |
| --- | --- | --- | --- | --- |
| 1 | First Light | Land and hold the first hex against a drone pack | Build Hydroponics, a Reactor and Quarters aboard; found the Landfall Base | The vault, the hex map |
| 2 | Eyes Out | Scout the canyon and rescue an escape pod | Fill every room; work three hexes | Missions, Sgt. Kestrel Hale |
| 3 | Scrap and Steel | Raid a wrecked lander under Aegis guard | Build a Salvage Bay and a Lab; build the first Mine | Research, the officers' briefings |
| 4 | The Canyon Mouth | Push to the Sentinel line | Story wake of 50: the ones you need or the volunteers | Walls, Turret Nests |

Act finale: **Hold the Landfall**, then **Kel-Vas**.

**Act II: The Quiet Frontier (Silverrun Basin, the Glass Flats)**

| # | Chapter | Story mission | Ship or settlement goal | Unlocks |
| --- | --- | --- | --- | --- |
| 5 | Across the River | Capture the basin's sensor-dampener node | Found a second settlement and link it by road | Settlers, Dampener Pylons |
| 6 | The Wreck | Reach the ancient Pale probe before an Aegis Skiff does | Strip it or bury it | Precursor Vault and Pale salvage, if stripped |
| 7 | Cinderfall | Capture a Vigil's Uplink, then make the first orbital drop behind Aegis lines | Build a Drop Bay | Cinders, Vigil encounters |
| 8 | Glass and Ash | Escort Takeda's survey team into the Glass Flats | Restore an ash hex to life | Ash restoration, the first Archive fragment |

Act finale: **The Long Convoy**, then **the Plough**.

**Act III: The Long Dark (Thornwood, Shardspine Mountains)**

| # | Chapter | Story mission | Ship or settlement goal | Unlocks |
| --- | --- | --- | --- | --- |
| 9 | Contact Above | Intercept the first whisper probe before it jumps | Build a Dampener Core; run dark for 12 hours | Probe interception, running dark |
| 10 | The Listening Post | Take a precursor listening station in Thornwood | Turn it into a dampener, or strip it for Data | Archive fragments |
| 11 | Fever | Cross Stalker-held forest to reach a cure plant | Power to the Medbay or the Spark Forge | Sparks |
| 12 | Questions | Recover a lost OAST team in the Shardspine | Keep morale above 50 while dark | Officer trust events |

Act finale: **Silent Running**, then **the Triad**.

**Act IV: Last Vigil (the Drowned Coast, the Spire)**

| # | Chapter | Story mission | Ship or settlement goal | Unlocks |
| --- | --- | --- | --- | --- |
| 13 | The Truth | Recover the last Archive from a drowned relay | Tell the crew the truth, half of it, or a lie | Morale and officer trust shift |
| 14 | The Spire | Break the Aegis siege lines around the Spire | Found a forward settlement on the coast | The Vault map |
| 15 | Lampreys | Hold the coast while Pale lampreys board the *Ember* | Repair and upgrade the ship | Boarding actions, the Ironclad tank |
| 16 | Three Keys | Three squads take three Vault keys at the same time | Run three missions in parallel | The Vault |

Act finale: **The Vault Assault**, then **the High Vigil**.

**Act V: Silent Harvest (all regions)**

| # | Chapter | Story mission | Ship or settlement goal | Unlocks |
| --- | --- | --- | --- | --- |
| 17 | Ashfall | The first Pale extraction engines land; the ground turns grey | Build Dampener Pylons around the settlements and evacuate the farms | Pale enemies |
| 18 | The Aegis Turns | The Aegis fights beside you, against you, or not at all | Depends on the Act IV choice | Aegis allies, if you took the Aegis |
| 19 | Everything Burns | Evacuate settlements under Pale attack | Choose which settlements and people to save | Final loadout |
| 20 | Silent Harvest | The final battle across orbit, settlements and Vault | Survive the harvest fleet's countdown | The ending |

Final boss: **the Ashen Herald**, a Pale harvest engine.

**Hero arcs.** Five characters each have a three-mission personal story that unlocks a unique ability or Relic:

- **Kestrel Hale:** find out what happened to her lost OAST squad.
- **Dax Moreau:** a heist inside an Aegis Foundry, to learn how the network thinks.
- **Dr. Imani Takeda:** keep the first child born on Eden alive through a counterattack.
- **Commander Okafor-Reyes:** the last transmission from home, and whether she obeys it.
- **Wren:** piece together the Archive and learn how the Precursors chose to die.

**After the campaign**

- **Endless Frontier:** keep the colony after the ending. Every two weeks a new Aegis or Pale offensive arrives with its own modifiers.
- **The Pale Reach:** ten optional challenge hexes with unique gear.
- **New Game+:** start again with Legacy-marked heroes, unlocked commanders, and a new seed for Eden's map.

## Engagement systems

These are layered on top of the core loop to give players reasons to come back, without gating the story behind payment.

| Hook | How it works | Why it pulls |
| --- | --- | --- |
| Daily Dispatch | One short event with a choice, refreshed daily | Habit in under a minute |
| Squad bonds | Colonists who survive together unlock paired abilities | Attachment to specific people |
| Hero cards | Named veterans with personal missions and rival bonds | Stories you build yourself |
| Weekly Operation | A themed multi-part hex push with a ranked score against ghost data | A goal beyond the campaign |
| Memorial Wall | Fallen soldiers leave buffs and grudges | Loss matters |
| Surprise events | Supply drops, distress signals, defectors | Variable reward on every visit |
| Challenge hexes | Hard optional battles with unique gear | Skill ceiling for tactical players |
| Codex and logs | Unlock Archive fragments, Aegis files and Wren's logs by scouting | Mystery and collection |

**F2P rules.** Premium Cryo-stock buys more colonists faster, and ads can grant bonus Cryo-stock or speed up a timer. To keep the game fair, the story, all acts and all endings stay reachable without paying, and ads are always opt-in. Never sell ground-war power directly.

## Progression, research and endings

**Research** has four trees, one per department of the *Ember*. Each officer argues for their own tree in briefings, and each tree has an exclusive choice that locks out its alternative.

- **Doctrine (Tactical, Okafor-Reyes):** weapons, armor, tactics, squad size, the Cinders.
- **Life Sciences (Takeda):** food, medicine, housing, morale, settlements, ash restoration.
- **Precursor Engineering (Moreau):** reverse-engineered Aegis tech: shield-breakers, drones, grav tools, node hacking, the Sparks.
- **Signals and Starcraft (Wren):** dampening, stealth, sensors, ship systems, fuel.

Research costs Data and time. Precursor nodes need salvage from missions, and each one is a **breakthrough**: a Signature spike that the Pale might hear. That tension is the central trade-off of the mid-game.

**Officer trust.** Each officer has a trust meter (0 to 100) that moves with the commander's choices and with how often their tree and advice are followed. High trust gives a bonus: Okafor-Reyes gives +5 aim to squads, Takeda heals faster, Moreau crafts cheaper, Wren intercepts better. Low trust brings refusals and story consequences, and at the worst an officer leaves their post, or takes a shuttle down to Eden and does not come back.

**Meta progression.** Veterans can be *Legacy-marked* so that a fallen hero's trait carries to a descendant or trainee. Between campaigns, the player unlocks new commanders, each with a starting doctrine. Examples: *Engineer-Commander* (stronger builds, weaker squads) and *Ghost Commander* (−20% Signature, slower growth).

**Failure is soft.** Losing a hex or a settlement does not end the run. Losing the *Ember* does. This gives the player room to take risks on Eden while the ship stays the real stakes.

**Endings**

| Ending | How it is earned | Outcome |
| --- | --- | --- |
| Foothold | Seal the Vault or take the Aegis, survive the harvest, keep the *Ember*, and have at least a quarter of the sleepers living on Eden | Humanity has a living second world, at war but alive |
| Ashes of Eden | Take the Pyre and fire it in Act V | The harvest fleet burns, and so does Eden. Humanity survives aboard the *Ember*, carrying the weapon home over a world of ash |
| Beyond the Pale | Abandon Eden and run the *Ember* deeper into harvested space | The sleepers survive, the settlements do not; the last fire goes looking for another dark |
| Last Ember | Sacrifice the *Ember* to draw the fleet away | The colony lives on Eden without a ship, a way home or a sky they can trust |
| Eden Endures (hidden) | Take the Aegis in Act IV, keep Takeda's trust high and Detection under 50 through Act V | The harvest fleet passes Harrow and never finds Eden. Humanity and the Aegis keep the world quiet together |

## Research tree

The four trees hold 48 nodes, counting both sides of each exclusive choice. Each tree has one exclusive choice at tier 2: picking one side locks out the other for that campaign.

**Costs.** Tier 1: 50 Data and 30 minutes. Tier 2: 200 Data and 3 hours. Tier 3: 600 Data, 100 Precursor salvage and 10 hours. There is one research queue; a tier 3 Lab adds a second. Every Precursor Engineering node is a breakthrough: it adds 2 Detection at once.

**Doctrine (Tactical)**

| Node | Tier | Effect |
| --- | --- | --- |
| Fireteam Doctrine | 1 | Squad size 4 to 5 |
| Ballistics I | 1 | Mk II weapons |
| Body Armor I | 1 | Mk II armor |
| Combat Medicine | 1 | Revived soldiers return at half health; medkits heal +2 |
| Ballistics II | 2 | Mk III weapons |
| Body Armor II | 2 | Mk III armor |
| Officer School | 2 | Command abilities usable twice; Captains can command a settlement's garrison |
| OAST Program | 2 | Cinders, drop armor and the Drop Bay (after chapter 7) |
| Shock Doctrine or Attrition Doctrine | 2, exclusive | Shock: +1 AP on every battle's first turn. Attrition: +2 armor in full cover |
| Combined Arms | 3 | Vehicles add 10% squad power; second gadget slot |
| Powered Armor | 3 | Powered armor for Sparks |
| Hot Drop | 3 | Cinders can drop into a hex under attack within 5 minutes, and two teams per drop |

**Life Sciences**

| Node | Tier | Effect |
| --- | --- | --- |
| Hydroponics II | 1 | Rations +10% aboard and on Eden |
| Field Hospital | 1 | Healing 25% faster |
| Deck Restoration | 1 | Decks 4 to 6 can be restored |
| Morale Programs | 1 | Mess Hall and Rec Deck effects +50% |
| Settler Charter | 2 | Settlements house 18 before Habitats; settler teams need 6 colonists |
| Family Units | 2 | +1 colonist per day while morale is 70 or more |
| Fortress Settlements or Open Frontier | 2, exclusive | Fortress: walls and turrets +50% garrison. Frontier: improvements build 50% faster and borders grow sooner |
| Ash Restoration | 2 | Ash hexes can be restored to grassland (300 A, 24 hours) |
| Eden Biome Study | 3 | Every worked grassland, river or forest hex yields +10 Rations |
| Gene Bank | 3 | Pick one trait for every cryo wake |
| Mass Landing | 3 | Shuttle runs carry colonists down 4 times faster; required for the Foothold ending |

**Precursor Engineering**

| Node | Tier | Effect |
| --- | --- | --- |
| Shield Theory | 1 | EMP grenades |
| Arc Caster | 1 | Arc Caster weapon |
| Pulse Sensors | 1 | Pulse sensor gadget; Stalkers appear on scans |
| Node Hacking | 1 | Engineers capture Aegis nodes in 1 turn instead of 2; power relays link 1 hex farther |
| Precursor Alloys | 2 | All armor +1 |
| Beam Lance | 2 | Beam Lance weapon |
| Grav Tools | 2 | Grapple line and Repulsor; Engineers can move cover |
| Drone Hijack or Drone Purge | 2, exclusive | Hijack: Engineers take control of Motes. Purge: any EMP destroys Motes, and drones stop raiding your borders |
| Uplink Override | 2 | A captured Uplink turns its Vigil to your side instead of silencing it |
| Shield Harness | 3 | A personal 3-point shield for every soldier |
| Spark Program | 3 | Sparks and the Spark Forge (after chapter 11) |
| Precursor Studies | 3 | Reveals the Vault; required for Act IV |

**Signals and Starcraft**

| Node | Tier | Effect |
| --- | --- | --- |
| Emission Discipline | 1 | Dampener Core tier 2; the ship's base Signature halved |
| Hull Plating I | 1 | Hull levels 2 and 3 |
| Shield Capacitors I | 1 | Shield levels 2 and 3 |
| Sensor Suite | 1 | Sensor levels 2 to 5; probes show their jump timer |
| Stealth Plating | 1 | Stealth levels 2 to 5 |
| Hull Plating II | 2 | Hull levels 4 and 5 |
| Rail Capacitors | 2 | Rail cannon levels 2 to 5 |
| Strike Doctrine | 2 | Precision, line and carpet strikes; +1 Charge |
| Gunship Refit or Ghost Refit | 2, exclusive | Gunship: volley damage +50% and weapons charge 25% faster. Ghost: running dark keeps 60% of production and the noise floor rises by 2 |
| Dampener Pylons II | 2 | Dampener Pylons cover 2 rings of hexes |
| Fuel Refinery | 3 | Fuel Refinery improvement on Eden |
| Reactor Overhaul | 3 | Orbital encounters start with 8 power bars (10 with the Reactor at tier 3) |

Research only unlocks a ship level; each level is then bought with Alloys on the ship screen.

## Economy and balance

These are first-pass numbers for playtesting. The aim is a campaign of 6 to 8 weeks at three short sessions a day, with Act I done in the first week.

**Starting state after the prologue.**
- **Aboard the *Ember*:** 20 colonists awake, 500 Alloys, 300 Rations, 100 Data, 0 Precursor salvage, 25 Cryo-stock, 3 Charge and 6 fuel.
- **Meters:** 0 Detection, a noise floor of 8 and a Footprint of 0.
- **Rooms:** the Bridge, Quarters, a Reactor and Hydroponics, minus whichever module the prologue cost, plus the fixed Cryo Bay and Shuttle Bay.
- **Eden:** nothing yet. The Landfall Base is founded in chapter 1.

**Resources**

| Resource | Main source | Typical Act I income | Main sinks | Base cap |
| --- | --- | --- | --- | --- |
| Rations | Hydroponics aboard; farms on Eden | 120 per hour | 1 per colonist per hour | 1,000 |
| Power | Reactors aboard; power relay nodes | 100 per hour | 3 per room cell per hour | None; must balance |
| Alloys | The Salvage Bay aboard; mines on Eden | 80 per hour | Rooms, improvements, gear | 1,000 |
| Data | Labs, scouting, dig sites | 40 per hour | Research | 1,000 |
| Precursor salvage | Captured nodes, Aegis wrecks, missions | 15–60 per mission | Precursor research, Sparks, tier 3 rooms | 300 |
| Cryo-stock | 5 free per day, Rescue missions, store, ads | About 5 per day | 25 per standard wake of 5; speed-ups | 500 |
| Charge | The Weapons Deck, 1 per 6 hours | 4 per day | Orbital strikes | 3 to 5 |
| Fuel | Fuel Refinery, 1 per day | 0 in Act I | Burns and hiding | 10 |

Surface resources gather in each settlement's stockpile (cap 500 each) and reach the ship's stores on the next shuttle run.

**Population.** The *Ember*'s vault holds up to 200 colonists awake. Each settlement holds 12 to 30. By the end of the campaign a well-run game has about 400 awake, with 40,000 still in cryo; the Mass Landing research and the endings count how many could be moved down.

**XP and ranks**

| Rank | Total XP | Missions to reach |
| --- | --- | --- |
| Recruit | 0 | Start |
| Private | 100 | 2–3 |
| Corporal | 300 | 6–8 |
| Sergeant | 700 | 12–15 |
| Lieutenant | 1,500 | About 25 |
| Captain | 3,000 | About 45 |
| Major | Story or Legacy only | None |

Mission XP: Scout 20, Gather 25, Rescue 40, Defense 50, Capture 60, Sabotage 60, Assault 100, plus 10 per kill. Manual battles give 1.25 times XP and auto battles 0.8 times.

**Signature (per hour, recomputed on every change)**

| Source | Signature |
| --- | --- |
| The *Ember* in orbit | +3, less its Stealth plating; 0 while dark |
| Reactor cell aboard | +1 |
| Comms Array | +2, or 0 on tight-beam |
| Shuttle run | +1 for the hour of each run |
| Settlement | +2, plus +1 per 10 colonists living there |
| Mine | +2 |
| Habitat, Landing Pad, Turret Nest, Sensor Mast | +1 each |
| Power relay node | +1 |
| Fabrication vault node | +3 |
| Dampener Core aboard | −3 / −6 / −10 by tier, when staffed by Engineers |
| Dampener Pylon | −2 in its hex and the 6 around it |
| Sensor-dampener node | −4 in its hex and the 6 around it |

**Detection.** Every hour Detection rises by 0.1 for each point of Signature above the noise floor, and falls by 0.25 while Signature is at or below it (twice as fast while dark). A colony at 12 against a floor of 8 gains about 10 Detection a day; a quiet colony loses about 6 a day.

**Spikes (added to Detection at once)**

| Action | Detection |
| --- | --- |
| Assault mission | +3 |
| Capture or Sabotage mission | +2 |
| Gather mission | +1 |
| Scout, Rescue or any Silent mission | 0 |
| Overwhelming force | 3 times the mission's spike |
| Orbital strike | +4 |
| Cinder drop | +3 |
| Fabrication drop | +1 |
| Precursor Engineering breakthrough | +2 |
| Founding a settlement | +3 |
| A whisper probe escapes with its comms intact | +15 and a system lock |
| A probe destroyed or silenced | 0 |

**Footprint (recomputed on every change)**

| Source | Footprint |
| --- | --- |
| Held hex | +2 |
| Settlement | +6 |
| Captured Aegis node | +3 to +5 (see Eden: the hex frontier) |
| Soldiers on the roster | +1 per 2 |
| Spark | +3 |
| Vehicle | +1 |
| Destroyed Foundry | +4 (the Aegis remembers) |

A typical Act I colony (the Landfall Base, 6 hexes, 8 soldiers) sits at about 22, so it is Watchful by the end of the act. A wide Act III colony with four settlements, 30 hexes, five nodes and 20 soldiers is near 120, close to Purge.

**Timers.** Missions take 5 minutes to 6 hours, builds 5 minutes to 8 hours, research 30 minutes to 10 hours, healing 30 minutes to 24 hours, and the shuttle runs every 3 hours.

**Free-to-play economy**

- Cryo-stock is the only premium currency. It buys colonists and speed-ups; prices are set during soft launch.
- Rewarded ads: up to 5 a day, each giving 5 Cryo-stock or cutting one timer by 30 minutes (never more than half of it).
- Options to test: a one-time starter pack and a monthly supply pass that gives Cryo-stock daily.
- No paid weapons, soldiers or stats. The whole campaign can be finished without paying.

## Web and mobile design notes, MVP scope

**Platform.** A single responsive web app (HTML5 canvas or WebGL for the colony cutaway; DOM for menus), touch-first with mouse and keyboard parity. Save state to the cloud, with a server-side clock for offline progress so timers cannot be cheated by changing the device time.

**UI rules**

- Every core action reachable in two taps from the vault or the hex map.
- Portrait layout on phones, wide layout on desktop; the same screens, rearranged.
- Tactical battles use large tap targets and a confirm step, never drag-only.
- Notifications for mission returns, counterattacks, probe arrivals and Detection thresholds, opt-in only.

**Art and audio direction.** Human military sci-fi at the look and quality bar of XCOM 2 and Halo: Reach / Infinite, on an XCOM-style tactical board (detailed in Art direction, audio and accessibility), with a cold blue palette for the ship and rust orange for the planet. Precursor structures and Aegis constructs glow teal; the the Pale bring a cold sodium-amber. Sparse, low synth score with long silences; a distinct sting for Aegis presence and a lower, colder one for the the Pale.

**MVP (first playable, milestone M3)**

1. The *Ember*'s vault: the M2 colony redrawn as the ship's decks, with 8 room types, 5 resources and deck restoring.
2. 20 colonists with traits, jobs and morale, and the shuttle between ship and surface.
3. Eden's hex map: about 40 hexes of Ashfall Canyon with terrain yields, the Landfall Base, borders, worked hexes, five improvements and Aegis nodes.
4. Scouting, gathering, capture and auto-resolved assaults; squads of 4 to 5 from the roster; the M1 battles for hand-played Eliminate and Capture.
5. Footprint and the Aegis Alert (tiers 1 and 2) with counterattacks on thin hexes; Signature and Detection with the Dampener Core and Pylons.
6. Act I story: 12 events, Sgt. Hale, the Kel-Vas boss and an ending screen.

**Next after MVP:** orbital encounters, Cinders, research trees and officer trust, more settlements and regions, then Acts II to V.

**Open questions for you**

- [ ] Free-to-play with timers, or a premium one-time purchase with no monetization pressure? Free to play. Players can purchase more cryo stock or watch ads to gain more.
- [ ] Persistent single-player only, or a shared planet with other players' colonies? Persistent single player only
- [ ] Is the Halo and XCOM influence a tone reference only, or should unit and enemy design stay clearly original? (This draft keeps everything original.) Unit and enemy design as well as campaign story are based on those games
- [ ] Preferred art style: pixel, low-poly isometric or painterly 2D? Which fits Halo and Xcom styles best? Pixel/low poly isometric? Sci fi theme

## Art direction, audio and accessibility

*Ashes of Eden* aims for the look and quality bar of **XCOM 2** (the tactical board, chunky readable units, saturated-but-grounded colour, strong sun and shadow) and **Halo: Reach / Infinite** (heavy layered armour, reflective visors, elegant glowing alien technology, cinematic dusk key art). The squad is human and military: plated body armour over fatigues, helmets and headsets, pouches and straps, rifles and machine guns with real-world silhouettes. The colony is built from familiar objects: prefab buildings, trucks, fences, crates, barriers and street lamps. The Aegis's constructs are smooth, pearlescent, digitigrade shells with teal emissive seams and hexagonal energy shields. The the Pale are their opposite: cold, industrial and functional. It must never look generic, procedural or "AI-made": every shape and colour has a design reason. Unit and enemy design is openly inspired by Halo, XCOM and Fallout Shelter, but every character, emblem and screen layout is our own: no exact copies of other games' named characters, armour sets, species, insignia, logos or fonts.

**Rendering approach**

- Cover, props, rooms and maps are detailed 3D models built in code (or later glTF), with physically based materials. They are made from designed 2D profiles that are extruded with multi-segment bevels, high-segment lathes and vertex deformation, and given procedural albedo, roughness and normal maps (panel lines, edge wear, fabric weave). Human gear is matte and worn; energy effects have sheen. (Units are 2D figures: see the next point.)
- **Characters are 2D; the world is 3D.** The character style is an original fusion of Fallout Shelter's cartoon people and Halo's armoured soldiers: inspired by both, a copy of neither.
  - Colonists, soldiers and Aegis constructs are 2D cartoon figures drawn in code (src/game/art2d/chibi), in Fallout Shelter proportions: a big oval head about three eighths of the height, a real torso with a waist, long legs and slim arms (the next point has the detail). Clean dark outlines and a soft toon shading ramp, lit from the upper left like the world.
  - **Faces look at the camera.** Bodies turn to walk, work and aim, but the head stays turned at most a quarter towards the side, so both eyes, the brows and the mouth are always visible (the Fallout Shelter convention). Pure side-profile heads are never used.
  - Faces are simple and expressive: black dot eyes, short bold brows, a rounded nose and a wide mouth that changes with mood. Ears and hair frame the face. Soldiers show no face at all: a helmet and a glowing visor (or goggle lenses) in its place.
  - They are built from layered parts (head, face, hair or helmet, torso, arms, legs, outfit layers, gear), so every colonist and soldier is a combination and nothing is hand-drawn per character.
  - Rooms, maps, cover and props stay 3D-baked. The 2D figures sit in them with a soft contact shadow, and their outlines and saturated accents keep them popping off the restrained world.
  - Original means: our own outfits, colours, emblems and helmet shapes. No exact copies of a named character, a numbered vault suit, a mascot face, or a specific armour set or logo from either game.
- **Drawn anatomy, never balloons.** Bodies follow Fallout Shelter's proportions and finish, not a toy's: the head is about three eighths of the height, then a real torso with a waist, long legs, and long slim arms whose small hands (fingers together, thumb apart) hang at the top of the thigh; limbs swell and taper (shoulder, narrow elbow, forearm, wrist; full trousers falling straight to a hem) and small boots with a sole. Shading is a soft toon ramp (the shade builds up towards the lower right edge of each form, a lighter highlight upper left) under a dark outline, with thin lines for seams, folds and strands. Hard edges are kept for the things that are hard: boots' soles, belts, buckles, collars, hard hats and the soldiers' armour. Faces stay simple but finished, on a broad head (wide through the cheeks and jaw, on a short neck shadowed by the jaw) with prominent ears: black dot eyes, brows, a rounded nose with a shadow under it, a wide grin showing the upper teeth (a closed smile under a moustache or beard), dimpled corners, smile creases and a lower-lip line, a warm flush on the cheeks (fainter on darker skin). Hair has glossy streaks of light beside its strand lines; clothes crease at the elbows and knees; at rest the arms hang a little away from the body with soft elbows. Soft, inflated, toy-like forms belong to the Vael alone.
- **Colonists (base):** cartoon civilians in the Fallout Shelter spirit (a big tall oval head about three eighths of the height, a torso with a waist, long legs, slim arms with small hands, small boots; hair sculpted as volume with its own silhouette, never a coat of paint on the skull: the front mass rises well above the crown and overhangs the forehead, the temples puff out wider than the head, bobs flare out at the ends into a bell; pompadours and swept tops rolling up over the forehead, sideburns, swept fringes, fuller at the back, with a few strand lines showing which way it is combed, ending in soft points: a pointed nape, fringe locks, curls and a ponytail that tapers to a tip; hats are the exception, not the rule (hard hats for the engineers and miners, wide brims and tall domes); a simple face that always turns out towards the camera: black dot eyes, short brows, a rounded nose and a grin, as set out above): outfits are built from distinct, layered garments with clear construction, as in Fallout Shelter: collared shirts with rolled sleeves, tees, denim overalls with straps and brass buttons, knitted sweater vests, aprons tied at the back, lab coats with lapels and pockets, open jackets with buttons, bomber jackets with ribbed hems, belts with buckles and turned-up trouser hems. The colony's utility jumpsuit (slate blue-grey with a rust-orange collar, cuffs and belt, and the colony's own *Ember* chevron patch, never a number) is the work wear of the engineers, miners and technicians; the other roles wear their own clothes. Varied skin tones, hair and builds. They idle, walk, work at stations and ride the lift; tired, happy and striking poses show morale at a glance.
- **Soldiers (missions):** a taller, heavier-set body than the colonists (a longer torso and sturdier limbs under the plates, the same family) in powered combat armour inspired by Halo's ODSTs and Spartans and Fallout's desert rangers, our own designs, rugged and battle-worn, never cute. The shared kit: a compact, faceted helmet (flat faces and hard edges, never a ball or an egg; small against the armoured body, so the soldier reads as a heavy trooper, not a big head) with a visor glowing in the class accent and no face (a soldier reads as a threat, not a person), audio modules and a flared neck guard, so the helmet breaks the head's outline; a raised gorget; a broad chest plate over segmented ab plates; big faceted pauldrons with an accent rim, a stencilled squad number on one and the CDC patch (a setting sun over the horizon on a navy shield) on the other; hexagonal elbow cops, armoured forearms, thick thigh plates, knee pads, shin guards and heavy boots over a dark under-suit; coyote-tan webbing, belt pouches and packs; worn paint with chips and scratches; a class weapon (bullpup rifle, scoped long rifle, belt-fed heavy gun, compact SMG, pump shotgun, carbine). Colour comes from the class palette and from secondary details: accent stripes along the helmet sides and glowing status lights on the upper chest. Soldiers are painted under a coloured battlefield light (`SOLDIER_LIGHT`: shadows lean to a cool dusk blue, highlights to a warm low sun, and a teal sky rim catches the shadow-side edge of the big plates, never the small parts). Every class has its own plate colour, helmet, visor and chest layout, so a silhouette or a helmet alone tells them apart:
  - **Rifleman** (power-armour green, gold): the standard faceted helmet with a scowling brow ridge over a wide wrap-around visor, a vented breather and a low strip along the crown; a V-hem chest plate with a centre ridge, pectoral seams and accent stripes.
  - **Scout** (drop-trooper charcoal, the Rifleman's gold): the smallest helmet, tall and narrow, with an angular chevron blade visor; a slim plate carrier with a row of magazine pouches.
  - **Heavy** (gunmetal olive, red): a broad boxy bucket helmet with a T-slit visor; a flat slab chest plate with horizontal armour bands; huge pauldrons and chest; the big machine gun and an ammo pack.
  - **Marksman** (dark plates, ranger brown, cyan): a round combat helmet with a brim, twin goggle lenses and a respirator with a filter canister; a leather bandolier with brass rounds; a long duster that hangs open past the knees with a back vent and half belt; the long rifle.
  - **Medic** (field white, green): a smooth dome with a big rounded faceplate in a raised rim and no scowl; a green cross on the shoulder and helmet and a medical pack (never a red cross).
  - **Engineer** (khaki, orange): a utility helmet with a narrow band visor, a mono lens and a headlamp; load-bearing suspenders with buckles; a tool rig and backpack.
  Accents come from `classAccent` in src/game/ui/theme.ts. Battle sheets have 8 facings with idle and aim poses, plus downed.
- **Aegis constructs (enemies, internal id `vael`):** the same cartoon clarity, but always alien and elegant machines built by the Precursors: smooth pearl and violet shells with no hard edges, teal glowing seams and eyes, and a hexagonal energy shield that shows when it is up. Sentinel (tall, a shield gauntlet and a long head crest), Mote (a floating drone, a single eye in a ring), Picket (low, six legs, a tail spine).
- **Gritty, not shiny.** Nothing human looks new or clean. The *Ember* and its settlements are the last of humanity, fighting with what they brought and what they salvage.
- Each map has one strong key light (an XCOM-style sun, a sodium floodlight or a burning wreck), a cool fill and a rim light, with soft shadows, ambient occlusion and a shared colour grade so that units and ground sit in one world. The title screen uses cinematic dusk key art.
- Models are pre-rendered to sprite sheets at the four camera angles (see Technical architecture). Small post effects are baked into the sprites or done cheaply: bloom on emissives, light atmospheric haze, film grain.
- Pixel art is no longer the fallback; the low-res fallback is the same renders at a lower resolution.

**Colour hierarchy (map recedes, actors and UI pop)**

- **Map and buildings use a restrained palette.** They stick to three hue families: concrete and asphalt greys, weathered rust and earth browns, and a muted olive or sage for vegetation and painted metal. There is at most one muted accent (for example faded hazard ochre) used sparingly, at low saturation and mid values. There are no bright reds, teals, blues or greens on terrain, buildings, props or decals. Variety comes from value, material and shape, not hue.
- **Actors stand out.** Squad units, enemies and ships carry the saturated colour and the strongest value contrast on screen. That means squad class accents and lenses, Aegis teal emissives and violet shells, the Pale's cold white against their grey, and ship running lights. Units get a subtle rim or outline so their silhouettes separate from the ground at every zoom level.
- **UI stands out.** Health strips, selection rings, movement and target overlays and HUD panels use clean, high-contrast colours that are not found on the map. They stay within the game's theme: muted dark slate panels, amber for primary actions, and blue and red for the two sides.
- **Unit separation is baked in.** Every unit frame gets a soft dark outline plus a faint blue (squad) or red (enemy) halo and a small saturation and shadow lift (src/game/art3d/outline.ts); ground and cover bakes never get them. Energy shields stay translucent so the unit shows through.
- **Nothing clashes.** Accent colours come from one shared palette (src/game/ui/theme.ts) that both art and UI use, and the map's muted tones are chosen to sit under those accents.

**Battlefield presentation (XCOM-style, kept simple)**

The battle board borrows the genre's readability tools, at the low detail level of our toy-block kit. It never tries to match XCOM's realism.

- **Walk-in buildings.** Some buildings have interiors the squad and the Aegis can fight through. Exterior walls are full-cover tiles. Doorways are open tiles. Windows are half-cover tiles that a unit can shoot through. Interiors are bare: a floor, a few crates or tables as cover, and nothing finer.
- **Roof cutaway.** A walk-in building's roof is drawn on its own layer. It fades to a faint outline when a squad unit is inside or the cursor or selected tile is inside, so the player can always see in. Walls stay up, but their tops are cut low so units behind them remain visible. Solid buildings without interiors keep their roofs.
- **Cover shields.** Hovering or previewing a tile shows a shield icon on each tile edge that gives cover: a solid shield for full cover and a half-filled one for half cover. The icons are large enough to read on a phone.
- **Lighting moods.** Each mission has a lighting mood: day (overcast), dusk or night. Night darkens the board and sky and keeps the restrained map palette, while unit lenses, Aegis emissives, fire and the UI keep their brightness, so actors stand out even more. Moods are baked with the rest of the board; there are no real-time shadows.
- **World scale.** One tile is about 2 m. A soldier stands about one tile tall (roughly 0.95 tile), Aegis Sentinels about 1.2 tiles, Motes and Pickets under one tile. One building storey is about 1.6 tiles high. Walk-in buildings are at least 8 by 8 tiles, usually 10 by 12 to 16 by 20 (shops, warehouses, a clinic, a depot) with three to six rooms, corridors, inner walls and several doorways. Streets are 3 to 5 tiles wide with sidewalks, there are plazas, car parks and yards, and open ground between building blocks gives 8 to 16 tiles of firing lanes, so medium and long weapons have room to matter.
- **Not included yet.** Destructible buildings and action cameras are later work. Destructible cover already follows the tactical battle rules.

**Reference pillars**

| Pillar | Taken from the tradition of | What it means on screen |
| --- | --- | --- |
| Battle-worn troopers, not shiny super-soldiers | Halo's ODSTs and Spartans, Fallout's desert rangers, XCOM 2 soldiers | Cartoon-proportioned troopers in heavy plate over a dark under-suit, with fabric and scavenged pieces on top (a duster, webbing, pouches, packs, a bandolier); helmets with visors, goggles and respirators; chipped, scratched paint; a soldier looks capable and dangerous, never cute |
| A world already lost | XCOM 2, Star Wars | Natural overcast or low-sun skies (no neon or synthwave gradients), smoke columns, rust and ash; colour mostly desaturated earth tones, with saturated light reserved for fire, warning lights and alien tech |
| Elegant, hostile machines | The alien contrast in XCOM and classic sci-fi | The Aegis's constructs are smooth, curved and beautiful, with glowing seams and energy shields that flare and shimmer when hit; always alien machines, never armored humans |
| Tactical clarity | XCOM, XCOM 2 | Blue move range and yellow dash range, cover shields on tile edges, big hit-percentage readouts, red target outlines, cinematic action cameras that cut back to the board |
| Practical command UI | XCOM, XCOM 2, Star Wars cockpit and briefing displays | Clean, flat, dark panels with crisp edges; a plain condensed sans-serif and a simple monospace for data; a little cyan for selection and amber for warnings; no glows, scanlines or neon outlines |

**Visual language**

| Element | Look |
| --- | --- |
| Colonial Defense Corps | Powered plate in solid class colours (green, charcoal, gunmetal, khaki, field white, dark plates under a ranger brown duster) rather than noisy camo; coyote-tan webbing, plate carriers with magazine pouches, field radios with whip antennas; rifles with real-world silhouettes; white stencilled squad numbers and the CDC's setting-sun patch; class-accent visors, helmet stripes and status lights; wear at knees, elbows, boots and edges; matte plates, gloss only on the glass |
| The *Ember* | A long, brutalist UTSC carrier hull, battle-scarred; cold blue interiors with warm sodium-lit habitat decks; warning-orange accents and stencilled UTSC markings; the vault cutaway follows The *Ember*'s look and feel |
| Eden | Living land: olive and sage plains, rivers, alien forests, mountains; scarred by grey ash canyons and black fused glass. Human settlements are built from familiar things: prefab huts, tents, shipping containers, utility poles and cables, fuel drums, generators, flatbed trucks and jeeps, concrete barriers, chain-link fences, sandbag emplacements, crates and pallets |
| The Aegis | Smooth pearlescent purple and silver shells with teal light seams; no hard edges; energy shields that ripple hexagonally and flash when broken |
| The Pale | Bone-white and ash-grey, matte and colourless, long thin limbs with hooks, drills and siphons, a faint cold white glow and a trail of dust; no faces, no lights that blink, no sound. Their opposite is the Aegis's warm teal elegance. New art, drawn with the same kit when Act V is built |
| Ash | Where the Pale have fed (the Ashfall, and the ash that spreads in Act V): grey, cracked, colourless ground that the restrained map palette pushes further towards grey |
| Interface | Flat, practical tactical HUD in the XCOM tradition; condensed sans-serif headings, monospace data, amber alerts |

**Silhouettes.** Each class reads at a glance: the Heavy is wide with a bucket helmet and a large weapon, the Marksman has a brimmed helmet, goggles, a long rifle and a duster coat, the Scout is a small charcoal drop trooper with a chevron visor, the Engineer wears a headlamp and a tool rig, and the Medic is white with a domed faceplate, a green-banded shoulder and a medic pack. (A red cross emblem is avoided, as its use is legally restricted.)

**Portraits and animation.** Soldier sheets and dialogue use painted 2D bust portraits built from each soldier's customization parts. Animation favors strong poses and snappy movement, with a short slow-motion camera on kill shots that can be turned off.

**Audio**

- **Music:** adaptive. A calm ambient score aboard the *Ember*, a wider, hopeful theme over Eden, percussion layers when a counterattack starts, full battle stems in tactical play, and a solemn original choral theme for the *Ember* and story moments.
- **Voice:** soldiers speak over the radio in personality voice packs (calm, cocky, rattled, veteran). Wren is fully voiced in story scenes.
- **Sound cues:** every key event has its own sound (counterattack siren, mission-return chime, Aegis sting, probe ping, and for the Pale a sudden drop in the soundscape), so players know what happened without looking.

**Accessibility**

- Three colorblind palettes, and no information carried by color alone.
- Text size from 80% to 150%, and a dyslexia-friendly font option.
- Subtitles for all voice with speaker names, and captions for key sounds.
- Options to reduce motion and turn off screen shake and slow-motion.
- One-handed portrait play, with a tap alternative for every drag.
- **Relaxed timers:** mid-mission event windows doubled or switched off.
- **Difficulty:** Recruit, Veteran or Legendary, plus two toggles. **Story mode** turns deaths into injuries and lets boss fights auto-resolve. **Ironman** keeps one autosave with no retries.

## Technical architecture, saves and analytics

One TypeScript codebase runs in any modern browser as an installable web app. A server owns time and the economy, so changing the device clock cannot cheat timers.

**Client**

- **Engine (decided):** Phaser 4 with TypeScript, set up with Vite from Phaser's official project template.
- **Rendering:** WebGL, with Phaser's Canvas fallback for devices without it. Sprites are pre-rendered from the 3D models at four camera angles, with physically based lighting, shadows and bloom baked in; Three.js renders them on the device at first launch and caches them.
- **Screen sizes:** Phaser's Scale Manager, with a portrait layout for phones and a wide layout for desktop.
- **Interface:** menus, sheets and the store as an HTML layer in Svelte or React, both of which have official Phaser templates.
- **Installable web app (PWA)** now; later, Capacitor wraps the same build for the App Store and Google Play. On iPhone, push only works once the player adds the game to the Home Screen, so onboarding should prompt for it.

**Supported browsers and devices**

| Platform | Browsers | Notes |
| --- | --- | --- |
| Windows, macOS, Linux | Chrome, Edge, Firefox, and Safari on Mac | The two latest major versions of each |
| Android phones and tablets | Chrome, Firefox, Edge, Samsung Internet | Target 30 fps on mid-range phones |
| iPhone and iPad | Safari, plus Chrome, Firefox and Edge | Outside the EU, all iPhone browsers run on Safari's engine, so Safari must be tested |

Every milestone build is played on at least one real Android phone, one iPhone, and desktop Chrome, Firefox and Edge before its gate is passed.

**Server**

- **Backend (decided):** Supabase, so a solo developer runs no servers. It provides Postgres for saves, built-in sign-in (guest, email, Google, Apple) and edge functions for timers, offline progress and battle checks.
- Game rules live in shared TypeScript that runs both in the game and in the edge functions.
- **Offline progress:** every timer is stored as a server timestamp. On login the server simulates the time that passed, using rules that always give the same result.
- **Battles** run on the device for speed. The server stores the random seed and checks the battle's action log before granting loot.

**Saves and accounts**

- A guest account is created on first launch. Linking email, Google or Apple keeps progress across phone and desktop.
- The game saves after every action, and tactical battles save at each player turn.
- Three campaign slots per account.

**Payments and ads.** Web payments through a processor such as Stripe. If the game is later wrapped for the App Store or Google Play, purchases must move to their in-app billing. Rewarded video ads come from a web ad network that supports HTML5 games.

**Performance budgets**

| Target | Budget |
| --- | --- |
| Frame rate | 60 fps on desktop, 30 fps on a mid-range phone |
| First load | Under 10 MB and 5 seconds on 4G |
| Later assets | Streamed by region and act |
| Memory | Under 300 MB on phones |

**Analytics.** Log tutorial steps, session length, every mission (type, manual or auto, outcome), soldier deaths and causes, Signature and Detection over time, probes intercepted and escaped, chapter completion times, research and faction choices, store views, purchases, ad views and the screen where each session ends.

**Targets to validate in testing**

| Metric | Target |
| --- | --- |
| Tutorial completion | 80% |
| Day 1 retention | 40% |
| Day 7 retention | 15% |
| Day 30 retention | 6% |
| Story missions played by hand | 30% or more |
| Players who finish Act I | 50% |

**Localization rules.** The game launches in English only, but is built so other languages can be added later and switched reliably.

- Every visible word comes from a string key, including names, abilities and event text in the data files. No text is hard-coded.
- The player can switch language at runtime without reloading.
- Plurals and variables use ICU message format, for example `{count, plural, one {# colonist} other {# colonists}}`.
- Layouts leave about 30% spare room for longer translations, and no text is baked into images.
- Fonts include fallbacks for Cyrillic, Chinese, Japanese and Korean, loaded only when needed.
- Numbers and dates are formatted with the browser's built-in Intl tools.
- Placeholder names (*Ashes of Eden*, the Aegis, the Pale, *Ember in the Dark*, Eden) live in the string table, so renaming any of them is one edit.

## Redesign history

The design changed twice on Dec 14, 2026: first to the *Last Horizon* proposal, then to *Ashes of Eden*, which builds on it with the owner's names and structure. Through both, the art, the battle engine, the map generator and the colony simulation carry over unchanged; the story, the enemies' roles and the strategic layer changed. This table maps the first draft to the current design, and says what it means for the art and code.

| First draft (*Last Light*) | Now (*Ashes of Eden*) | Art and code |
| --- | --- | --- |
| Title *Last Light* | ***Ashes of Eden***; the other candidates name Acts II, IV and V and the Exodus ending | One string (`name.game`) |
| Planet Cinder | **Eden** (Harrow IV); "Cinders" are now the troopers | One string (`name.cinder`) |
| The flagship *Meridian* | **UTSC *Ember in the Dark*** (the *Ember*), of the United Terra Space Corps | One string (`name.meridian`) |
| The Vael, alien wardens with politics | **The Aegis**: the automated defenses of the extinct Precursors | Same art. Internal id stays `vael`; the shown name comes from `name.vael` |
| Warden, Skitter, Sentry, Colossus, Harvester Walker, Hierarch | Sentinel, Picket, Lancer, Bulwark, Breaker, Castellan; factories are Foundries, orbital satellites are Vigils | Strings only; unit ids unchanged |
| The Hollow (Act V) | **The Pale**: silent harvesters of bioavailability who leave ash and dust; probes in orbit, a landing force in Act V | New art when Act V is built |
| Four human factions with loyalty | Removed. The *Ember*'s officers lead departments and research trees, with trust instead of loyalty | Story and research only |
| The Lantern, the Wardens' Pact | Removed. The Archive and the hidden Eden Endures ending | Story only |
| Threat meter | **Signature** and **Detection** (the Pale), and **Footprint** and the **Aegis Alert** (the Aegis), which makes counterattacks more frequent and heavier as the player grows | Not yet in code (M3) |
| Canyon colony cutaway | **The *Ember*'s vault**, Fallout Shelter style; the same rules and rooms, redrawn as ship decks | Reskin in M3a; rules unchanged |
| Sector map with outposts | **Eden's hex map**, Civilization style: terrain yields, settlements, borders, improvements, Aegis nodes and garrisons | Not yet in code (M3) |
| Colonial Defense Corps; squads of 2 to 6 | **UTSC Marines**; 4 to 5 picked from a barracks roster | The battle code already takes any squad size |
| Skyfall Troopers | **Cinders** (Orbital Assault Sabotage Troopers, OAST) | Not yet in code |
| Vanguard Program | **Sparks**, built in the Spark Forge | Not yet in code |
| Turn-based orbital rounds | Real-time-with-pause encounters fought by the vault's own crew stations; whisper probes and Vigils | Not yet in code (M4) |
| Heavy branch Bulwark, Marksman branch Sentinel | Bastion and Warden, because Bulwark and Sentinel are now Aegis units | Not yet in code |

## Production plan

The game is built solo with Claude, so the plan is a ladder of milestones with no dates. Each milestone ends at a gate, and the next one starts only when the gate is passed.

| # | Milestone | Scope | Gate: done when |
| --- | --- | --- | --- |
| M0 | Foundations | Phaser and TypeScript project, Supabase project, string-key setup, first data files (soldiers, weapons, enemies), automatic web deploys | The game boots on phone and desktop in every supported browser, and every word on screen comes from a string key |
| M1 | Battle prototype | XCOM-style turn-based skirmishes on seeded procedural maps (about 56×56) in four biomes (colony outskirts, Ashfall Canyon, Silverrun farmland, precursor site), with two mission types (Eliminate, Hack relay) and five difficulties. Fog of war, line of sight, half and full cover with flanking, high ground, hazards and destructible cover. Hidden dormant, patrolling and guarding pods with the pod reveal. Shot preview with hit, graze and crit chances. Overwatch, hunker, reload, medkit, revive and evac. Rifleman, Marksman, Heavy and Medic against Motes, Pickets and Sentinels, with strip and drop. Walk-in buildings with roof cutaway, cover shields and day, dusk and night moods in the simple 3D-baked art. Saved every player turn | Every listed rule works end to end in the browser and is covered by tests; bots stay in their balance bands; a skirmish is tense and fun in 4 of 5 playtests, played one-handed on a phone |
| M2 | Colony prototype | Cutaway with 8 rooms, 20 colonists, 5 resources, assigning, collecting, server timers, offline progress | Returning after 8 hours shows a correct colony report, and changing the device clock changes nothing |
| M3 | First playable | The MVP list above, in slices: **M3a** the *Ember*'s vault (reskin the colony as ship decks, rename rooms, restore decks; no rule changes); **M3b** Eden's hex map (terrain, fog, the Landfall Base, borders, worked hexes, improvements, the shuttle); **M3c** missions and squads (scout, gather, capture, assault; the roster; auto-resolve; M1 battles for hand play); **M3d** the Aegis answers (Footprint, Alert, counterattacks, Defense, shuttle interception and transport upgrades); **M3e** the Signal (Signature, Detection, dampening, act caps); **M3f** Act I (12 events, Hale, Kel-Vas) | A new player finishes Act I without help and wants to come back the next day |
| M4 | Core complete | All classes and ranks, Cinders and the Drop Bay, the four research trees and officer trust, real-time-with-pause orbital encounters (Vigils, whisper probes, crew stations), more settlements and the Act II regions, store and rewarded ads, accessibility options | Every system in this document works end to end through Acts I and II |
| M5 | Soft launch | Acts III and IV, Sparks and the Spark Forge, running dark, boarding actions, analytics, balance pass, public web release to a small audience | 35% day 1 retention, 12% day 7 retention, stable economy |
| M6 | Launch | Act V, the Pale's ground force and the Ashen Herald, all endings, final names after a trademark check, polish | Over 99.5% of sessions crash-free |
| M7 | Live and app stores | Weekly Operations, Endless Frontier, Capacitor builds for the App Store and Google Play | New content ships without breaking anyone's save |

### M2 plan: colony prototype

M2 was built before the redesign, as a colony dug into Ashfall Canyon. Its rules are kept exactly as written here and become the rules of the *Ember*'s vault in M3a: the Command Bunker becomes the Bridge, the Mine Shaft the Salvage Bay, the Storage Depot the Storage Hold, digging a layer becomes restoring a deck, and the surface row becomes the hull ring.

M2 turns the colony into a playable idle loop: build rooms in the canyon cutaway, put colonists to work, collect what they make, and come back hours later to an honest report. It has no raids, events, missions or research. Those arrive in M3 on top of these rules. The skirmish from M1 stays reachable from the title screen.

**Scope**

- **Aegis:** a cutaway of the canyon wall, 10 cells wide, with the surface row and 2 underground layers open at the start. Digging opens up to 6 layers.
- **Eight room types:** Command Bunker (fixed), Quarters, Mess Hall, Reactor, Hydroponics, Mine Shaft, Lab and Storage Depot, at tiers 1 and 2. Tier 3 needs research, so it waits for M4.
- **Five resources:**
  - Rations, Alloys and Data are stock with caps.
  - Power is a rate that must balance.
  - Cryo-stock gives 5 free per day and has no use until M3.
- **Colonists:** 20, each with a name, age, three traits, five skills and morale.
- **Actions:** build, merge, upgrade, move, demolish, dig, assign, auto-assign, lock, collect and collect all.
- **Time:** server-owned time, offline progress, the colony report, and 3 save slots on a guest account.

**Not in M2:** raids, defenses, speech-bubble events, overclocking, outposts, missions, research, the Wren advisor, the store, ads, account linking, push notifications and the prologue.

**Colony rules (first pass, tuned in M2)**

| Rule | Value |
| --- | --- |
| Skills | Engineering, Combat, Medicine, Agriculture and Command, each 1 to 10. A worker contributes skill ÷ 5 in the room's skill, so an average 5 counts as 1. A matching trait (for example *Born Farmer* in Hydroponics) doubles that worker's contribution |
| Room skills | Reactor and Mine Shaft: Engineering. Hydroponics: Agriculture. Lab: Medicine. Mess Hall: Command (it gives its morale bonus only while at least half staffed). Quarters and Storage Depot need no workers |
| Workers | 2 per cell, so a 3-cell room holds 6 |
| Output per hour | Catalog base per cell × cells × merge bonus (+10% per merged cell) × (sum of contributions ÷ capacity) × morale factor |
| Morale factor | 1, or 0.75 for each worker below 40 morale. Below 15 a colonist strikes and does no work |
| Trays | A producing room fills its tray with up to 3 hours of its current output, then stops. Tap the room, or Collect all, to move the tray into stores. Stores are capped at 1,000 per resource, plus each Storage Depot (+500 / +1,200 per cell, by tier); any excess stays in the tray |
| Power | Supply is the Reactors' output. Demand is 3 per room cell per hour; Reactors and Storage Depots draw none. When demand passes supply, rooms shut down in this order until supply covers demand: Lab, Mine Shaft, Mess Hall, Hydroponics. Shut rooms stop producing. Quarters keep their beds |
| Upkeep | Each colonist eats 1 Ration per hour from stores. At 0 Rations the colony is Hungry |
| Morale | 0 to 100, moving 5 per hour toward a target. The target starts at 50: +10 fed, +10 with a bed, +5 / +10 from the Mess Hall by tier, −25 hungry, −15 without a bed. A hungry colony short of beds can strike |
| Beds | Quarters hold 8 / 12 beds per cell |
| Building | Needs a free colonist as builder. 1 cell takes 5 min, 2 cells 15 min, 3 cells 30 min. A builder with Engineering 7 or more works 50% faster. Upgrading to tier 2 costs 2.5 times the base cost and takes 2 hours. Demolishing refunds 50%. Only empty rooms can move |
| Digging | Layer *n* costs 200 × *n* Alloys and takes 30 × *n* minutes. A room below layer 2 draws 1 extra Power per cell |
| Cryo-stock | +5 at the first sync of each server day (UTC), capped at 500 |
| Costs | Catalog costs are per cell: a 3-cell Quarters costs 300 Alloys and a 2-cell Mess Hall 300 |
| Start | 20 colonists, 500 Alloys, 300 Rations, 100 Data, 25 Cryo-stock. Rooms: Command Bunker (3 cells, surface), Quarters (2 cells), Reactor (1 cell) and Hydroponics (1 cell), already staffed by auto-assign. That is 16 beds for 20 colonists, so the first goal is more Quarters |

**Time and offline progress**

- The colony is simulated by shared TypeScript rules in fixed one-minute steps. The same state and the same elapsed time always give the same result, whether simulated in one jump or in many small ones.
- Offline time is simulated up to 7 days. Beyond that the colony waits.
- The game never reads the device clock for timers. At sign-in it takes the server's time and counts forward with a monotonic clock, resyncing on every save.
- On Supabase, an edge function stamps each action with server time, replays it through the same rules and stores the result. The client predicts and reconciles.
- The local dev backend does the same in the page and is not cheat-proof.

**Slices.** Each slice is playable on its own and ends at its own gate.

| Slice | Scope | Gate: done when |
| --- | --- | --- |
| M2a Colony rules | `src/shared/colony`: state, data files for the 8 rooms, a seeded colonist generator (names and traits from string keys), the one-minute simulation and every action, all deterministic | Every rule in the table has a test. Simulating 8 hours in one jump equals 480 one-minute steps and any random split. A scripted idle colony runs 3 days without a deadlock (power, rations and morale always recover once the player acts) |
| M2b Server time and sync | Backend `colonySync` for local and Supabase. Supabase schema for saves, battles and the server-owned colony (no separate profiles table: guest accounts are Supabase anonymous users), an edge function running the shared rules, the server-offset clock, save versions and migrations, and guest sign-in | Moving the device clock by a day either way changes nothing (automated with a faked clock, then by hand on Supabase). The server's replay of the action log matches the client's state |
| M2c Cutaway view | Colony scene: side-on canyon wall with a slight 3/4 tilt, drag to pan, 3 zoom levels, portrait and wide layouts. Baked art for 8 rooms × 2 tiers, rock, unexcavated and surface cells, colonists idling and walking in their rooms, a top bar with resources, and tap-a-room detail | 60 fps on desktop and 30 fps on a mid-range phone. The look follows the art direction (restrained palette, colonists and UI stand out), and the screenshots are approved |
| M2c2 Colony look and life | The rework in "Colony look and feel": room bays and bulkheads, thick decks, the lift, room shells and signs, surface entrance, rock variants, colonists commuting by lift, idle spread, staffing pips, progress bars, collect feedback and double-tap zoom. No rule changes | Screenshots approved at desktop and phone size; it still runs at the M2c frame-rate targets |
| M2d Build and assign | Build menu with valid cells glowing, place, construction progress, merge, upgrade, move, demolish and dig. Colonist list and sheet (skills, traits, morale, job), drag or tap-tap assign, an Assign list sorted by fit, auto-assign and lock. Tray icons, tap to collect, and Collect all | Every core action takes at most two taps from the colony view, and works one-handed in portrait on a phone |
| M2e Colony report | Opening the game after 10 minutes or more away shows a report: time away, what was produced and eaten, when trays filled up, builds finished, power shortages, hunger, morale changes and strikes, each with the time it happened. The server has already simulated the time away, so the client rebuilds it: `ColonySession.lastSeen` is the colony as the player last saw it (the previous cached server state with its pending actions on top, never the device clock), and the report is `buildColonyReport` over `simulate(lastSeen, now)`. It shows as a "While you were away" sheet (a bottom sheet on phones, a card on desktop) with the totals and a timeline of local times; shortages, hunger and strikes show when they ended or that they are still going. `?colonyReport=demo` (dev) shows a sample | The milestone gate below |
| M2f Flow and balance | Title, then the colony as home, with the skirmish still reachable. Map, Squads, Research and Ship tabs show as locked. Three save slots, string keys for every word, short first-time tips, and an economy balance pass driven by a scripted player. Built as: the title's primary button is Continue colony (the last slot played) or New colony on a first launch, with Colonies opening a picker of the three slots (each filled slot shows colonists, rooms, resources and last played, with Continue and Delete behind a confirm; empty slots offer New colony; offline it shows what the device remembers). The sync protocol adds `list` (summaries that never create a colony) and `delete`. Ten first-time tips (welcome, power short, rations, strike, beds, trays, idle colonists, tap a room, power close, a new room) appear one at a time as their condition arises, once each, never over a sheet, with Got it and Skip tips | A new player keeps the colony fed, powered and growing for a day of three short sessions without help. Measured by the scripted new player (`tests/colony/newPlayer.ts`, gate in `tests/colony/gate.test.ts`): from the first session to the next morning, for every seed and start time of day, not one minute hungry, not one minute with a room shut down, nobody on strike, more finished rooms than at the start, a bed for every colonist, morale no lower than at the start, and every day-one session arrives with at least 100 Alloys (the price of the cheapest room) |

**M2f balance pass (scripted players, `npm run balance:colony`).** The report plays a new player (three sessions of 5 to 10 minutes at about 08:00, 13:00 and 19:30, with a wrong or forgotten choice now and then) and the idle player of M2a for 1 and 3 days, and prints stores, tray fill, power, beds, morale, strikes, rooms and Alloys per session. Result with the first-pass numbers above, so **no rule changed**: day one is steady (Quarters at the first or second session, a build almost every session, 220 to 630 Alloys in hand at every session, about 115 spent per session), Rations never fall below 200, power supply is 68 to 88 against 18 to 36 demand for the first three days, and nobody strikes. Known and accepted:

- Rations pile up. The start Hydroponics is staffed by the best farmers, so it makes 84 to 240 an hour (median 132) against 20 eaten, and most colonies are at the 1,000 cap by the second evening. Lowering Hydroponics to 40 an hour tier 1 was tried: it halves the surplus, but a weak-farmer colony visited twice a day then goes hungry for up to 3 hours, so the surplus stays as the safety net for casual players.
- A player who opens the game once a day gets one tray (3 hours) of Rations against 480 eaten, so they are hungry for up to about 10 hours a night until they build a second Hydroponics.
- Alloys stay below the cap while the player keeps spending and reach it on day three only for a player who stops (the sinks are upgrades at 250 to 375, the Mess Hall at 300 and digging at 600).

**M2 gate.** Returning after 8 hours shows a correct colony report, matching the simulation to the unit. Changing the device clock changes nothing.

**Needed from you for M2b.** Done: the Supabase project exists, its schema is applied, the `colony-sync` edge function is deployed, and production builds read the public URL and publishable key from the committed `.env.production` (dev stays on the local backend unless `.env.local` sets them; `?backend=local` forces local), and the repository has the `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD` secrets, so `.github/workflows/supabase.yml` applies migrations and deploys the function from CI on pushes to main (it uses the access token and the management API; the database password is kept for `supabase db push` but not needed). Still needed: the by-hand half of the clock gate (moving the phone's clock a day on the live game) is yours to check.

**Working with Claude**

- Claude writes code, data files, tests and in-game text from this document. You play each build, judge whether it is fun, make the calls and direct the art.
- Build in thin slices: one feature playable end to end before starting the next.
- This document stays the source of truth. When the design changes, change the doc first, then the code.
- Rules with numbers (hit chance, auto-resolve odds, economy ticks, offline progress) get automated tests, so balance changes cannot quietly break them.

**Art and audio for a solo build.** Use placeholder shapes or asset packs until M3. Commission or buy final low-poly art and audio only after the battle prototype has proved fun.

**Cut list.** If time runs short, cut in this order:

1. Endless Frontier and New Game+ (moved to after launch).
2. The Walker suit and Ironclad tank.
3. Boarding actions.
4. Improvements beyond Farm, Mine, Habitat, Wall and Dampener Pylon.
5. The Pale's ground force (the finale becomes orbital only, with the Aegis as the ground enemy).

Never cut: tactical battles, named colonists, the vault, the hex map, the two meters (Signature and the Aegis Alert) and the *Ember*.

**Open questions**

- [ ] Team and budget: solo, a small team, or a studio? Solo, Claude. Milestones and roadmaps are not time based
- [ ] Platforms: web only, or also wrapped for the App Store and Google Play later? We b primarily. Wrapped in the future
- [ ] Launch languages beyond English? English for now. Design languages inputs to be dynamically changed and translated later for easy and reliable switching
- [x] Title: *Ashes of Eden*, chosen from *Silent Harvest*, *Ashes of Eden*, *The Quiet Frontier*, *Last Vigil* and *Beyond the Pale*; the others name acts and an ending. A trademark search is still needed before launch (M6).
- [x] Who built the Aegis? The Precursors, Eden's extinct civilization; "the Precursors" is their name.
- [x] The planet is Eden (Harrow IV is only its catalog number in the Harrow system). The harvesting enemy is the Pale.
