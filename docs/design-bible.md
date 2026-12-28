# Ashes of Eden: Game Design Bible

Dec 15, 2026 · @Alvin

## Premise, tone and pillars

***Ashes of Eden*** is a sci-fi survival strategy game for the browser, on desktop and phone. It has four modes built on one foundation (see Cohesion: four modes, one game):

- **The ship:** humanity's last flagship, run like a Fallout Shelter vault. This is home, and where orbital threats are fought, room by room.
- **The planet:** a living world claimed hex by hex on a territory board, in the spirit of Civilization.
- **Missions:** squads sent out across the board, auto-resolved or played by hand.
- **The battles:** XCOM-style turn-based squad fights, always optional.

Every acre you claim makes you a little louder, and something out in the dark is listening.

**The title.** The chosen title is *Ashes of Eden*. The other candidates are kept as names inside the game:

| Candidate | Used as |
| --- | --- |
| *The Quiet Frontier* | The title of Act II |
| *Last Vigil* | The title of Act IV |
| *Silent Harvest* | The title of Act V |
| *Beyond the Pale* | The Exodus ending, and the soldiers' slang for harvested space |

**The story in one paragraph.** Humanity is losing a war of survival against **the Pale**. They are a silent, hyper-advanced alien empire that harvests a world's bioavailability, its capacity to support life, and leaves only ash and dust behind. You are the newly named commander of the **UTSC *Ember in the Dark***, the last heavy flagship of the United Terra Space Corps, fitting out at **Steadfast**, humanity's last bastion world, for a covert colonization mission far beyond the frontier. The *Ember* already carries 40,000 people in cold sleep. On the day your trials end, the Pale come to Steadfast. Every other ship stays to fight; the *Ember* is ordered to run.

The target world, which the crew name **Eden**, is alive, and it is guarded. **The Aegis**, the automated defense network of an extinct precursor civilization, still holds its surface and its sky. Its patrols meet the *Ember* on arrival, and the **Kindlings**, the flagship's swarm of small numbered frigates, are launched to cover it and shot down across the planet. Its vaults hold the weapons and energy technology humanity needs to survive. You must bring the Kindlings' crews home, salvage that technology and grow a foothold on Eden without making enough noise to draw the Pale's deep-space scans.

**The fire motif.** Humanity is the last fire in a dark, harvested galaxy, and the names follow from that:

- The bastion world where the fire was kept is **Steadfast**.
- The ship is the ***Ember***, and its spinal gun is the **Dawnbreaker**.
- Its swarm of small frigates, carried to start a fire somewhere new, are the **Kindlings**.
- The orbital assault troopers who fall burning through the atmosphere are the **Cinders**.
- The precursor-augmented super-soldiers are the **Sparks**.
- The enemy is the **Pale**: cold, colourless, and leaving ash.
- Fire can save Eden, or it can burn Eden to ash, which is where the title comes from.

**Tone.** Grim but human:

- The weary heroism of military sci-fi and its big, silent alien architecture.
- XCOM's tension of losing named people.
- Fallout Shelter's warm, busy life inside the vault.
- Civilization's pull of "one more hex".
- The scramble of a hull breach, with crew dragged from their posts to hold a deck.

Victories are small, costly and quiet.

**Design pillars**

1. **Every success makes you louder.** Growth raises your **Footprint**, which the Aegis answers. From Act II, expansion, orbital drops, industry and research breakthroughs also raise your **Signature**, which the Pale hear. Growth is a bet, and staying hidden is a strategy you build for.
2. **Named people matter.** Colonists and soldiers have faces, traits and histories. Losing a veteran should hurt in a three-minute session.
3. **The ship is home; Eden is the future.** Everyone lives aboard the *Ember* at first. Eden gives what the ship cannot: food, ore, precursor technology and room for 40,000 people. Every system pulls the player downward toward the planet, and every step down is a risk.
4. **Two enemies, two different rules.** The Aegis punishes what you hold. The Pale hunt what you emit. The player can play loud and strong, or quiet and spread, but never both at once.
5. **Short sessions, long arcs.** Meaningful play in 3 minutes; strategic play across weeks.

## Cohesion: four modes, one game

The game borrows from four genres. They hold together only if they read as one game with one set of rules, so every mode hangs off the vault and shares the same foundations.

**The vault is home.** The *Ember* is where every session starts and ends. The report opens there, colonists live there, and orbital threats are fought there, inside the cutaway.

**The other modes hang off it.**

| Mode | Its question | Reached from |
| --- | --- | --- |
| The *Ember* (vault) | How well is the ship run? | Home |
| Eden (territory board) | Where are you, and what does it cost in Aegis attention? | The Eden tab, or the Bridge |
| Missions | How hard do you push? | A hex on the board |
| Tactical battles | Can you do better than the odds? Always optional | A mission played by hand |

**Shared foundations.** These are rules, and every system in this document follows them.

1. **One population.** The same people are crew, colonists and soldiers. A colonist is in exactly one place: a room aboard, an improvement or a settlement on Eden, the shuttle, the soldier roster, a squad in the field, or the Medbay. Sending a medic to Eden empties a Medbay post; drafting a farmer into the roster takes them out of Hydroponics. In code, `isAboard` decides who can work, fight or answer an incident on the ship.
2. **One set of resources.** Rations, Alloys, Data and Cryo-stock, plus Precursor salvage once nodes are captured, are used everywhere. There is no per-mode currency: shuttle fuel, repairs, transport upgrades and settlements are all paid in Alloys. Power is the vault's running balance, not a stock, and Charge is the Weapons Deck's stored shots, like any room's tray.
3. **One clock.** Time is real time, owned by the server, and everything runs on it while the player is away. The clock starts when the *Ember* reaches orbit over Eden, at the end of the prologue; nothing before it can be lost to time. The only thing that ever pauses is a hand-played battle: its turns do not run on the clock, and its mission waits at the moment of contact until the battle ends. The vault, Eden and every other timer keep running.
4. **One threat dial at a time.** In Act I the player sees only the **Aegis Alert**. Signature and the Pale's Detection arrive at the start of Act II, when the Pale are first heard near Eden (the prologue shows them at Steadfast, with no meter), so each act teaches one pressure at a time.
5. **One interaction grammar.** Tap a thing and a sheet opens. Every action on the sheet shows its cost, and an action that cannot be taken says why. A room, a hex, a settlement, a soldier, a mission and an incident all work this way.

**Online and offline.** "Online" means the game is open or was open in the last 30 minutes. Some choices only exist online (shuttle run orders, answering an incident by hand, mid-mission events). Everything else resolves offline by the same seeded rules. One promise holds everywhere: **nobody dies to something they could not answer.** Offline shuttle losses, offline incidents and offline counterattacks injure people instead of killing them. A mission the player launched resolves by its own odds whenever it lands, because launching it was the choice.

**Design test.** A typical session touches at most two modes (the prologue, a tutorial, is the one exception). A check-in is the vault alone. A planning session is the vault and Eden (a mission briefing is a sheet on the board, so launching one counts as Eden). A fight is the vault and a battle, opened from the "Squad in contact" notification. A feature that needs three modes in one ordinary session is redesigned.

## World, the enemies and the crew

**Steadfast (the bastion).** Humanity's last fortress world, and the prologue's stage. Steadfast is a planet given over to war: the **the Cradle**, an orbital ring of gantries and slipways where the fleet is built and refitted; arms works and foundry towns across its grey-brown continents; and the **the Anvil** ranges, where every UTSC Marine and ship's crew is trained. Behind it lies the scatter of worlds humanity still holds, now undefended. The *Ember* was fitting out in the Cradle for the Eden mission when the Pale came. The player never returns to Steadfast; it is what the colony remembers, and what it cannot let happen twice.

**Eden (Harrow IV).** A temperate world of river basins, alien forests, mountains and coasts, rich enough in life that the survey teams cried when they saw it. It is also scarred:

- **The Ashfall:** grey canyons and plains of ash, where nothing grows.
- **The Glass Flats:** a desert of fused glass.

Both scars are ten thousand years old, and the campaign reveals what made them.

**The Pale (the apex threat).** A silent, hyper-advanced alien empire that drains worlds of their bioavailability, the biological capacity to support life. Humanity named them for what they leave behind: grey, colourless worlds of ash and dust.

- **They are quiet.** No transmission from a Pale ship has ever been intercepted. Their ships run cold and dark. They are found only by what they leave behind.
- **They listen.** They sweep neighbouring systems for signatures of intelligent life, because an active civilization means a rich, viable ecosystem worth harvesting. Power grids, comms traffic and industrial emissions read to them as beacons.
- **Their motive is not faith or hatred.** It is cold, industrial resource stripping.
- **"Beyond the Pale"** is the soldiers' slang for harvested space, where nothing lives any more.
- **Where they appear.** The player sees them once before Eden: in the prologue they come to Steadfast, silent and cold, and the *Ember* escapes while the fleet dies holding them. They never fire on the *Ember* there, and they do not follow it: the Pale do not chase, they listen, and a ship that jumps cold leaves nothing to hear. That is why the colony must stay quiet. On Eden, the first Pale sweep is heard at the start of Act II. Until Act V they are only met overhead and at the *Ember*'s hull: whisper probes latching on, then shade cutters and lampreys, then the harvest itself. In Act V they land.

**The Aegis (the frontier opponent).** The automated defense network built by **the Precursors**, the civilization that lived on Eden and died out ten thousand years ago. The Aegis is made of drones, constructs, fortified Foundries that build more constructs, and orbital Vigil platforms.

- It is hostile to every intruder and does not negotiate, so the enemy stays clear and readable: there are no alien politics, only machines to outfight, hack and take apart.
- **It scales.** The Aegis was built to answer a threat in proportion to its size. A small landing party draws patrols; a growing colony draws a war. As the player's **Footprint** grows (hexes held, settlements, captured nodes, military strength), the Aegis Alert rises, and counterattacks come more often, in greater numbers and with heavier units. See The Signal and the Aegis Alert.
- **It hates noise.** From Act II, a Signature spike in an Aegis region raises the local Alert for a day.
- **Its vaults hold the technology humanity needs:** shields, energy weapons, dampening fields and the augments that make Sparks.

| Aegis tier | Units | Role | Counter |
| --- | --- | --- | --- |
| 1 | Motes, Pickets | Drones and light crawlers: scouting, harassment, raiding | Overwatch, cheap kinetic fire |
| 2 | Sentinels, Lancers, Stalkers | Shielded garrison infantry, marksmen, cloaked hunters | Shield-breakers, flanking, pulse sensors |
| 3 | Bulwarks, Breakers, Skiffs | Heavy constructs, siege walkers, dropships | Anti-armor, explosives, Engineers |
| 4 | Castellans | Command nodes that coordinate the network and call reinforcements | Marksmen, hacking, Sabotage missions |
| Structures | Foundries, pylons, Vigils | Build units, project control, guard orbit and lance the *Ember* | Sabotage missions, orbital strikes, Uplink captures |

**The United Terra Space Corps (UTSC).** Humanity's unified military and the *Ember*'s chain of command. The crew wear UTSC rank; the soldiers are UTSC Marines. The *Ember*'s swarm wing are the Kindlings, sixteen small frigates known only by their numbers, K-01 to K-16 (see The Kindlings: the lost wing). The orbital assault arm are the Cinders, and the augmented few are the Sparks.

**The crew of the *Ember*.** There are no political factions aboard. The voices of the story are the ship's officers, who each lead a department (and a research tree) and argue for their view at every big choice. Their trust in the commander rises and falls with those choices. It decides who stays at their post, who speaks up, and who is still alive at the end.

- **Wren**, the ship's AI: calm, precise, and slowly breaking her own orders. Leads Signals and Starcraft.
- **Commander Adaeze Okafor-Reyes**, executive officer: a hard realist who carries UTSC High Command's sealed orders. Leads Tactical (Doctrine).
- **Dr. Imani Takeda**, chief of life sciences: Eden's fiercest defender, who wants to live on the planet, not just take from it. Leads Life Sciences.
- **Dax Moreau**, chief engineer: a scavenger at heart who wants to take the Aegis apart and see how it ticks. Leads Precursor Engineering.
- **Sgt. Kestrel Hale**, the first Cinder: the Anvil's range sergeant in the prologue, then a turret gunner in the Kindling K-03, and the first crew brought home from Eden. The player's first veteran, whose fate varies with your choices.

## Systems at a glance

| Mode | Plays like | Where | What you do |
| --- | --- | --- | --- |
| The *Ember* | A Fallout Shelter vault | Orbit | Wake colonists, build and staff rooms, make power, data, gear and soldiers, heal, research; fight off incidents (boarders, Vigil lances, probes) by dragging crew into the room |
| Eden | A territory board in the spirit of Civilization | The planet | Found settlements, grow held land one improvement at a time, crew improvements, capture Aegis nodes, garrison the edges |
| Missions | Squad operations on the board | Eden's surface | Scout, gather, recover the Kindlings' crews, capture, sabotage, assault and defend; every mission can be auto-resolved, and scouting improves the odds |
| Tactical battles | XCOM | Large generated maps of Eden's surface | Play any mission by hand, turn by turn, for better results than the odds |

All four share one population, one set of resources and one clock (see Cohesion: four modes, one game).

Two meters tie it together, introduced one act at a time:

- **Footprint** (from the start): how big you are. It sets the **Aegis Alert**, which brings counterattacks on the ground and incidents aboard.
- **Signature** (from Act II): how loud you are. Its overflow builds **Detection**, which brings the Pale.

## Core loop and how a session plays

The game runs in **real time with offline progress**, like Fallout Shelter: timers keep ticking while you are away, and you return to a report of what happened. The player is the commander of the *Ember* and the colony, and never controls one character directly outside battle.

**How the modes feed each other**

1. **The *Ember* makes people and power.** Colonists are woken from cryo. Rooms make Power, Data, Rations and Alloys, train and heal soldiers, fabricate gear, and defend the ship.
2. **Eden makes what the ship cannot.** Settlements crew improvements for far more Rations and Alloys than the ship can make, plus Precursor salvage from captured Aegis nodes and room for people to live. Every hex of held land is also Footprint.
3. **The Shuttle Bay is the bridge.** Every 3 hours the shuttle carries the surface's stockpile up to the ship and carries colonists and supplies down, so the vault and the board are always tied together. Every run risks interception by Aegis drones; transports can be upgraded, and an online player can pick a run order to shift the odds (see The shuttle run).
4. **Soldiers come from the crew.** A soldier is a colonist on the roster: they live aboard, can answer incidents, and fight below. Squads travel to a hex by dropship, or as Cinders by orbital pod into any hex not covered by an Aegis Vigil.
5. **Growth has a price.** Every settlement, hex and node adds to your Footprint, which raises the Aegis Alert: more counterattacks on the ground and more lances and boarders against the *Ember*. From Act II, every launch, drop, reactor and breakthrough also adds to your Signature, which the Pale can hear.
6. **The answer is built, not given.** Garrisons, walls, defensive rooms and well-placed settlements keep you strong. From Act II, dampeners, captured sensor nodes and running the *Ember* dark keep you quiet. You cannot max both.

**Micro loop (30 seconds to 3 minutes).** Open the game in the vault and read the report. Collect the trays, tap idle colonists into rooms, answer an incident or one or two events, set the next shuttle run's order, queue a build, glance at the Aegis Alert (and, from Act II, Signature), close the game.

**Meso loop (daily).** Choose research, send a squad (often to a Kindling's beacon), place an improvement on the edge of held land, staff the defensive rooms, rebalance growth against the Alert, repair what the last counterattack or lance broke.

**Macro loop (weekly).** Push the frontier: scout, assault an Aegis site, capture its node, grow held land toward it one improvement at a time, then hold it through the Aegis's answer (and, from Act II, keep the Signature spike from reaching the Pale).

**Active play.** Any mission can be played by hand as a turn-based fight or auto-resolved at slightly lower rewards. Incidents can be answered by hand while online, by dragging crew into the room, or left to the crew already there. These are the skill ceiling and keep the player from being just a timer clicker, but none of them is ever required.

## Perspective, camera and controls

The player is the commander and never controls one character directly. The game uses three views, each built for one job, and every action works with one finger or a mouse. Missions have no view of their own: they are sheets on the Eden board.

| View | Used for | Camera |
| --- | --- | --- |
| The *Ember* (vault) | Building rooms, assigning colonists, incidents (fires, lance hits, boarders, probes), ship status | Side-on cutaway of the ship's decks with a slight 3/4 tilt; drag to pan, 3 zoom levels, and one more step out to the whole ship |
| Eden (territory board) | Settlements, held land, improvements, missions, nodes, the Alert (and from Act II the Signal) | Top-down hex map of Eden shown as a holographic war table; zoom from region to continent |
| Tactical battle | Hand-played fights | Isometric 3/4 view, 4 fixed rotation angles, 2 zoom levels |

The prologue's two ship engagements are not a view of their own: they add a strip across the top of the vault view (see Ship engagements).

**Controls**

| Action | Touch | Mouse and keyboard |
| --- | --- | --- |
| Select | Tap | Left click |
| Pan | Drag | Drag, or WASD |
| Zoom | Pinch | Scroll wheel |
| Context menu | Long-press | Right click |
| Assign colonist | Drag onto a room, or tap colonist then tap room | Drag, or click then click |
| Answer an incident | Drag crew into the room, or tap the room then tap Send crew | Drag, or click then click |
| Switch view | Bottom tab bar | Keys 1 to 4 |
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

Four tabs hold the whole game: **Ship, Eden, Squads and Research**. The Ship tab (the vault) is home, and every session opens and closes there. On phones the tabs sit in a bottom tab bar; on desktop they become a left rail, and detail opens in side panels instead of full-screen sheets.

A top bar is always visible with resource counts, the Aegis Alert, a notification bell and the store. From Act II it also shows the Signature meter, with Detection under it. A **Wren button** opens the advisor: hints, the Codex and the current objectives.

**One grammar.** Every screen below follows the interaction grammar of the Cohesion section: tap a thing, a sheet opens, and every action on it shows its cost, or the reason it cannot be taken.

| Screen | What it shows | Reached from |
| --- | --- | --- |
| Vault | The *Ember*'s decks, rooms, colonists, Build button, event bubbles, incidents in progress | Ship tab (home) |
| Room sheet | Crew, output, tier, integrity, Upgrade, Move, Demolish, Repair; during an incident, its strength, the crew answering and Send crew | Tap a room |
| Ship status | Defensive rooms and their readiness, Weapons Deck Charge, the Kindling log, running dark and hiding (from Act III) | Tap the Bridge |
| Kindling log | All sixteen Kindlings: number, pilot, state, load, survivors home; Show on the board, Launch recovery | The Ship status sheet, or a wreck marker on the board |
| Eden | Hexes, settlements, held land, improvements, nodes, garrisons, squads in transit, the shuttle strip, the Alert overlay (Signature overlay from Act II), mission launcher | Eden tab |
| Settlement | Population, held land, crewed improvements and their crew priority, stockpile, housing, next shuttle run | Tap a settlement |
| Hex sheet | Terrain, yields, owner, intel, and the actions open here (build, found, launch a mission) | Tap a hex |
| Mission briefing | Intel level, modifiers, success odds bar with its breakdown, doctrine, support, Manual or Auto, Launch | Launch a mission from a hex |
| Squads | Roster, squad presets, readiness | Squads tab |
| Soldier sheet | Class tree, rank, gear, traits, bonds, history, appearance | Tap any soldier |
| Research | Four trees, queue, costs | Research tab |
| Battle HUD | Tile grid, ability bar, hit %, turn counter, objective | Launching a manual mission |
| After-action report | Outcome, XP, loot, casualties, story beat | A mission returns |
| Report | What happened aboard and on Eden while you were away, incidents included | Opening the game after 10 minutes or more |
| Memorial Wall | Every fallen colonist, with cause and date | The Chapel aboard |
| Codex | Archive fragments, enemy files, Wren's logs | Wren button |
| Store | Cryo-stock, opt-in ad rewards, cosmetics | Top bar |

The shuttle has no screen of its own: the shuttle strip on the Eden board and the Shuttle Bay's room sheet show the next run, its cargo, its odds and the run order.

**Unit overlays in battle.** Keep them minimal so the board stays clean. Each unit has one compact health strip directly above its head: thin pips, blue for the squad, red for the Aegis, with a small shield segment when shielded. Class letters and names appear only for the selected or hovered unit and in the bottom panel, not over every unit. Status icons (overwatch, hunker, bleeding) are small single glyphs beside the strip. Overlays never stack into a tower over a crowd: when units are adjacent, strips stay small and do not overlap. A strip that would cover another unit's face moves: higher, a step aside, or under its owner's feet.

**Onboarding: the first 30 minutes.** Each step teaches one thing, and nothing is locked behind reading text. The first three steps are the *Ember*'s last trials at Steadfast; the campaign's clock starts only when the ship reaches orbit over Eden (see Prologue: The Last Burn), so nothing in the tutorial can be lost to time, and the prologue cannot be lost at all. Builds and timers in the tutorial finish in seconds.

1. **Trials: the rooms (4 min).** In the Cradle, drag three colonists into Hydroponics. The yard cuts shore power and the lights flicker: build a Reactor. A drill fire breaks out in Quarters: drag crew in to put it out. Teaches tapping, dragging, building, assignment, power and the first incident.
2. **Trials: the fleet exercise (4 min).** A ship engagement against a UTSC sparring frigate: let the Reactor charge the Dawnbreaker and fire it, Brace for the frigate's volley, and put out the drill fires its hits start. Teaches the plot strip, and that the crew who run the rooms fight the ship.
3. **Trials: live fire (6 min).** Sgt. Hale's range on the Anvil: three Marines against range drones on a hand-made map. Teaches move, shoot, cover and overwatch, and that every battle can also be auto-resolved. XCOM veterans can skip it.
4. **The Fall of Steadfast (2 min).** The Pale arrive in silence. High Command orders the *Ember* to run with its 40,000 sleepers while every other ship stays. In a short engagement the player keeps the Reactor running as the jump drive spools and the fleet dies covering them; a surge only slows the jump. Teaches nothing new: it is why the game exists.
5. **The Kindlings (4 min).** Over Eden an Aegis Vigil and its swarms are waiting. Launch the Kindlings, fire the Dawnbreaker, and watch the wing break, each number falling toward the planet; then the Vigil lances three rooms and the crew can reach only one. Teaches the Kindlings, the Vigil and the starting weakness.
6. **Landfall (3 min):** found the Landfall Base, send colonists down on the shuttle, and build a Farm on its land. Teaches held land, crewing improvements and the shuttle.
7. **Eyes Out (4 min):** send a scout into the beacon fix of Kindling K-03, with the timer shortened to one minute. It finds the wreck, with Hale's crew alive. Teaches missions, timers, how intel raises the odds and how wrecks are found; bringing K-03 home is chapter 2's story mission.
8. **First research (2 min):** pick a Doctrine or Life Sciences node. Teaches research and the officers' briefings.
9. **Free play:** Act I objectives appear in the Wren panel, and the Kindling log shows Ashfall Canyon's five beacons.

Later systems are taught by a short Wren prompt the first time each one matters: the Aegis Alert and counterattacks in Act I, Signature, Detection and dampening at the start of Act II, running dark in Act III. XCOM veterans can skip the battle tutorial, and every tutorial can be replayed from the Codex.

## The *Ember*: the vault

The UTSC *Ember in the Dark* is home. It sits in orbit over Eden, and at first everyone lives aboard. It is managed like a Fallout Shelter vault: a side-on cutaway of the ship's decks, filled with rooms that colonists staff, upgrade and live in.

**Resources**

| Resource | Made by | Used for |
| --- | --- | --- |
| Rations | Hydroponics aboard; farms on Eden (via the shuttle) | Upkeep, morale |
| Power | Reactors aboard; Aegis power relays on Eden | Every room; shortages stop production |
| Alloys | The Salvage Bay aboard; mines on Eden | Rooms, improvements, armor, weapons |
| Data | Labs aboard; scouting and ruins on Eden | Research |
| Precursor salvage | Captured Aegis nodes, Aegis wrecks, defeated boarders, missions | Precursor research, Spark augments, advanced gear |
| Cryo-stock | The Cryo Bay, 5 free a day; store and ads | Waking colonists, speed-ups |

These are the only resources, aboard and on Eden alike (see Cohesion). Power is a running balance rather than a stock.

**Colonists.** Each has a name, age, three traits (for example *Steady Hands*, *Haunted*, *Born Farmer*), skills in Engineering, Combat, Medicine, Agriculture and Command, and a morale meter.

- Assign them to rooms aboard, to a settlement on Eden (where it crews improvements), or to the soldier roster; the better the fit, the better the output. It is one population: a colonist is in one place at a time.
- Moving between the ship and Eden takes one shuttle trip.
- Injured colonists, from battles, incidents or a downed shuttle, recover in the Medbay and do no work until healed.
- Soldiers who survive gain ranks and scars. The fallen are added to the **Memorial Wall** in the ship's chapel. Honouring them lifts morale; wasting lives costs the officers' trust.

**The ship's shape.** The *Ember* left the Cradle unfinished and was mauled over Eden, so most of its decks start sealed.

- **The hull ring:** a row along the top where the docking, launch and point-defense rooms sit (Shuttle Bay, Drop Bay, Point Defense). It is the first place hit by boarders, lances and hull breaches.
- **Decks below:** up to six of them, each 10 cells wide. Two are open at the start.
- **Restoring a deck:** seal it, pressurize it and clear the wreckage, for Alloys and time, much like digging a new layer in a vault. Deeper decks are safer from boarders and breaches, but each room there draws 1 extra Power.

**Incidents.** Fallout Shelter's hazards, ship-flavoured, and the way every orbital threat is fought. They play inside the cutaway: the room flashes, and the player drags crew in to fight or repair.

- **Fires** in a room, from an overclock, a power surge, a lance hit or boarders.
- **Hull breaches** where a lance or a boarding craft cuts through.
- **Power surges** in the Reactor.
- **Boarders:** Aegis Skiff boarding parties as the Alert rises, Pale lampreys from Act IV.
- **Vigil lances:** a beam from an Aegis Vigil overhead hits a room.
- **Whisper probes** (from Act III) that latch onto the hull and listen.

The full rules (triggers, damage, spread, injury and death, and the defensive rooms) are in Ship defense: vault incidents.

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

**Collecting and overclocking.** Finished output floats above a room as an icon; tap to collect. A room can be **Overclocked** for one extra hour of its output at once (an 8 hour cooldown per room), with a 25% chance of an incident (fire, power surge, injured worker) that you must answer within a minute.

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
- **Outside:** the backdrop behind the decks is the *Ember*'s own outer hull, in the naval-carrier design set out under Pixel art direction (The *Ember*), with the flank cradles the Kindlings left empty. K-01 and K-02, the two Kindlings that made it home, lie in the wrecked hangars forward until those decks are opened. The Salvage Bay's pit holds other wreckage.
- **Life:** colonists walk to their room when assigned, ride the lift, and spread over Quarters and the Mess Hall when idle. Each room shows staffing pips, a tray progress bar and a "+N" when collected.

**Room catalog**

Costs are in Alloys (A) and Precursor salvage (S); effects show tier 1 / 2 / 3.

| Room | Family | Cells | Unlock | Cost | Effect by tier |
| --- | --- | --- | --- | --- | --- |
| Bridge | Command | 3 | Start, fixed | None | Squad slots 1 / 2 / 3; opens the Eden board and Ship status; its crew's Command lifts incident response ship-wide (see Ship defense: vault incidents) |
| Quarters | Habitat | 1–3 | Start | 100 A | Beds 8 / 12 / 16 per cell |
| Mess Hall | Habitat | 2 | Start | 150 A | Ship morale +5 / +10 / +15 |
| Medbay | Habitat | 1–3 | Start | 200 A | Treats 1 / 2 / 3 wounded at once per cell; speed +25 / 50 / 75% |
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
| Precursor Vault | Science | 2 | Act II | 400 A + 50 S | Opens Precursor Engineering's tier 2 nodes (tier 1 opens with research in chapter 3); small chance of a reactivation incident |
| Barracks | Military | 2 | Start | 150 A | Roster cap +8 / 16 / 24; fatigue recovery +25 / 50 / 100% |
| Armory | Military | 2 | Act I | 200 A | Attachment slots 1 / 2 / 3; Mk II and Mk III crafting; arms 4 / 8 / 12 crew, who fight boarders at 1.5 times their Combat |
| Training Range | Military | 2 | Act I | 200 A | 10 / 20 / 30 XP per hour to assigned soldiers, up to Sergeant |
| Hangar | Military | 4 long, 2 decks | Act II | 350 A | Holds 2 / 4 / 6 vehicles and drones; repairs them |
| Spark Forge | Military | 3 | Act III | 600 A + 100 S | Augments 1 / 2 / 3 Sparks at a time |
| Shuttle Bay | Hull ring | 2 | Start, fixed | None | Carries 300 / 800 / 2,000 of each surface resource per 3-hour run; Signature +1 per run; repairs and upgrades the shuttle |
| Drop Bay | Hull ring | 2 | Act II | 400 A | Cinder drops: 1 / 2 / 3 a day |
| Point Defense | Hull ring | 1–2 | Act I | 200 A | Stops 20 / 35 / 50% of incoming boarding craft, probes and swarms before they reach the hull, at full crew (Combat); Covering fire for the shuttle |
| Sensor Suite | Hull ring | 1 | Act I | 150 A | Early warning of counterattacks and incidents +10 / 20 / 30 min |
| Shield Array | Ship systems | 2 | Act I | 300 A | Holds 1 / 2 / 3 shield charges; each blocks one lance hit and recharges in 4 hours while staffed (Engineering); lampreys cannot latch while a charge is up |
| Weapons Deck | Ship systems | 2 | Act II | 300 A | Stores 3 / 4 / 5 Charge for orbital strikes, refilling 1 every 6 hours while staffed |
| Dampener Core | Ship systems | 2 | Act II | 250 A | Signature −3 / −6 / −10 when staffed by Engineers; half with others |
| Comms Array | Ship systems | 1 | Act I | 200 A | Mid-mission events 5 min earlier; Signature +2 unless set to tight-beam |

**Build and upgrade rules**

- Tier 1 takes 5 to 30 minutes, depending on size.
- Tier 2 costs 2.5 times the base cost and takes 2 hours.
- Tier 3 costs 6 times the base cost plus 20 S, takes 8 hours, and needs its research node.
- Every room cell draws 3 Power per hour. A power shortage shuts rooms down from the lowest priority up.

## Eden: the territory board

The planet is a territory board in the spirit of Civilization, played in real time with offline progress. Eden is a hex map; the player founds settlements, grows the land they hold one improvement at a time, crews those improvements, and captures the Aegis's precursor nodes. The board answers one question: where are you, and what does it cost in Aegis attention? Everything starts fogged.

**Why a territory board and not a full 4X.** The first rules (built in M3b1) had borders that grew with population and age, and a settlement that worked one chosen hex per 2 colonists. That asked the player to pick worked tiles, a second staffing system unlike the vault's, and it let land grow on its own. The territory board replaces both: there is no worked-tile picking, improvements are staffed exactly like vault rooms, and land only grows when the player decides to build on its edge, so every new hex of Footprint is a visible, deliberate choice.

**Terrain.** Every hex has a terrain with base yields per hour, earned when the hex is a settlement centre or carries a crewed improvement, and a movement cost for squads travelling the map.

| Terrain | Rations | Alloys | Other | Notes |
| --- | --- | --- | --- | --- |
| Grassland and river flats | 30 | 0 | +10 with a river | Best farmland; Silverrun Basin |
| Forest | 15 | 10 | Data +5 | Short sight lines; Thornwood hides Stalkers |
| Canyon and badlands | 0 | 25 | | Ashfall Canyon; good mines |
| Mountains | 0 | 35 | Sight +2 | Hard to cross; Shardspine |
| Glass flats | 0 | 10 | Data +10 | Ancient fused glass; storms |
| Ash plain | 0 | 0 | | Harvested ground; nothing grows until Life Sciences restores it |
| Coast and shallows | 20 | 5 | Salvage +5 | The Drowned Coast |

**Held land.** A hex is held when it is any of these:

- a settlement's centre, or one of the 6 hexes around it;
- a hex with a finished improvement;
- a captured Aegis node.

Each held hex belongs to one settlement: the one whose centre is nearest, with ties going to the older settlement. A captured node far from any settlement is still held, and the board can grow from it. Held land is what the Aegis counts (Footprint), what it attacks (garrisons) and what the fog clears around.

**Expanding.** The player may build an improvement on any revealed hex adjacent to held land, as long as it is not ash, not inside an Aegis zone, and its terrain suits the improvement. Finishing it adds the hex to the nearest settlement's land. This is the only way land grows: one hex at a time, on purpose, and each new hex adds Footprint.

**Producing.**

- **Improvements are like rooms.** A Farm, Mine, Dig Site or Turret Nest needs a crew of 2 colonists living in its settlement to work. A Habitat, Road, Landing Pad, Sensor Mast, Wall or Dampener Pylon needs no crew.
- **Auto-crew.** Each settlement crews its improvements from its own colonists in a fixed priority: Farms, then Mines, then Dig Sites, then Turret Nests. While Rations are short (the settlement is Hungry, or the *Ember* holds less than 6 hours of its upkeep), Farms always come first. The player can reorder the priority on the settlement sheet; nobody is placed on a tile by hand.
- **Output.** A crewed improvement yields its hex's terrain base plus the improvement's bonus. An uncrewed one yields nothing until crewed.
- **The centre** yields its terrain base while the settlement has at least 1 colonist living there.
- **Unimproved hexes.** An unimproved held hex yields nothing, but it still counts as held for Footprint and for defense.

Output goes into the settlement's stockpile, and the shuttle carries it up to the *Ember*.

**Settlements.** The surface's cities. These rules are kept exactly as M3b1 built them.

- **Founding:** the first is the **Landfall Base**, founded free on the landing hex in chapter 1. A later settlement costs 300 Alloys and must sit on a revealed, clear hex (not ash, no feature, no improvement) at least 3 hexes from another settlement. It starts empty: its settler team is the colonists the player then sends down on the shuttle. M3 allows up to 3 settlements.
- **Housing:** each settlement holds 12 colonists, plus 6 per Habitat, up to 30. Moving people down is the long game: endings and late research count the share of the 40,000 sleepers who live on Eden.
- **Upkeep:** colonists on Eden eat 1 Ration an hour each from their settlement's stockpile. A settlement with no Rations is Hungry.
- **Stockpile:** each surface resource gathers in the settlement's stockpile, up to 600 each.
- **Shuttle reserve:** each run leaves every settlement 6 hours of its own Rations upkeep and carries the rest up.

**Fog.** A settlement's centre reveals the hexes within 2, other held land the hexes within 1, and a finished Sensor Mast the hexes within 3; so on a fresh founding the outer ring of the map stays fogged. Scouting reveals more. A revealed hex never fogs again.

**Improvements.** Built by colonists, for Alloys and time, on a held hex or on a revealed hex next to held land.

| Improvement | Where | Cost | Crew | Effect when working | Signature |
| --- | --- | --- | --- | --- | --- |
| Farm | Grassland, river, coast | 80 A | 2 | Rations +30 | 0 |
| Mine | Canyon, mountains, badlands | 120 A | 2 | Alloys +30 | +2 |
| Dig Site | Ruin | 100 A | 2 | Data +15 and a chance of Precursor salvage | 0 |
| Turret Nest | Any | 150 A | 2 | Garrison +3; fires in defense battles | +1 |
| Habitat | Any, next to a settlement's centre | 150 A | None | Housing +6 | +1 |
| Road | Any | 20 A | None | Squad travel ×2; links settlements so they share a stockpile | 0 |
| Landing Pad | Any | 200 A | None | Dropships land here; squad travel from the ship −50% to this region; shuttle interception −5% | +1 |
| Sensor Mast | Mountains | 120 A | None | Reveals hexes within 3; counterattack warning +20 min | +1 |
| Wall | Edge of held land | 60 A | None | Garrison +2; cover in defense battles | 0 |
| Dampener Pylon | Any | 250 A + 20 S | None | Signature −2 in this hex and its 6 neighbours (Act II) | −2 |

Signature only counts from Act II (see The Signal and the Aegis Alert).

**Aegis nodes.** Precursor sites that the Aegis holds. Capturing one needs a Capture mission with an Engineer in the squad, and it is the main source of precursor technology. A captured node is held land and needs no crew.

| Node | When held | Signature | Footprint |
| --- | --- | --- | --- |
| Power relay | Power +60 to the *Ember* via a beamed link, and to the settlement | +1 | +3 |
| Sensor dampener | Signature −4 in this hex and its 6 neighbours | −4 | +3 |
| Fabrication vault | Precursor salvage +10 per hour; a blueprint on capture | +3 | +4 |
| Uplink | Silences the Vigil over this region (see Ship defense: vault incidents) | 0 | +5 |
| Ruin | A one-time lore file and Data; then a Dig Site can be built | 0 | 0 |

**Aegis structures.** Enemy sites that the player destroys rather than captures.

- **Foundries** build one Aegis unit every 6 hours (faster at high Alert) and project an **Aegis zone** 2 hexes around them, where counterattacks are stronger and nothing can be built or founded. Sabotage destroys them.
- **Pylons** extend a zone by 1 hex and are guarded by a small pod.
- **Strongholds** are fortified Aegis garrisons on key hexes. An Assault clears them, and the cleared hex can then be built on like any other.

**Garrisons and the edge.** Every held hex has a **garrison** value from soldiers stationed there, crewed Turret Nests, Walls and its settlement. The Aegis counterattacks the hex whose garrison is weakest against its local pressure (nearby Foundries, Castellans and the Alert level). An unanswered counterattack turns the hex Contested; losing it removes its improvement, and losing a settlement centre sends its colonists back to the ship. Spreading wide gives yields and Footprint but thins the line. That is when Cinders save the day: they drop from the *Ember* into any threatened hex not under a Vigil, turning overextension into a dramatic save. From Act II a drop is loud and adds a Signature spike.

**Missions** are launched from a hex; their rules are in Squad deployment and mission resolution.

| Mission | Duration | Risk | Reward |
| --- | --- | --- | --- |
| Scout | 5 to 30 min | Low | Reveals hexes, their terrain, nodes and garrisons; full intel on the target hex for 24 hours; small Data |
| Gather | 30 min to 4 h | Medium | Alloys, salvage, Rations from outside held land |
| Kindling recovery | 1 to 2 h | Medium | A located Kindling wreck: its survivors, its black box and its cargo (see The Kindlings: the lost wing) |
| Capture | Tactical battle or 1 to 4 h auto | High | Takes an Aegis node intact; needs an Engineer |
| Sabotage | Tactical battle or 1 to 3 h auto | High | Destroys a Foundry, pylon or Castellan |
| Assault | Tactical battle or 2 to 6 h auto | Very high | Clears a stronghold |
| Defense | Triggered | Forced | Holds a hex or settlement against a counterattack |

**Squads.** Four or five soldiers picked from the roster, plus one vehicle or drone. The six classes and the two elite trooper types are set out under Military structure, classes and customization.

**Tactical battle (optional, hand-played).** A large generated map, about 56 by 56 tiles or more (see Procedural battle maps), for the hex's biome. Any mission can be auto-resolved instead.

**Scouting matters.** Intel is a boost to the odds. A scouted hex gives auto-resolve up to +20% success, and in hand play the same intel marks pods and objectives on the map. A well-scouted assault is much safer than a blind one (see Auto-resolve and manual play).

**Taking and holding land.** After a capture, the node's hex is *Contested* for a countdown. Station a garrison on it, or finish a Turret Nest or Wall next to it, or the Aegis retakes it.

**The board's look.** A holographic UTSC war table: the terrain in the restrained map palette, held land outlined in clean blue, Aegis zones in violet, Signature (from Act II) as a soft pulse around loud hexes, fog as dark static. Settlements and improvements appear as small models on the table, Civilization-style, and squads move across it as markers. Kindling beacons show as dashed amber circles until a wreck is found, then as an amber wreck marker with its number.

## The shuttle run: between the *Ember* and Eden

The shuttle is the lifeline between the vault and the board. Every 3 hours it flies a **run**:

- **Down:** colonists, settler teams and supplies the player has queued.
- **Up:** each settlement's stockpile, less its 6-hour Rations reserve.

Every run has to cross Eden's orbit, which the Aegis still guards.

**Interception.** Each run rolls once against the Aegis's orbital defense drones, swarms launched from the Vigils. It is luck-based, but the odds are shown on the shuttle strip before every run and the player can shift them.

| Factor | Interception chance |
| --- | --- |
| Base, by Aegis Alert | 5% / 10% / 15% / 20% / 25% at tiers 1 to 5 |
| The run's landing region is under an active Vigil | +15% |
| The run lands at a Landing Pad | −5% |
| The run carries colonists or a settler team | +5% (the Aegis reads a bigger signal) |
| The run flies while the *Ember* runs dark (Act III) | −10% |
| Kindling black boxes studied (swarm study) | −1% for every 3 recovered, up to −4% |
| The run order | See below |
| Transport upgrades | See below |

The chance never goes below 2% or above 60%. The roll is seeded from the campaign seed and the run's minute, so a run resolves the same way whether it is simulated live, offline or on the server.

**Run orders.** Before each run, while online, the player may pick one run order: a one-tap choice on the shuttle strip, with its cost shown. It applies to the next run only, is paid when the run takes off, and then resets to Standard. A run that takes off while the player is offline flies Standard and costs nothing.

| Order | Interception | Cost | Other effect |
| --- | --- | --- | --- |
| Standard | 0 | None | None |
| Burn hard | −5% | 30 Alloys of fuel | None |
| Chaff screen | −10% | 20 Alloys | The next run is +5% (the drones learn the trick) |
| Covering fire | −8% | Needs a staffed Point Defense room | That room is offline for 30 minutes and stops no incidents |

**What an interception does.** If the roll hits, the shuttle's defense decides the outcome. Each upgrade shifts the odds one step toward Evaded.

| Outcome | Base odds | Effect |
| --- | --- | --- |
| Evaded | 40% | The drones are shaken off; the run arrives on time |
| Damaged | 45% | 25 to 50% of the cargo is lost; the shuttle needs 1 hour of repair, so the next run is late |
| Shot down | 15% | The cargo is lost and the shuttle is destroyed; a new shuttle costs 300 Alloys and 6 hours (with under 300 Alloys, a salvage rebuild costs 100 Alloys and 12 hours; in the story it is also offered while nothing is mining Alloys and the full price would leave less than a Mine costs). Colonists aboard are injured and recover in the Medbay; online, each also has a 10% chance to die |

**Offline runs.** Runs fly whether or not the player is online, and carry cargo and people alike. People are never killed offline: a run shot down while the player is offline injures everyone aboard instead, and the report says so.

**Transport upgrades.** Bought in the Shuttle Bay with Alloys. The later ones need research.

| Upgrade | Cost | Effect | Unlock |
| --- | --- | --- | --- |
| Armor plating | 200 A | Shot down becomes Damaged once per run | Start |
| Countermeasure pods | 250 A | Interception chance −5%; one step toward Evaded | Act I |
| Tail turret | 400 A | The shuttle's own point-defense gun: one step toward Evaded; a downed drone gives 5 Precursor salvage | Doctrine: Ballistics I |
| Escort drone | 300 A + 20 S | Interception chance −5%; Damaged keeps all cargo | Precursor Engineering: Drone Hijack |
| Baffled hull | 500 A + 30 S | Interception chance −10%; the run adds no Signature | Signals: Emission Discipline |
| Second shuttle | 600 A | Runs every 90 minutes instead of 3 hours; each shuttle rolls separately | Life Sciences: Settler Charter |

**Shutting the door.** Capturing a region's Uplink silences its Vigil, which removes the +15% for that region. Uplink Override research goes further: the turned Vigil escorts your shuttles (−10%), so taking the sky back over the settlements is a long-term goal.

## The Kindlings: the lost wing

The **Kindlings** are the *Ember*'s swarm craft: sixteen small frigates, each fully crewed and able to fight alone, built to screen the flagship in numbers. In the prologue they are launched against the Aegis patrols waiting over Eden, and most are shot down and scattered across the planet. Finding them and bringing their crews home is one of the game's spines: a reason to scout into the fog from the first hour, a stream of named people, salvage and Data, and a promise kept one number at a time. The fallen Kindlings are never flown again: after the ambush they exist only as crash sites and the people, records and cargo inside them, and no wreck is recovered as a craft. The wing is not rebuilt either: only K-01 and K-02, which made it back to the hangar, can be made to fly again (see Two Kindlings, never sixteen).

**The wing.** Sixteen Kindlings, numbered **K-01 to K-16**, stand in the *Ember*'s four forward hangars, four in each. Each is a small warship, not a fighter: a hull of about 300 crew (flight deck, gunnery, engineering, a Marine section and a medical bay), able to fight alone. The number is stencilled large on its nose and tail, and each also carries a name in the UTSC's old tradition of naming ships for a vow or a memory:

| No. | Name | No. | Name |
| --- | --- | --- | --- |
| K-01 | *Hope Beyond Ash* | K-09 | *Voice in the Static* |
| K-02 | *Song of Distant Shores* | K-10 | *Mercy at the Edge* |
| K-03 | *Grace Under Fire* | K-11 | *Heart of the Storm* |
| K-04 | *Still Waters Rising* | K-12 | *Shepherd of Lost Stars* |
| K-05 | *Promise Kept* | K-13 | *Iron Lullaby* |
| K-06 | *Quiet Valor* | K-14 | *Morning After Ruin* |
| K-07 | *Last Light Home* | K-15 | *Second Sunrise* |
| K-08 | *Patience of Stone* | K-16 | *Silence Before the Dawn* |

**Crews from the sleepers.** The Kindlings fly with crews woken from the *Ember*'s cold sleep for the run: 16 × 300 = **4,800 people** of the 40,000. The *Ember* holds about 35,200 sleepers after the launch. Each Kindling has a **named command crew** with portraits and a history, generated from the campaign seed like any colonist (story crews excepted): its **captain**, its **pilot** (a UTSC flight officer), and a **flight engineer** and **gunnery chief**. The other ~296 are a headcount, not individuals: the game counts them (survivors, lost, taken) and they are the people the log brings home.

**Where they fell.** The ambush decides every Kindling's place and fate, from the seed, by this recipe:

| Kindlings | Where | Heard | Act |
| --- | --- | --- | --- |
| 2 (K-01, K-02) | Made the hangar as wrecks; their crews are among the 20 awake at the start | Aboard | Prologue |
| 5, including K-03 | Ashfall Canyon | From the start: the crew watched them fall | I |
| 4 | Silverrun Basin | When Wren starts listening, in chapter 5 | II |
| 4, including K-12 | The Glass Flats | When Wren starts listening, in chapter 5 | II |
| 1 (K-16) | The Shardspine Mountains | Silent until Act III (chapter 12) | III |

Each wreck lies on a land hex of its region that is not a feature, node or ruin, at least 3 hexes from the Landfall hex (so each starts in fog, outside the ring the Landfall Base clears) and 2 from another wreck. A wreck may lie inside an Aegis zone: nothing is built there, so it is legal, only harder. K-03 is always Ashfall's nearest, so the first scout reaches it. Which other numbers fall where is seeded.

**Fates, fixed at the ambush.** Who survived the crash is decided by the seed when the Kindlings fall, before the clock starts, and nothing the player does or fails to do changes it. The player learns each fate when a squad reaches the wreck.

The losses are heavy. The Kindlings went down under fire, and many crews died before they reached the ground.

- **Survivors:** a wreck that kept its crew has **20 to 45%** of its 300 alive (60 to 135 people), with at least two of its four named officers among them, the pilot more often than not. Its pilot survives at least 2 times in 3.
- **Lost:** exactly **four** crews died in the crash, none alive at the wreck: one in Ashfall, one in Silverrun, two in the Glass Flats. (Their escape pods may still hold a few; see Escape pods.)
- **Escaped:** before each Kindling hit the ground, part of its crew ejected; **5 to 15%** of each crew are in escape pods scattered near its wreck (see below).
- **Taken:** exactly two crews were found by the Aegis first and taken alive: K-12 in the Glass Flats (the story's) and one seeded crew in Silverrun Basin. *The Aegis does not kill what has gone quiet; it collects it.* A taken crew (35 to 50% of its 300, every named officer among them) waits alive in stasis at an Aegis site of their region (a Foundry or a stronghold), for as long as it takes.

**What each carries**

- **The command crew:** the surviving named officers come aboard as awake colonists, whatever the beds (the no-bed morale penalty applies until there are some). Pilots come home with Command 6 to 8 and a **flight rating** of 1 to 3 (see Pilots); flight engineers with Engineering 6 to 8; gunnery chiefs with Combat 6 to 8 (natural recruits); captains with Command 7 to 9 (strong Bridge crew). Each keeps their Kindling's number and name in their history, and the Memorial Wall names it if they fall later.
- **The survivors:** the headcount comes home and goes back into cold sleep, which costs nothing and is quick; in return, every **50** survivors home grant one **free wake** of 5 colonists (no Cryo-stock), banked on the Cryo Bay until the player uses it. A clean recovery of a well-kept wreck is worth one to three free wakes; the whole wing's survivors, about 22 to 30.
- **The black box:** always recoverable. +30 Data, the last minute of the ambush as a Codex entry, and progress on the **swarm study**: the boxes recorded how the Vigils' swarms hunt, so every 3 recovered lower shuttle interception by 1 point, up to 4 (12 boxes). What the Kindlings died learning keeps the shuttle alive.
- **The hull:** stripping the wreck gives 60 Alloys.
- **The load:** one per Kindling, seeded, and known once the wreck is located (its beacon reports it).

| Load | Share | Reward |
| --- | --- | --- |
| Spares | 30% | +100 Alloys |
| Rations | 25% | +150 Rations |
| Medical | 20% | +10 Cryo-stock (cold-sleep cartridges), and the survivors come home healthy whatever the wait |
| Survey | 25% | +40 Data and the descent scan: every hex within 2 of the wreck is revealed, which can locate another wreck |

- **Story wrecks:** **K-03** carries Sgt. Kestrel Hale and her crew (chapter 2's story recovery; Hale always survives). **K-07**, in Silverrun, carries a sealed UTSC courier case keyed to Commander Okafor-Reyes; Wren cannot open it, and an Act II event asks whether to hand it over unopened (Okafor-Reyes +5, Wren −5) or let Wren try (Wren +5, Okafor-Reyes −10). It is the first sign of the sealed orders. **K-12**'s taken crew are freed by Hale's first Cinder drop in chapter 7. **K-16**, the wing leader, carried an OAST team; its beacon is silent until Act III, when chapter 12 finds it in the Shardspine.

**States.** Every Kindling is always in one state, shown on its row of the Kindling log and on the board.

| State | Reached when | Shows |
| --- | --- | --- |
| Aboard | K-01 and K-02, from the prologue | Their crews' names; the hulls lie in the wrecked hangars forward |
| Missing | Down, beacon not heard | The pilot's name and "No signal" |
| Heard | Its beacon is heard (see the table above) | A **beacon fix** on the board: a dashed amber circle of radius 2 around a point within 1 hex of the wreck |
| Located | The wreck's hex is revealed, by any means | A wreck marker with its number; the load; the days since it was located; Launch recovery |
| Recovered | A Kindling recovery succeeds (or, for a taken crew, the site holding them is cleared) | Survivors home, the date, the box and the load |
| Lost | A recovery reaches a wreck whose crew died in the crash | The crew go on the Memorial Wall, "lost in the Eden ambush"; the same mission still brings home the box, hull and load |
| Taken | A recovery reaches a wreck whose crew the Aegis took | The box names the site that holds them; clearing it moves the Kindling to Recovered |

**Finding them.** A heard Kindling's beacon fix tells the player where to look, not where it is. A wreck is **located** the moment its hex is revealed, by anything that reveals: a Scout mission (the usual way, and the reason to send one into a fix), a finished Sensor Mast, the fog that held land clears, or another wreck's descent scan. Located is permanent.

**Kindling recovery missions.** Launched from a located wreck's hex like any mission (see Squad deployment), with no special class needed.

- **Time:** 1 to 2 hours on target on Auto, plus travel.
- **Garrison:** the Aegis's scavengers: one pod of the current Alert tier's forces, never a heavy (Motes and Pickets at tier 1, a Sentinel added at tier 2, a Lancer at tier 3), and a second pod if the wreck lies inside an Aegis zone. Scouting the hex gives its intel bonus as usual.
- **XP 40** (the old Rescue's), and a Detection spike of 0: a recovery is a quiet job.
- **Auto-resolve** rolls the usual outcomes, and **never harms a survivor**:

| Outcome | Survivors | Black box and hull | Load |
| --- | --- | --- | --- |
| Clean success, Success | All | Yes | Full |
| Hard success | All | Yes | Half |
| Partial success | All | Yes | None |
| Failure, retreat | None: the wreck stays Located, and its crew wait unharmed | No | No |

- **By hand** it is the Kindling recovery battle mission (see Procedural battle maps): the crash site sits at least 24 tiles' walk from the landing zone with a scavenger pod on it; the survivors are dug in at the wreck and follow the nearest soldier, as on Rescue; a soldier pulls the black box from the cockpit (1 AP); the cargo crate can be carried out for the load (it slows the carrier). Pulling the box kills the beacon with a last burst, which wakes every dormant pod, and a reinforcement wave lands every 4 turns (a Skiff from Act II). The squad wins when the box is out and every survivor has reached the extraction point. As with soldiers, only a hand-played recovery can lose a survivor.
- **Condition, not a death clock.** Survivors recovered within 3 days of their wreck being located come home healthy; after that they come home Wounded for 6 hours (a Medic in the squad, or a Medical load, heals them on the way). Nobody gets worse than Wounded and nobody dies waiting. The 3 days start only when the player finds the wreck, so the player chooses when the clock starts. Freed taken crews come home Wounded for 12 hours (stasis sickness).
- **Taken crews** are freed when the site holding them is cleared: a Sabotage of its Foundry or an Assault on its stronghold that ends in a success or hard success, on Auto or by hand (the hand-played battle adds a Rescue objective: the crew held at the site must reach the extraction point). A failed attempt leaves them as they were.

**Ties to the rest of the game**

- **Footprint and the Aegis Alert.** A crash site is never held land: recovering it adds no Footprint, so the Kindlings are the one push into the fog the Aegis does not count. Their garrisons follow the Alert. Survivors who enlist count like any soldier (+1 Footprint per 2).
- **The Signal (from Act II).** The same listening that hears the Pale hears the lost crews: Wren picks up Silverrun's and the Glass Flats' beacons when she starts listening in chapter 5. From then on, every located wreck not yet recovered adds +1 Signature (its beacon calling). From its log row Wren can order a located crew to go quiet (one tap, free): the Signature goes, the marker stays. In Act I, beacons count toward nothing, as with every source.
- **Research and salvage.** The boxes and survey loads are Data; hulls and spares are Alloys; medical loads are Cryo-stock. Recoveries are the Act I colony's best Data source outside the Labs.
- **Population.** Recoveries bring home about 40 named officers over Acts I and II and about 1,300 to 1,800 of the 4,800 who launched. The officers are people with a story; the headcount pays out as free wakes, so a recovery is worth Cryo-stock without ever being sold. The log keeps the count, and the ending reads it: how many of the 4,800 the commander brought home.

**Escape pods.** Pods came down all through the ambush: from the *Ember* where the Vigil's lances opened its hull (about 120 people in 12 pods), and from every Kindling as it fell (its 5 to 15%). They land as **pod clusters**, 2 to 4 within 3 hexes of their Kindling's wreck (the *Ember*'s 12 pods scatter around the Landfall region), each with 8 to 30 people and a 1 in 4 chance of a named specialist (a Medic, an Engineer or a Marine with a class).

- **Found by looking.** A pod's beacon is weak: no fix on the board. A cluster is found when its hex is revealed, or by the wreck's survey load, or by a recovered officer who saw it fall (each recovered wreck names one of its clusters).
- **Brought home on the way.** Any squad that finishes a mission on or next to a found cluster picks it up for free. Otherwise a **pod pickup** is a short mission (30 minutes on target on Auto, one light scavenger pod at most, no battle by hand needed but allowed on the Kindling recovery map type at a small size). Pods follow the same fairness: nobody in a pod dies waiting.
- **What they give.** Their survivors join the headcount (free wakes); a named specialist joins awake; one in three carries a small load (spares, rations or medical, half a wreck's).

**Pilots.** Recovered Kindling pilots are the only flight officers the *Ember* has left, and they make the shuttle and the guns better. A pilot has a **flight rating** of 1 to 3 (the story pilots 3).

- **Shuttle pilot.** The shuttle gains a crew slot for one pilot. A pilot at the stick lowers interception by **2 / 3 / 4 points** (rating 1 / 2 / 3), on top of the swarm study and Covering fire, and shortens the run by 10%. The pilot is aboard the shuttle while it flies, so a lost shuttle loses them (they go on the Memorial Wall).
- **Point Defense spotter.** One pilot posted in Point Defense raises its block chance by **5 points**: they know how the swarm flies.
- **Kindlings.** A repaired Kindling needs a pilot to fly (see below).
- Pilots can still staff any room like any colonist; these posts are where only they add something.

**Why she carried them (owner, 28 December).** The Kindlings are **frigates**. The *Ember* was built as a flagship with her own deployable fleet, the only escort she has, so that an ambush could not finish her. Nobody then knew that the Aegis existed or how strong it was, and that is why most of the wing was lost over Eden.

**What the craft look like (owner, 28 December).** Our own designs, in the manner of the ships the owner named; no outline, marking or name of theirs.

- **Kindling:** shape B of the two drawn, "side by side": a deep engine block with a stepped bridge, a narrower waist, and a bow split into two long prongs, near and far, with the long gun slung beneath.
- **Flint:** a sleek two-seat space fighter, long-nosed, with swept wings and twin engine booms, able to fly in air.
- **Lantern:** a stout troop and cargo lifter with a rear ramp, a high tail and swivelling engine pods. She is clearly smaller than a Kindling.
- **In flight** a Kindling keeps the scale she has in her Hangar. The wing leaves through the outer doors, holds station beside the *Ember* in ranks that overlap, and stays under the enemy window and the text. The view steps back to the whole ship for the launch. Seen from the rooms on a desktop, no more than three are drawn, behind the bridge tower and clear of each other, and one burning at a time; the weapon button has the count. On a phone none are drawn at the rooms. After the Fall a Kindling runs out of her Hangar's own opening and is next seen from behind the hull; she never crosses the rooms. **On a battle map** a wreck is a broken length of hull at the size of the people beside it, never a whole ship.

**Two Kindlings, never sixteen (owner, 26 December).** "The hangars the player may build may house a total of 2 kindlings for the whole Ember flagship's capacity, smaller fighter and carrier type crafts can also be housed in the extra hangars." The reason in the world: the *Ember* has neither the resources nor the facilities to rebuild her wing. Kindlings were built in Steadfast's yards; aboard there is a hangar floor, a crane and what the crew can take from wrecks. So the two that came home, **K-01 and K-02**, can be made to fly again, and no others. The fourteen on Eden give their people, their black boxes and their parts. This replaces the older plan to rebuild the whole wing.

- **Berths.** A Hangar has 2 / 4 / 6 berths by tier, and every working Hangar adds its own. A vehicle, drone or kit takes 1, a fighter 1, a carrier 2, a Kindling 4 (from the day its repair begins). However many Hangars there are, the ship never holds more than two Kindlings. A Hangar that is down or without Power takes nothing away: new craft wait until there is room again.
- **Posts.** A craft stands on one post at a time and changes it in the Hangar's sheet: *Escort* (with the shuttle), *Watch* (over the *Ember*), *Cargo* (carriers only), *Squads* (carriers only) or *Stood down*.
- **Kindling (K-01, K-02).** Repaired, not built: the research node **Kindling Refit** (it was Kindling Foundry; Precursor Engineering tier 3), a Hangar of tier 2, 1,500 Alloys, 300 Data and 3 days each (no Precursor salvage: a Kindling is a human machine), one at a time, plus a recovered pilot and a crew of 300 woken from cold sleep (50 Cryo-stock, or 6 banked free wakes). One assigned to the shuttle's run lowers interception by a further 6 points; one on station over the *Ember* stops a Skiff half the time before Point Defense rolls. One lost in flight is lost for good: its crew comes home by pod, and nobody can build another.
- **Flints (fighters, working name).** Small two-seat craft the Fabricator builds once a Hangar stands: 300 Alloys, 10 Precursor salvage, 2 hours. They do a smaller share of the Kindlings' work. On Escort each takes 1 point off interception, three at most counted. On Watch each stops a Skiff one time in ten before Point Defense rolls, three at most counted. (They are not called Sparks: that is the augmented soldiers' name.)
- **Lanterns (carriers, working name).** Unarmed lifters, built the same way: 500 Alloys, 20 Precursor salvage, 3 hours. On Cargo each lets a run carry 20% more of every resource, two at most counted. On Squads one shortens a squad's ground travel by 10%, on top of the Mule.
- **What it costs to fly them.** When a run is damaged, one escort comes back damaged and is 90 minutes in repair. When a run is lost, one escort is lost with it, a Flint before a Kindling. A Kindling on Escort or Watch adds 2 Signature; the small craft add none.
- **When.** The Hangar's new size comes with the 24 by 7 ship (below). The craft and their rules are a slice of their own after it (K8); their numbers are settled there with the balance harness.

**The Kindling log.** A tab on the Ship status sheet (tap the Bridge), also opened by tapping a wreck marker or a beacon fix on the board. It lists K-01 to K-16 in order: the number, the pilot's portrait and name, the region, the state, the load once known, the days since located, and the survivors home. A header reads "Home: *n* of 4,800 · officers *m* of 64" and the swarm study's interception bonus; each row also shows its pods (found / home). Rows show the number and the name (*K-03 Grace Under Fire*). Each row's actions follow the one grammar: Show on the board, Launch recovery (which opens the briefing on the wreck's hex), and from Act II Go quiet. The log is the game's longest collection: the last number home closes it.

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

**Roster and squads.** Soldiers are drawn from the one population: enlisting a colonist takes them off the crew lists and onto the roster, and a soldier can be stood down to crew again (keeping their rank for a later return). The roster is deeper than any one squad (8 at the start, up to 40 with Barracks upgrades), and each deployment picks 4 or 5 of them. Fatigue, injury and specialization mean the whole roster gets used. Soldiers aboard live in the Barracks and can be dragged into an incident like any crew; soldiers stationed as garrisons on Eden or out on a mission are away from the ship.

**Elite troopers.** Two special programs unlock through the story and research.

- **Cinders (Orbital Assault Sabotage Troopers, OAST).** Rapid orbital-drop shock infantry, launched in pods from the *Ember*'s Drop Bay. They burn through the atmosphere like falling embers, hence the name.
  - They can drop into any hex not covered by an Aegis Vigil, for a flanking strike, a sabotage raid deep behind Aegis lines, or an emergency defense of a hex under attack.
  - They ignore travel time and supply lines, but arrive with limited ammo and no extraction, and every drop adds a Signature spike (counted from Act II, when Cinders arrive).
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

Players run missions from the Eden board, or from the **Bridge**, which opens it: tap a hex, pick a mission, build a squad, set orders, choose Manual or Auto, and launch. The squad then travels across the board, taking time set by distance and terrain, fights and returns in real time.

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
| Morale | Low morale raises retreat and panic chance | Mess hall, leave, victories |
| Vehicle repair | Damaged support units reduce options | Hangar |

**Orders and doctrine.** Before launch, choose one stance:

- **Cautious:** slower, lower risk, smaller rewards.
- **Standard:** balanced.
- **Aggressive:** faster, higher risk, bonus loot.
- **Silent** (from Act II): avoids notice, adds no Signature spike, suited to scouting, Kindling recoveries and capturing dampeners.
- **Overwhelming force** (from Act II): big Signature spike, big reward, higher chance of success.

Silent and Overwhelming force trade against Signature, so they arrive with the Signal in Act II.

**Resolution.** Auto-resolve weighs the squad's strength against the garrison, with modifiers for intel, doctrine and the Aegis Alert, and rolls one of three outcomes: a success (with casualties banded by how wide the margin was), a partial success, or a failure with retreat. The formula is in Auto-resolve and manual play.

Players can **play any mission by hand** as a tactical battle instead, which usually beats the auto-resolve odds if they play well.

**Mid-mission events.** About one in three missions sends a decision to the player while the squad is out: an ambush on the road, a stranded civilian, an unexpected cache, or a Castellan waking. The player has a few minutes to respond, and if they do not, the squad uses its leader's judgment. These make the push notification worth opening.

**Support options**

- **Orbital strike:** the *Ember* fires once, spending one Charge from the Weapons Deck and adding a Signature spike. In auto-resolve it adds +10% success.
- **Cinder reinforcements:** drop extra troops into a failing battle (not under an active Aegis Vigil). In auto-resolve, +10% success.
- **Extraction:** pull out a doomed squad, abandoning loot.
- **Medevac:** recover the wounded; in auto-resolve, a failure loses no one to death.

**Mission modifiers.** Every mission rolls one or two of: *Night* (reduced vision, stealth bonus), *Storm* (no air support, slower travel), *Elite presence* (a Castellan buffs the garrison), *Timed* (a countdown for a bonus), *Hostages*, *Contested* (another squad's rival claim), *Ambush site*, or *Precursor relic* (extra salvage with a risk). This makes the same sector feel different on each visit.

**Signal link (from Act II).** Every deployment adds a small Signature spike, scaled by size, doctrine and support used. Silent missions add none, so scouting, Kindling recoveries and dampener captures can be done safely, while Overwhelming force plus orbital strikes and Cinder drops should be saved for moments that matter.

**Timers and F2P.** Mission timers, healing and fatigue can be shortened with Cryo-stock or an opt-in ad, but never skipped entirely, and nothing that affects combat strength is for sale.

## Tactical battle rules

Hand-played battles are turn-based squad fights on a grid, built to finish in about 10 to 20 minutes and to pause and save at any turn, so a phone player can play one in several short sittings.

**The battlefield**

- Maps are large and unexplored: about 56 by 56 (skirmish) to about 64 by 64 (assault and set-piece), in the spirit of XCOM's large urban and wilderness maps, often with several areas joined by chokepoints. Pods sit 12 to 20 tiles apart, so the squad spends a few turns travelling and scouting between fights and each fight has room to spread out. The squad starts in a small cleared landing zone and everything else is under fog of war.
- **Exploration.** The player does not know the layout, the objective's exact position or where the enemy is. The squad pushes into the fog, clearing ground area by area, and runs into pods it did not know were there. Explored ground stays revealed but dimmed; only what the squad can see right now shows live enemies.
- Pods are placed out of sight of the landing zone and spread across the map (typically 5 to 8 on a skirmish map), some guarding objectives, some patrolling, some dormant until a noise or a seen soldier wakes them. Without intel, their number and composition are never shown before contact. With partial intel the objective and the number of pods are marked from turn 1; with full intel every pod's position and make-up and every objective are marked (see Auto-resolve and manual play).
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
| Rescue | Captive colonists | The captives reach the extraction point alive | Captives follow the nearest soldier. Used for taken Kindling crews at the Aegis site that holds them, and for chapter 8's survey team |
| Kindling recovery | A crash site: a new landmark parcel (the wreck in its scorched furrow), at least 24 tiles' walk from the landing zone, with a scavenger pod on it | The black box is pulled from the cockpit (1 AP) and every survivor reaches the extraction point; the cargo crate is optional and carried as on Recover | Survivors (0 to 4) wait dug in at the wreck and follow the nearest soldier. Pulling the box wakes every dormant pod, and a reinforcement wave lands every 4 turns. A Lost crew's wreck has no survivors to bring out |
| Sabotage | A Aegis pylon or factory core | It is destroyed (explosives or damage) | Destroying it wakes nearby groups |
| Capture node | A precursor node console | An Engineer hacks the console (2 turns of Interact) while the squad holds the area | The hack can be interrupted; holding wins the node intact |
| Defend | A defend point near the centre | Hold it for a set number of turns | Waves arrive from the edges |

The first build ships Eliminate and Hack relay. Capture node comes with missions in M3c, Kindling recovery with M4j, Sabotage and Rescue with M4e; the others are added later on the same framework. Maps stay large (about 56 by 56 and up) for every mission type: the board's missions do not shrink them.

## Auto-resolve and manual play

Every mission can be fought by hand or auto-resolved. Auto-resolve is quick and fair; a well-played manual battle pays a little more, so hand play is rewarded but never required. Hand-played battles keep the large generated maps (about 56 by 56 and up).

**Choosing a mode.** At launch the player picks Manual or Auto. A manual squad travels the board in real time; on contact the player gets a "Squad in contact" notification. The battle waits up to 60 minutes for the player to open it (`openBattle`). If nobody does, the squad fights it on its own: it goes to work on Cautious and resolves like an auto mission that started at contact, so waiting is never faster than auto and never pays a hand-played reward. Once opened, it is the one thing in the game that pauses (see Cohesion): the mission waits until the battle ends, and it saves after every action, so leaving mid-turn resumes exactly where the battle stood and a turn cannot be replayed for a better roll. A result can be filed at once when the battle ends: the colony holds it until the battle has been open 5 minutes and then applies it, so a quick win is never lost. An opened battle left alone for 24 hours auto-resolves on Cautious, with no deaths, so a squad cannot be parked forever. An auto mission can be taken over when a mid-mission event offers **Take Command**.

**Battles by hand: the field a squad meets.** A garrison is what holds a place; a squad that takes command strikes while part of it is away. Only a share of the garrison's strength is on the map, by the kind of mission: Scout 72%, Gather 45%, Capture 36%, Sabotage 31.5%, Assault 22.5%, a counterattack (defense) 75%, Kel-Vas's escort 35%, any other story mission 65% whatever its kind (a story garrison is smaller than a hex's; by hand, unscouted, 22 to 24 fights each at 60 to 70%: the pod 96%, the lander 87%, Sentinel Line 77%, the Dampener node 67%, the first Uplink 63%, the survey team 75%; Cinderfall and the probe wreck were not measured). Act I has its own where one share cannot serve both acts: Gather 55%, and its counterattack comes whole. Units are taken from the strongest pods first, the strongest unit first; a boss is never taken. An Elite presence's Castellan is always met: its value comes out of the share of the rest (never below 40% of the plain share), it is added after the cut, and in a battle under command it hits for 3 to 5, a Sentinel's blow, not 6 to 9. The aim: an Elite fight is harder than a plain one, by about 15 points at most. A hand-played battle against a scouted target is thinner still: 90% of the share with partial intel, 80% with full (a counterattack is not scouted). Calls, Kindling recoveries, pod pickups, the Plough and the Long Convoy are fought as written. Auto-resolve weighs the whole garrison. The numbers are `HAND_FIELD`, `HAND_FIELD_ACT_ONE`, `HAND_FIELD_ELITE` and `HAND_FIELD_INTEL` in `src/data/missions/balance.ts`; the briefing says so under the garrison. The aim by hand, for a squad of five of the act's strength: 55 to 80% on an ordinary mission where Auto offers 85% or more, an Assault about in line with Auto (never under 15% in Act I), Kel-Vas 45 to 65% with the squad the Act I player brings and 65 to 85% well prepared.

**Intel.** Scouting is a boost to the odds, in both modes. By hand it also thins the field (above).

| Intel | How it is earned | Auto-resolve | Hand play |
| --- | --- | --- | --- |
| None | The hex has never been scouted | +0% success | Nothing marked; pods found by contact |
| Partial | The hex was seen by a Scout mission more than 24 hours ago, or lies within 3 of a finished Sensor Mast | +10% success | The objective and the number of pods are marked |
| Full | A Scout mission on the hex finished in the last 24 hours | +20% success | Every pod's position and make-up and every objective are marked |

**The formula**

- **Soldier strength** = class base (Rifleman 20, Marksman 20, Heavy 24, Engineer 16, Medic 16, Scout 18) + 10 × rank level (Recruit 1 to Captain 6) + 8 × weapon mark + 8 × armor mark. A wounded soldier counts half.
- **Squad strength (S)** = total soldier strength + support unit strength (drone or turret kit 10, Mule 20, Bulldog 30, Walker suit 35, Ironclad 50).
- **Garrison (G)** = the sum of the garrison's unit values (Mote 8, Picket 10, Lancer 18, Sentinel 20, Stalker 22, Skiff 35, Bulwark pair 40, Castellan 45, Breaker 50) × mission modifiers (Night +10%, Storm +10%, Elite presence +25%, Hostages +15%).
- **Margin (M)** = S ÷ G.
- **Success chance (P)** = 50% + 100 × (M − 1), then + intel (0 / 10 / 20%) + doctrine + support − 5% per Aegis Alert tier above 1. P is kept between 5% and 95%. The briefing shows P as a green (70% or more), amber (40 to 69%) or red (under 40%) odds bar, with every modifier listed.

| Doctrine | Success | Other |
| --- | --- | --- |
| Cautious | +10% | Loot −25%, duration +50% |
| Standard | 0 | None |
| Aggressive | −5% | Loot +25%, duration −25% |
| Silent (Act II) | 0 | No Signature spike; a 20% chance of being noticed, which makes it Standard |
| Overwhelming force (Act II) | +15% | Triple Signature spike |

**Outcomes.** One seeded roll from 1 to 100 is compared with P. The margin is how far the roll fell under P.

| Outcome | Roll | Rewards | Each soldier: injury / death |
| --- | --- | --- | --- |
| Clean success | 40 or more under P | Full | 0% / 0% |
| Success | 20 to 39 under P | Full | 15% / 0% |
| Hard success | 0 to 19 under P | Full | 35% / 5% |
| Partial success | 1 to 15 over P | Half loot. Scout and Gather meet their objective at half; Capture, Sabotage and Assault do not, but the hex gains full intel | 40% / 5% |
| Failure, retreat | 16 or more over P | None; the squad falls back and the hex is unchanged | 50% / 12% |

A Medic in the squad halves the death chance, and each armor mark lowers it by 1 more point. In Story mode, deaths become severe injuries. Injured soldiers recover in the Medbay.

**Expected bands.** A simulation test rolls each case many thousand times and checks the success rate (clean, success and hard success together) stays within 3 points of these targets:

| Case | Success |
| --- | --- |
| M 1.0, no intel, Standard, Alert 1 | 50% |
| M 1.0, full intel | 70% |
| M 0.8, partial intel, Cautious | 50% |
| M 1.3, full intel, Alert 2 | 95% (capped) |
| M 0.6, no intel, Alert 3 | 5% (floor) |

**Manual versus auto rewards**

- Manual: full loot and full XP, and kills go on the soldier's service record. The doctrine's loot factor applies to auto results only.
- Auto: 90% loot and 80% XP.
- **Auto-resolve never kills.** It runs the same offline and online, and the offline promise is that nobody dies to something they could not answer, so a soldier who would have died is injured instead (the draws are the same either way, so the rolls never change). Only a hand-played battle can lose a soldier.
- **There is no squad-leader rank rule in M3.** Any four or five soldiers can be sent; the Corporal's aura and the Sergeant's leadership perks come with the class and ability work (M4).
- **A target already held at resolution pays nothing.** A Gather, Capture or Assault whose hex became held land while the squad was on its way gives no loot or capture bonus, and the report says why.

**What the server trusts from a hand-played battle (single-player, so proportionate).** XP is computed by the server: the mission's XP by outcome plus 10 per kill, whatever the client sends. The squad's kills are capped by the garrison's unit count, stored on the mission at contact. A report is accepted only for an opened battle (`openBattle` moves the mission to `in_battle` and stores the minute), at any minute from the opening: it is validated at once (the seed, the squad, the kill cap, the 24-hour cap), and one filed less than 5 minutes after the opening is held on the mission as its `pendingResult` and applied by the simulation at that fifth minute, so a battle won quickly is never lost and never pays out early. A report that arrives later applies at once, and one that arrives after the 24-hour cap finds the mission already auto-resolved and is refused. Action minutes are clamped to the stored colony minute, so a report cannot be backdated before a stored open. The client keeps a finished battle's result queued (and in the battle's save, so another device can file it) until the server has acknowledged the report and the colony holds it, and sends it again if the server did not take it. Auto-resolve rolls are seeded by the colony seed and the mission id only, not the launch minute, so waiting for a better minute cannot reroll a result; a server-only salt joins the seed when leaderboards arrive (M7). The server also replays the battle (below). Storing the log's hash still waits for leaderboards (M5 or M7).

*Hand-played battles checked, as built.* `openBattle` keeps the battle's setup on the mission or counterattack (`src/shared/missions/setup.ts`), so later changes to the colony cannot change the battle being replayed. The client sends its action log and a fingerprint of the battle's end with the result; the server replays the log on the kept setup with the shared engine and takes the result from the replay (`src/shared/missions/verify.ts`). The log is never stored. It is limited to 1,500 actions and 100 KB (a long battle is about 600 and 30 KB), and one request replays at most 1,800 actions, so that it stays inside an edge function's CPU time. One request replays for at most 0.9 s (`MAX_REPLAY_MS`); a report it has no time left to check is taken as unproven too, so a long battle can never stop a save from syncing.

- **Proven** (the replay ends where the client says): the replay's result is used. A claim that differs is overruled.
- **Not proven** (no log, too long, a battle opened before this, or a replay that disagrees): the result is taken as claimed and pays no Cryo-stock, and the reply and the server's log say why. An honest player keeps a won battle; a cheat gains nothing by breaking the log. A cheat can still claim a result without a log for everything but Cryo-stock, as before.
- The client and the server must build the same map from the same seed, so map content is listed by name, never taken from a module's export order (tools order it differently). The test suite had been building other maps than the game did; it now builds the game's.
- A log is proof that the battle could be played so, not that a person played it so: the engine is seeded, so a modified client could search for a winning line.
- The prologue's live-fire range is not replayed: it pays nothing.
- Set-piece and boss missions are manual by default. Story mode lets them auto-resolve at half rewards.

**After-action report.** Both modes end with a short report: outcome, loot, XP, a kill feed, the squad's MVP, and one line naming the moment that decided the fight (for example, *Hale's overwatch shot saved Ortiz*). Auto battles generate this line from their rolls, so every fight leaves a story.

## Enemy roster

The ground war has 9 Aegis units, 4 Pale units and 5 bosses. Stats are listed as health / shield / armor. The ships and platforms overhead are fought as vault incidents; they are in Ship defense: vault incidents. In the code, Aegis units keep the internal faction id `vael` and their first-draft unit ids (`warden`, `skitter` and so on), so the art and data files do not need renaming; only the shown names change.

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

**Escalation.** Each enemy escalates by its own meter. The Aegis Alert sets which Aegis units garrison and counterattack (see The Signal and the Aegis Alert). Detection, from Act II, sets what the Pale send (see the same section and Ship defense: vault incidents).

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
| Kel-Vas, Sentinel Prime | I | A 12-point overshield (kinetic fire does half damage to it, energy and explosives full). At half health it cloaks and calls in 6 Motes (4 against a squad under command, where its attack is 2 to 4, not 4 to 6). |
| The Plough, a Breaker | II | Three legs and a core. Destroy two legs to bring the core down; it erases cover each turn. |
| The Triad, a Castellan cell | III | Three linked Castellans; each one destroyed makes the rest stronger. They counter your most-used tactic from earlier battles, such as smoke against heavy overwatch. |
| The High Vigil, the Aegis's orbital citadel | IV | A hand-played battle against its anchor pylons, linked to the vault: after each battle turn the High Vigil fires one lance per standing pylon into the *Ember*, resolved as incidents by the crew in the struck rooms. Each pylon destroyed silences one lance; the last one brings the citadel down. |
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

Each weapon has three marks. Mk II adds +2 aim and Mk III +4 aim in battle (M4b retune: see M4 numbers, Soldiers), and they need Ballistics I and II.

**Attachments** (Armory, 1 to 3 slots): Scope (+3 aim), Extended magazine (+1 ammo), Stock (+4 crit), Laser sight (+1 aim, +3 crit), Suppressor (halves Silent-mission detection chance, −1 damage).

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
| Mule light vehicle | Act II | HP 20, armor 1, gun 3–5 | Squad travel +20%; carries 2 soldiers across the grid |
| Bulldog APC | Act II | HP 35, armor 3 | Mobile full cover; soldiers inside can be revived |
| Walker suit | Act III | HP 30, armor 3, HMG and rockets | One-pilot exosuit for a Heavy or Engineer |
| Ironclad tank | Act IV | HP 50, armor 5, cannon 8–12 area | Breaks strongholds; slow |

**Crafting**

- Weapons, gadgets, drones and turret kits come from the Fabricator; armor from the Foundry; vehicles from the Hangar.
- Mk I costs 50–150 A. Mk II costs 3 times that plus 10 S. Mk III costs 8 times that plus 40 S. Crafting takes 10 minutes to 4 hours.
- Blueprints unlock through research.
- Gear sits in a shared armory. It is only lost when a soldier dies in a failed mission, and a Recovery mission can bring it back.

**Unique items.** No random rarity and no loot boxes. Instead there are **Relics**, named precursor artifacts from bosses and Precursor relic missions with one special effect each, and **Legacy weapons**: a fallen hero's weapon passed to a new soldier, carrying the hero's name and +5 aim.

**Cosmetics.** Paint schemes, helmet variants, emblems and colony decor are earned in play, and some are sold in the store. They never change stats.

## The Signal and the Aegis Alert

Two enemies, two meters, two different answers. The Aegis answers how **big** you are. The Pale hear how **loud** you are. A player can grow wide and quiet behind dampeners, or strong and loud behind walls, but the two pull against each other: dampeners cost the Alloys and Engineers that walls and soldiers need, and every settlement adds to both meters.

**One dial at a time.** Act I shows only the Aegis Alert: the player learns that growth draws an answer. Signature and Detection appear at the start of Act II, when Wren first hears the Pale, and from then on both meters run. Before Act II nothing counts toward Signature or Detection, so nothing done in Act I is held against the player later.

### Footprint and the Aegis Alert (the Aegis, from the start)

- **Footprint** measures how much of a threat you are to the Aegis. It counts what you hold and what you can fight with: held hexes, settlements, captured nodes, soldiers, Sparks and vehicles (numbers in Economy and balance).
- **The Aegis Alert** has five tiers and follows Footprint, so the Aegis's answers come **more often, in greater numbers and with heavier units** as the player grows in power. It answers on the ground with counterattacks and, aboard, with Vigil lances and boarding parties (see Ship defense: vault incidents).
- **It adapts slowly and forgets slowly.** The Alert can rise at once, but it drops by at most one tier every two days, so a player cannot shed territory to dodge it.
- **It hates noise.** From Act II, a Signature spike in an Aegis region raises the Alert there by one tier for 24 hours.

| Alert | Footprint | Counterattack every | Counterattack size | Share that board the *Ember* (from Act II) | Also |
| --- | --- | --- | --- | --- | --- |
| 1 Dormant | 0–19 | 24 hours | 1 pod | 0% | Foundries build every 6 hours |
| 2 Watchful | 20–44 | 12 hours | 2 pods | 10% | Patrols probe the edges of held land |
| 3 Roused | 45–79 | 8 hours | 2 pods and a heavy | 15% | Foundries build every 4 hours |
| 4 Mobilized | 80–129 | 6 hours | 3 pods, a heavy and a Castellan | 20% | Two hexes can be hit at once |
| 5 Purge | 130+ | 4 hours | A full assault group | 25% | Pylons rebuild; Ascendant units |

- **Timing.** Counterattacks fall on a fixed cadence from the Alert table, with their exact minute seeded within each period, so the same campaign gets the same counterattacks however the time is simulated.
- **Targets.** Each counterattack hits the held hex whose garrison is weakest against its local pressure; a settlement centre is hit only when no other held hex is weaker. A counterattack that boards the *Ember* (the share above, from Act II) becomes a Skiff boarding incident instead.
- **Answering.** A counterattack can be fought by hand as a Defense battle, auto-resolved with the hex's garrison as the squad, or met by a Cinder drop.
- **Offline protection.** Counterattacks only start while the player is online (see Cohesion). Otherwise at most one waits for their return, so nobody loses a settlement or a person overnight without a chance to respond.
- **Act caps.** The Alert cannot pass tier 2 in Act I, 3 in Act II or 4 in Act III. Footprint earned above the cap becomes **Pressure**: every 10 points adds an extra counterattack that day. Players can push hard, but they cannot skip the story's pacing.

**Aegis Vigils.** Precursor platforms orbit over several regions of Eden. While a Vigil is active:

- Its region cannot receive Cinder drops or orbital strikes, and shuttle runs landing there are +15% to be intercepted.
- Each time the *Ember*'s orbit passes over it, it may lance the ship (see Ship defense: vault incidents).

Capturing the region's **Uplink** node silences the Vigil for good, and Uplink Override research turns it to your side instead.

### Signature and Detection (the Pale, from Act II)

- **Signature** is how loud you are right now, recomputed whenever anything changes. It counts the ship's reactors and comms, settlements, mines, landing pads and shuttle runs, minus dampening. Dampening comes from Dampener Cores aboard, Dampener Pylons and captured sensor-dampener nodes on Eden, tight-beam comms, and running the *Ember* dark.
- **The noise floor** is the level the Pale's sweeps cannot pick out of Harrow's background radiation. It starts at 8.
- **Detection** (0 to 100) is how close the Pale are to finding Eden. Every hour it rises by 0.1 for each point of Signature above the floor. It falls by 0.25 an hour while Signature is at or below the floor, twice as fast while the *Ember* runs dark.
- **Spikes** add Detection at once: an orbital drop, an orbital strike, a research breakthrough, a big battle. A whisper probe that finishes its scan adds the most.

| Detection | What the Pale do |
| --- | --- |
| 0 to 25 | Nothing; the Aegis is the only enemy |
| 26 to 50 | Pale recon sweeps pass through Harrow; the Aegis goes still while they pass |
| 51 to 75 | A whisper probe arrives every 24 hours and tries to latch onto the *Ember*; one that finishes its scan locks your system |
| 76 to 90 | Probes every 12 hours, plus shade cutters that hunt the *Ember* and make every incident more likely |
| 91 to 100 | The harvest fleet is inbound with a countdown |

Detection cannot pass the current act's cap until that act's finale (see Campaign in five acts), so the first probe arrives in Act III, as the story intends.

## Ship defense: vault incidents

The *Ember* is the player's strategic engine and their biggest liability. It cannot flee at no cost, and it cannot be replaced. There is no separate ship-combat mode in the campaign (the prologue's three scripted engagements, below, are built from incidents too): every threat in orbit, from an Aegis Vigil's lance to a Pale lamprey, reaches the player as an **incident** inside the vault cutaway, played like Fallout Shelter's raids and fires. The crew who run the rooms are the crew who defend them, so a well-run vault is a well-defended ship.

**What the ship gives the ground war**

- **Orbital strikes:** one-shot strikes that break a stronghold or save a failing squad, paid with Charge stored in the Weapons Deck.
- **Cinder drops:** emergency troops into any hex not under a Vigil.
- **Cryo wakes:** new colonists in batches, spent from Cryo-stock.
- **Fabrication:** high-tier gear and improvements dropped to the surface.
- **Scanning:** wider map vision and Aegis movement forecasts.

### How an incident plays

1. **Warning.** The Sensor Suite gives warning of incidents it can see coming (lance passes, boarding craft, probes): a marker on the struck room and a countdown.
2. **Strike.** The room flashes red, stops working, and shows the incident's **strength** on its sheet.
3. **Answer.** Whoever is in the room answers at once. Online, the player drags more crew in (or taps the room and Send crew): a room holds its normal crew plus up to 4 responders during an incident. Soldiers aboard in the Barracks can be sent like any crew.
4. **Resolve.** Every minute, the crew in the room take points off the incident's strength. At 0 the incident is over and the room's crew go back to work.

**Answer per minute** = for each crew member in the room, their answering skill ÷ 5 (the same contribution as work, so an average 5 counts as 1; a matching trait doubles it), × 1.5 for armed crew against boarders, × (1 + the Bridge bonus). The answering skill is Combat against boarders and Engineering against everything else. The **Bridge bonus** is the sum of the Bridge crew's Command, as a percentage, up to +30%.

**Incident kinds**

| Incident | Strength | Answered with | While it lasts | If it is left |
| --- | --- | --- | --- | --- |
| Fire | 10 | Engineering | The room is offline and loses 5 integrity a minute | After 10 minutes it spreads into one neighbouring room on the same deck, through the bulkhead |
| Hull breach | 8 | Engineering | The room is vented and offline | It stays until sealed; it does not spread |
| Power surge | 6 | Engineering | The Reactor is offline, so ship Power drops | After 5 minutes it becomes a fire |
| Boarding party (Aegis Skiff) | 18 | Combat | The room is offline and loses 4 integrity a minute; crew can be hurt | When nobody has fought in the room for 10 minutes, or it is wrecked, the boarders cut into the next room toward the Bridge |
| Lamprey boarding (Pale) | 30 | Combat | As a boarding party, and crew are hurt twice as often | As a boarding party |
| Latched whisper probe (Pale) | 12 | Engineering | The hull-ring room it holds is offline | After 20 minutes its scan finishes: Detection +15 and a system lock |

A **Vigil lance** hit is not an incident on its own: it deals 50 integrity to the struck room at once and starts a fire there, and a hull breach as well if the room is on the hull ring.

**Damage and repair.** Every room has 100 integrity. A room under attack is offline. When the incident ends, a room above 0 goes back to work, and its crew patch it back to 100 at 20 an hour. A room at 0 is **Wrecked**: it stays offline until repaired, which costs 25% of its tier 1 build cost in Alloys and 30 minutes of one crew member's work (Engineers 50% faster). A wrecked Weapons Deck means no orbital strikes, and a wrecked Drop Bay means no Cinder drops.

**Injury and death.** Each minute, each crew member in a room with boarders has a 5% chance to be injured (3% if armed; double against lampreys). In a fire, the chance is 2%. Breaches, surges and probes hurt nobody. An injured colonist leaves the room for the Medbay and does no work until healed: 2 hours, faster with Medbay tiers (speed +25 / 50 / 75%), with as many treated at once as the Medbay's tier allows; the rest wait in Quarters and heal at the normal 2 hours, so a Medbay never makes anyone slower than having none. While the player is online, one boarder injury in five is a death instead, and the fallen go on the Memorial Wall. Fires and breaches never kill, and offline nobody dies (see Cohesion).

**Offline.** Incidents are ordinary simulation events. Their timing and every roll are seeded from the campaign seed and the minute, so an incident resolves the same way whether it happens live, offline or in the server's replay, and however the time is split. Offline, the ship answers itself: whoever is in the struck room fights or repairs, and the Bridge sends up to 2 idle crew or Barracks soldiers to each incident. The report lists every incident, who answered, and what it cost.

**Triggers**

| Source | When it can strike | Chance | Lowered by |
| --- | --- | --- | --- |
| Overclock | When a room is overclocked | 25%: a fire, a power surge or an injured worker | Not overclocking |
| Vigil lance | Each time the *Ember* passes over an active Vigil, once every 8 hours per Vigil | 10% + 5% per Aegis Alert tier | Each Shield Array charge blocks one hit; running dark halves the chance; capturing the Uplink silences the Vigil |
| Skiff boarding (from Act II) | A counterattack that boards the *Ember* instead of a hex (0 to 25% of counterattacks, by Alert tier) | Point Defense may stop the craft first | Point Defense; running dark halves the share |
| Whisper probe (from Act III) | Each probe the Pale send (Detection 51 and up) | Always tries to latch | Point Defense may destroy it first, for Pale salvage |
| Lamprey (Act IV) | Every 12 hours while a shade cutter hunts | 50% | Cannot latch while a Shield Array charge is up; Point Defense |
| Harvest swarm (Act IV) | Every 12 hours while a chaff tender is in the system | 50%: three small fires (strength 5 each) across the hull ring | Point Defense |

**Act I never kills.** Incidents in Act I hurt crew but cannot kill them, and offline nobody dies in any act.

Boardings come with counterattacks, so they follow the counterattack rule and only start while the player is online. Lances, probes, lampreys and swarms run offline too.

**Defensive rooms**

| Room | Staffed by | In an incident |
| --- | --- | --- |
| Bridge | Command | The Bridge bonus ship-wide; offline, sends crew to each incident |
| Point Defense | Combat | Stops 20 / 35 / 50% of boarding craft, probes and swarms before they reach the hull, at full crew (scaled by staffing like any room's output); can give the shuttle Covering fire |
| Shield Array | Engineering | Holds 1 / 2 / 3 charges; each blocks one lance hit; one charge returns every 4 hours while staffed; lampreys cannot latch while a charge is up |
| Armory | Combat | Arms 4 / 8 / 12 crew; armed crew fight boarders at 1.5 times and are hurt less |
| Sensor Suite | Engineering | Warning +10 / 20 / 30 minutes |
| Medbay | Medicine | Heals the injured |

An unstaffed defensive room does nothing, so staffing them is a real trade against production.

**Incident sources overhead**

| Source | Side | First seen | What it does |
| --- | --- | --- | --- |
| Vigil | Aegis | Prologue | Stationary platform over a region; lances the *Ember* on its passes; silenced by its Uplink on the ground |
| Skiff | Aegis | Act II | Carries a boarding party of three; a defeated party leaves 5 Precursor salvage |
| Whisper probe | Pale | Act III | Small, fast and silent; latches onto the hull and listens. Cut loose, it leaves Pale salvage for research |
| Shade cutter | Pale | Act IV | Hunts the *Ember* for 24 hours: lampreys every 12 hours, probes every 12 hours, and every incident chance ×1.5 |
| Chaff tender | Pale | Act IV | Releases harvest swarms that start fires on the hull ring |
| Lamprey | Pale | Act IV | Latches on when no shield charge is up and boards |
| The High Vigil | Aegis | Act IV boss | The Aegis's orbital citadel; its lances are tied to a hand-played battle against its anchor pylons (see Enemy roster, Bosses) |

**Losing the *Ember*.** Incidents wreck rooms and hurt people; they cannot destroy the ship. The *Ember* can be lost only in a set piece: if the Bridge and every hull-ring room are wrecked at once during the High Vigil fight or the Silent Harvest finale, or by choice in the Last Ember ending. Outside Ironman the player can then retry from the start of the act.

**Running dark (from Act III).** A switch on the Ship status sheet. While dark, the ship's share of Signature drops to zero and Detection falls twice as fast, Vigil lance chances and the share of counterattacks that board are halved, and shuttle runs are −10% to be intercepted. But the vault runs on emergency power: production drops 70%, and there are no orbital strikes, cryo wakes or Cinder drops.

**Hiding (from Act III).** From the Ship status sheet, paid in Alloys of fuel. Hiding behind Eden's moon costs 60 Alloys and halves new Detection for 24 hours. Hiding in Harrow's asteroid belt costs 120 Alloys and stops new Detection from the ship and every Vigil lance for 24 hours, but the shuttle cannot reach Eden while there.

**Ship upgrades.** Research unlocks them; each level is then bought with Alloys on the Ship status sheet.

| Upgrade | What it does | Levels | Unlock |
| --- | --- | --- | --- |
| Stealth plating | Lowers the *Ember*'s own Signature (+3) | −1 / −2 / −3, for 200 / 400 / 800 A | Signals: Stealth Plating |
| Strike array | Precision, line and carpet strikes, and +1 Charge | One level, 400 A | Signals: Strike Doctrine |
| Pressure doors | Fire and boarders spread after 20 minutes instead of 10 | One level, 300 A | Signals: Damage Control |

### Ship engagements (the prologue only)

The prologue puts the *Ember* in a fight between ships three times before the campaign starts: a drill, a rout it can only run from, and an ambush. It does this without a combat engine: an engagement is the vault's own incidents plus one strip of new screen, scripted, paced by the player and impossible to lose. Nothing in the campaign uses it again (see Open questions).

**The plot strip.** A band across the top third of the vault view (a side panel on desktop), over a starfield: the *Ember* side-on at the left, the contacts at the right, each with a hull bar of pips. Above each contact an **intent marker** names the rooms its next volley will strike, and those rooms' sign plates in the cutaway below show the same red bracket as a lance warning. The cutaway stays live underneath, so the player drags crew exactly as in any incident.

**Exchanges, not minutes.** An engagement is a short, scripted sequence of exchanges, and it waits for the player between them; nothing runs on the clock (the prologue happens before the clock starts). In each exchange:

1. **Order.** The player plays one order card (only the cards the script allows are shown, at most three).
2. **Volley.** The contacts fire: each strike on a telegraphed room is an ordinary incident (a fire, a hull breach, or a power surge in the Reactor), at the strength in the incident table.
3. **Answer.** The crew in each struck room answer for one minute's worth of the incident rules (answer per minute, the matching trait, the Bridge bonus), plus whoever the player dragged in before the volley. An incident not finished carries into the next exchange, and spreads by the usual rules.

**Orders**

| Card | Effect | Shown in |
| --- | --- | --- |
| Fire the Dawnbreaker | The prow spinal gun takes 2 pips off a tapped contact. It charges one step an exchange while the Reactor is online, two while it is fully staffed, and fires at 3 | The exercise, the ambush |
| Brace | Power to the hull: the next volley's incidents start at half strength | All three |
| Launch Kindlings | The wing screens the *Ember*: while it lasts, one strike of every volley hits the Kindlings instead, and the wing thins each exchange, its numbers winking out on the strip | The ambush |

The staffed rooms are the ship's guns and armour: a well-run Reactor fires the Dawnbreaker sooner and a crew in the right room clears a hit in one exchange. That is the lesson, and it is the whole campaign's rule for ship defense.

**The three engagements**

| Engagement | Contacts | How it ends |
| --- | --- | --- |
| The fleet exercise (Steadfast) | A UTSC sparring frigate; its training rounds start drill fires only | When the frigate's hull is down, or after 6 exchanges with a grade from Okafor-Reyes |
| The Fall (Steadfast) | The Pale harvest fleet and the UTSC defense fleet, on the strip but never fighting the *Ember* | The jump drive spools over 4 exchanges, one fewer for each in which the strained Reactor was online (surges strike it every exchange). It always ends with the jump |
| The ambush (Eden) | An Aegis Vigil and its swarms | Fixed: the Kindlings are launched, the Dawnbreaker fires once, the wing breaks and falls toward Eden, and the last volley is three Vigil lances on Hydroponics, the Reactor and the Barracks, of which the crew can reach only one (the room the player drags them into is held, the others burn to Wrecked; if nobody chooses within 3 minutes, the Bridge does). Then the *Ember* climbs to a high orbit and the clock starts |

The prologue never kills: crew hurt in an engagement are injured and in the Medbay when the campaign begins. Leaving mid-engagement resumes at the same exchange.

**After the prologue the Dawnbreaker is dark**, burnt out over Eden. It is the gun the Weapons Deck brings back in Act II: every orbital strike is one shot of the Dawnbreaker, paid in Charge.

**What is new and what is reused.** New: the plot strip and its card row, the engagement scripts (data: exchanges, contacts with hull pips, volleys naming rooms, the cards allowed), the Dawnbreaker's charge, Brace and the Kindling screen. Reused: every incident rule and how incidents are answered, room staffing and power as the gun's input, the Bridge bonus, and the M3e prologue's three-lance strike as the ambush's last volley. It is not the real-time ship combat cut in the cohesion pass: there are no crew stations, no pause-and-plan, and no use after the prologue.

## M4k: ship feel, real ship battles and the voice (Dec 25, 2026)

The owner played the build and gave four verdicts: running the ship is not fluid (worst on desktop), ship battles do not feel like ship battles, the story text does not read like a story, and the opening should have the Pale arrive before any trial begins. This section **replaces** "Ship engagements (the prologue only)", the Trials steps of the onboarding, and the prologue's three parts wherever they disagree. The browser build on the current engine stays; app store packaging comes at the end of development, and the store last of all.

### 1. The ship under the hand

What was measured on a 1440 x 900 desktop: the ship opens showing about three rooms, the nearest zoom shows one, nothing answers the pointer (no hover, no cursor change), a room's panel squeezes the view sideways, a mouse must hold still for 350 ms before a drag, the wheel ignores small scrolls and then jumps a whole level, and Build, Collect and the tabs have no keys.

**Both.** Crew are picked up the moment a drag starts on them: dragging a person always carries, dragging anything else always pans. The camera follows the finger or pointer exactly, glides to a stop, and gives softly at its edges. Zoom is continuous towards the pointer or pinch centre, settling on a crisp pixel step when it stops. The opening view fits the ship's open decks across the screen where that stays readable. A carried person dangles and swings, every room that can take them lights up with what they would add there, and on release they drop, land and **run** to their post. Dropping on a full room swaps with its weakest worker. Collecting is one tap on the room with a full tray (the panel does not open), and a drag across full trays collects them all.

**Mouse.** Hovering lights a room or person, shows a small card (name, staffing, output, best skill) and changes the cursor (hand, grab, grabbing). Left-drag on a person carries; left-drag elsewhere, middle-drag and right-drag pan. Right click cancels a mode or closes the open panel. The wheel zooms smoothly; a trackpad's two-finger scroll pans and its pinch zooms. Selecting a person then right clicking a room sends them there. Panels lie **over** the ship's edge and never squeeze or shift it. Buttons react to hover.

**Keyboard.** WASD pan with a run-up and a glide; Q and E or - and + zoom; Home or F frames the ship; B build, C collect all, 1 to 5 the tabs; Space jumps to the most urgent problem (an incident, then a full tray, then an idle person); Tab, arrows, Enter and Esc as today. A "?" card lists the keys, and buttons show their key on devices with a mouse. Keys never fire while a dialog or a text field has the focus.

**Life.** People have weight: they walk and run at different speeds, turn round, climb into the lift, work at their room's fixture with at least two work motions, and celebrate a good collect. Rooms answer a tap with a small bounce of light. Reduced motion removes the swing, glide, bounces and overshoot, never information.

**Feel budget:** input to visible response within one frame; 60 frames a second on a mid-range phone; no layout shift when a panel opens.

*Part 1 as built (K1).* The hand, the camera and the keys are in `src/game/colony/feel`; `scripts/ship-feel-check.mjs` plays them. Decisions where the text above is silent: a drag that begins on a tray icon sweeps trays (any other drag that is not on a person pans); a tap on a person always selects them, even in a room with a full tray; a swap trades places (the one who makes way takes the newcomer's old post) and spares a locked worker while another can make way; a zoom gesture that moves a little goes on to the next crisp step, so no wheel notch is ignored; a panel may be scrolled out from under, and nothing moves by itself when it opens. The opening view is the largest readable crisp step, so the whole ship shows only from about 1872 px wide (8 of 10 columns at 1440 on a 1x screen). The war table has the wheel, trackpad, glide and right button, with hard edges. Crew motion strips are painted in a worker when first needed.

### 2. Ship battles

A ship battle is a **real-time fight that can be paused at any moment** and commanded while paused. The *Ember*'s own cutaway is the player's half of the screen: the rooms the player built and the people who staff them are what fights. The enemy ship is a cutaway of its own in a framed window over it, marked "Ahead": what the *Ember*'s sensors show of a ship far in front of her.

**The loop.** Weapons charge; the player aims each at an enemy room; enemy shots are seen coming; hits hurt the hull, damage a room and may start a fire or breach; the player drags crew between rooms with the same hands they run the ship with, and moves Power to what matters now.

**The Ember's rooms in a fight**

| Room | What it does | Its crew |
| --- | --- | --- |
| Reactor | Makes the battle's Power pips, by tier and size | Staffed: one more pip |
| Bridge | Evasion; the jump drive | Raise evasion |
| Barracks | Gun crews for the deck guns | Faster charging |
| Salvage Bay | Damage control: slowly mends the hull | Faster |
| Medbay | Heals the hurt who are brought there | Faster |
| Lab | Sensors: shows the enemy's charging and crew | Shows the next target |
| Point Defense (when built) | Shoots down incoming missiles | More shots |
| Any other room | Shelter, and a place that can burn | None |

A room missing from the ship is simply a system it lacks; the Bridge and Reactor always exist, and a wrecked room does nothing until it is mended. Power is moved in pips between **Flak** (a screen that stops one shot per layer and rebuilds), **Guns**, **Engines** (evasion) and the **Dawnbreaker**.

**Weapons.** The *Deck guns* (fast, one damage, stopped by Flak), the *Missile rack* (few, ignores Flak, can be shot down) and the *Dawnbreaker* (long charge, pierces everything, hits a line of rooms). The *Kindlings*, when aboard, are launched as a wing that keeps the enemy's guns busy.

**The enemy.** Each hostile ship is data: hull, four to six rooms (guns, core, screen, drive, bays), weapons with their charge times, a crew that repairs, and two or three behaviours (switches target when hurt, runs its screen hard, launches boarders). Knocking out a room knocks out what it does. No enemy strikes what the player had no warning of: every shot shows its target room before it lands.

**Fires, breaches and boarders** spread and are answered as they are aboard: by people standing in the room. Fires spread to neighbours, breaches hurt whoever stays, boarders fight the room's crew. Crew at zero health are carried to the Medbay injured; in the prologue nobody dies.

**Ending.** The enemy's hull reaches zero, it is outlasted (the jump drive spools), or the *Ember* breaks off. Losing costs damaged rooms and injuries, never the campaign. A battle lasts 2 to 5 minutes. Auto resolves it by the same rules with a plain captain. Speeds: pause, 1x, 2x; a setting pauses by itself on a hit or a fire.

**Rules.** The simulation is pure, seeded and stepped in fixed ticks of 100 ms: a battle is its setup, its seed and the list of orders with their ticks. The client plays it; the server replays the same list and accepts only that result. Time in the colony does not pass during it.

**Controls.** Pick a weapon (1 to 4, or tap) then an enemy room; it keeps firing at it until told otherwise. Drag crew exactly as aboard. Space pauses. Nothing needs precise timing: everything can be done while paused.

**Where they happen.** Built first for the prologue's two battles. Whether they return in every act is the owner's choice (open).

### 3. The new opening: The Last Burn

No trial is ever held. The *Ember* is a half-built ship in the Cradle, her trials a week away.

1. **The slip (4 min).** An ordinary shift on an unfinished ship: put people in Hydroponics. The dock's power drops, because the outer stations have gone: build the Reactor the yard never lit. A weld line bursts and a fire starts: put it out. Then the news arrives. Same lessons as before (drag, build, power, incident), all of them real work.
2. **Get us off this dock (4 min, ship battle).** The *Ember* tears loose with half a hull. One Pale cutter turns towards her. Hold until the jump drive spools; the guns can hurt it but it need not be sunk. Around them the fleet stays behind. Lessons: Power, Flak, crew and fires, pause.
3. **Over Eden (5 min, ship battle).** She drops out over Eden into an Aegis Vigil. Lessons: aiming at rooms, the Kindlings, the Dawnbreaker. The end is fixed: the wing breaks, sixteen launch and fourteen fall, Hale's K-03 among them.
4. **The hangar deck (5 min, ground battle, can be automatic or skipped).** An Aegis boarding party cuts into the hangar and three Marines hold it: Motes and Pickets, a hand-made map of the *Ember*'s own hangar. Lessons: move, shoot, cover, overwatch. Marines who go down are injured, never dead.
5. **Three lances.** Hydroponics, the Reactor and Quarters are struck at once and the crew can reach one, as before. The clock starts.

The Pale still never land before Act V, and no longer "never fire on the *Ember*": one cutter does, once. Hale serves aboard from the start as the Marines' sergeant and leaves in K-03. The Anvil, the fleet exercise, the grades and live fire are cut. Saves in the old steps move to the nearest new one.

**The *Ember*'s shape in play (owner's decision, Dec 26, 2026).** Wherever the player sees the *Ember*, she is one ship (her shape changed the same day: next paragraph but one). The first battle hull was a box round the rooms and is redrawn. The everyday view, where the rooms are managed, gets the same hull: the rooms are seen through a cutaway in her flank, keep their places and sizes, and the view opens on them; zooming out shows the whole ship. In the slip she is half built, after the arrival scarred, and whole as she is repaired.

**The Ember's shape changes (owner, 26 December).** On seeing the hull in battle: "Perhaps a ship more so shaped like the pillar of autumn or infinity would do better". So: a long, deep body of nearly even depth from engines to prow, slab sides in long armor belts, a blunt heavy prow with the Dawnbreaker's muzzle set in it, and a low command block built into the spine, in place of the tall leaning tower and the pointed jaws. Design language only: the outline, name, number and insignia stay our own. Four side views are drawn first and the owner chooses; then every picture of her (battle, everyday view, side view, cards, maps) follows the chosen one. **Chosen: C, built everywhere** (owner, 26 December): even body, a prow that steps down to the Dawnbreaker's own housing, a low three-step citadel two thirds aft, engine blocks little taller than the body, the eight Kindling doors on the flank ahead of the rooms, the cryo keel under her.

**The rooms follow the ship: 24 by 7 round the gun (owner, 26 December).** The rooms took only a third of her length, so: "utilize at least 3/4 of the ships width", then "make the gun longer and a larger part of the ship, eating into the space for the rooms, disrupting the rectangular shape of the grid. Make the grid 24x7 and hangars take up 2x3 rooms by default". A 20 by 4 grid was tried on paper and dropped. The numbers live in `src/data/colony/shipGrid.ts`:

- **24 columns** (0 aft, 23 forward) by **7 decks**. Columns 0 to 9 are the old grid, unchanged, so saved rooms stay where they are. The ship's one lift stands in an armored bulkhead between columns 9 and 10.
- **The Dawnbreaker** is the ship's backbone forward. Breech: columns 10 to 12, decks 3 to 5. Barrel: deck 4, columns 13 to 23, and on out past the prow. No room can stand there.
- **The bow narrows:** no cells on decks 1 and 7 in columns 22 and 23. That leaves 144 cells: 70 aft, 74 forward.
- **Hangars** are 4 columns long by 2 decks tall, one space (owner, 28 December: "Adjust hangars to be 2x4 rooms"; they were 2 by 3 for two days). Four decks tall would not fit above or below the gun, and a frigate is long, not tall. A Kindling lies along the floor for the Hangar's whole length; a gantry above her carries the Lanterns and the smaller craft. One in repair has plates off, a work stand with a lamp and a torch at it. A ship battle shows the same, less the Kindlings that have been launched. An empty Hangar shows its bench, drums and painted berths.
- **Opening her.** The aft decks open as before, at the same prices and in the same order. The forward half opens from Act II in four sections, in order: upper middle (18 cells), lower middle (18), upper bow (19), lower bow (19), for 1,000 / 1,500 / 2,000 / 2,500 Alloys and 4 / 6 / 8 / 10 hours, one job at a time with the aft decks. Until then they are sealed; the upper middle shows Hangar 1 wrecked, with K-01 and K-02 lying in it. From the day a Kindling's repair begins her wreck is gone from there, cleared or not, and an empty cradle with cut lashings stands in its place: she is never seen in two places.
- **Before the Fall** (the opening) the forward sections are whole and closed, with four hangars holding the sixteen Kindlings, four in each. They are scenery then, and the wing launches from them.
- **Old saves.** Rooms stay. A Hangar already built moves to the upper middle section at its new size, and that section is opened with it, free.
- The rooms and lift take 75% of the hull's length, engine bells to prow; the muzzle stands out beyond that. The gun is about 61% of her whole length.

### 4. The voice

**Second direction (Dec 25, 2026).** The first rewrite had the right idea, people in scenes, but the owner found it "still quite rough and jarring" and asked for it to read more like the military science fiction novels _Halo: The Fall of Reach_ and _Halo: Ghosts of Onyx_. That means their **manner of telling**, never their names, places, technology, events or sentences. What was wrong: bare lines of dialogue with no narration around them, clipped fragments, a quip from everybody, and jumps with nothing to carry the reader across.

The measure:

> Steadfast was the last fortress world humanity had, and five listening stations stood guard around it. The crews called them the Outers. They formed a ring eighteen million kilometres out, a full day's flight from the shipyards, and they had one task: to see the Pale coming in time for the fleet to meet them. They reported in turn, one station every two minutes, to say that they were still there.
>
> On the bridge of the _Ember_, those reports showed as five green markers in a ring around the planet. Okafor-Reyes had stopped noticing them months ago. She had an unfinished ship to worry about. The _Ember_ was a week from her first trials, a third of her hull plating was still stacked on the dock, and forty thousand colonists were already asleep in her holds.
>
> "Outer Four has missed its check-in," Wren said.
>
> Okafor-Reyes did not look up from the yard report. Stations missed check-ins. A transmitter failed, or somebody slept through a watch. "Instrument fault?"
>
> "That was my first assumption. Outer Five was due two minutes later, and it has missed its own."
>
> She looked up then. Two of the markers had gone dark. She watched the clock run to the next report, and Outer One went dark as well.
>
> Neighbouring stations were more than a day's flight apart. No ship could have gone from one to the next in two minutes, so there had to be an attacker beside each of them, and not one station had reported seeing anything. The Pale ran without lights, engines or signals. They must have been drifting in for weeks. If they could come that close to a listening station unseen, they could have drifted past it too.
>
> She had read the report from Calder, the last colony to fall. The Pale had blinded it first, when the rest of their fleet was already in place. They had been over the planet within the hour.
>
> The _Ember_ could not fight in this state. She could not leave, either: her reactor had never been lit, and without it she was only a hull drawing power from the dock. "How long until the reactor can carry the ship?" she asked.
>
> "Mr. Moreau's estimate was six days, with the full safety checks."
>
> "We may not have an hour. Tell him to skip the checks and light it."

- **The narrator orients the reader.** (Owner, Dec 25: narration "can frame the scene, provide context, and fill in the gaps in knowledge readers may have".) Assume a reader who knows nothing but what earlier cards told them. The first time a place, group, device, rank or term matters, say in plain words what it is and why it matters to the people in the scene, before or as it is used. Whatever a screen or instrument shows, say what it stands for. When a plan, deadline or mood changes, put the reason on the page: what the person saw, what they concluded, what will happen if they are wrong.
- **It has to be true in its own world.** (Owner, Dec 25: "The claims and story should make sense from a logical, mathematical and physics POV.") Every distance, time, speed, number, cause and inference is checked, and the sums are written down in `docs/story-facts.md`, which is canon for all text and dialogue. For each claim ask: could that happen in that time, at that distance? How would they know it, and how long would the signal take? Why did nobody see it or stop it? Do the people, ships and supplies add up? Is the cause big enough for the effect? If the answer needs invented technology, that technology has one stated rule and always obeys it. Fix a hole by changing the event before adding an excuse, and let characters reason correctly from what they can see. Where a game rule is simplified (a build that takes seconds), the text does not draw attention to it or claim a figure the player can see is false.
- **The cold reader test.** For every scene ask: who are these people, where are they, what is that thing, why now, and why does it matter? Each answer is in this text or in one the player must already have read. Texts that can be met in any order (events, calls, codex) carry their own reminder in a clause.
- **Narrated prose first.** Close third person, past tense, with one person's eyes and knowledge at a time. Dialogue sits inside narration, with speakers named. A scene opens by placing the reader: who, where, what they are doing, what has just changed.
- **Full, connected sentences.** Each follows from the one before: seen, understood, decided, done. Short sentences are kept for the moment that needs one. No strings of fragments.
- **Exact and physical.** Times, distances, headings, numbers of people, the state of a hull, the weight of a rifle. Procedure is told plainly by people who know it. The detail does the frightening.
- **Professionals under pressure.** They report, ask, decide, and use ranks and surnames. Fear shows in what somebody does with their hands. They are brief because they are busy, not to be clever.
- **Humour is rare and dry**, perhaps once in a chapter, and mostly Moreau's or Hale's. Nobody quips in a disaster.
- **Tension by consequence.** Say what will happen if it fails and how long is left, then let them work. Scale is given by a ship's length or a missing city, not by adjectives.
- **Loss is reported simply**, by name and number, and people go on with the job.
- **The commander is "you" in narration, used sparingly, and "Commander" in speech.** Okafor-Reyes is written by her surname, so that two commanders are never confused.
- **Room to breathe.** Act and chapter openings, set pieces and endings are scenes of 120 to 260 words on up to four pages. Mission briefs and results are 40 to 90 words. Shipboard events are 40 to 80, their results 20 to 50. Barks in a fight stay short, and read as radio discipline.
- **Still cut:** tidy closing maxims, "not X but Y", lists of three, colons before a reveal, narrators explaining feelings, and speakers naming themselves in the third person.
- **What to do stays clear.** Goals, costs, buttons, errors, reports and tooltips are plain instructions, kept apart from the prose.

### 5. Slices

| Slice | Work | By |
| --- | --- | --- |
| K1 | The ship under the hand | Code |
| K2 | Ship battle rules, enemy data, captain for Auto, balance harness | Code |
| K3 | Ship battle art: the *Ember* in battle, the Pale cutter, the Vigil, shots, hits; the hangar map; crew motions | Art |
| K4 | Ship battle screen and the new opening | Code |
| K5 | The voice, across the whole campaign, and the new opening's script | Writing |
| K6 | Review, fixes, a full play from the title on desktop and phone | Review |
| K7 | The 24 by 7 ship: grid, sections, tall Hangars, one lift; the hull with the long gun everywhere she is drawn | Code, art |
| K8 | Hangar craft: berths, the two Kindlings' repair, fighters and carriers | Code, art |

## Campaign in five acts

The campaign is a **hidden-truth story told through play**: each act answers one question and raises a bigger one. Every act has four chapters, one set-piece mission, one irreversible choice, a boss and a cliffhanger. Roughly 6 to 10 hours of active play per act, spread over weeks.

**What really happened on Eden (revealed across the campaign)**

1. **Ten thousand years ago, the Pale came to Eden.** The Precursors had no fleet. They had the **Pyre**: a planetary weapon that burns everything in the sky above it.
2. **They fired it once.** The Pyre destroyed the harvest fleet in orbit. The backlash fused the Glass Flats, and the harvest that had already begun left the Ashfall. Most of the Precursors died in that one day.
3. **The survivors built the Aegis** with what they had left. They gave it a single mandate: keep Eden silent, so that the Pale never hear it again. Destroy anything loud. Answer any threat in proportion to its size.
4. **Then they died out.** For ten thousand years the Aegis has kept Eden quiet, and that is why Eden is still alive. The Aegis is not hostile to life; it is hostile to noise.
5. **Humanity is the loudest thing Eden has heard since the Pyre.**
6. **UTSC High Command knew.** Probes had found the Vigils and the Glass Flats. The *Ember*'s sealed orders, carried by Commander Okafor-Reyes, are not to settle Eden. They are to find the Pyre, take it, and bring it home as a weapon. The colonists in cryo were cover, and a reserve. When Steadfast fell, High Command did not cancel the mission; it launched it early, and everything left of humanity behind Steadfast is now waiting for what the *Ember* brings back.
7. **Kel-Vas's last act was an alarm** (owner, Dec 25, 2026). The Aegis exists to keep Eden silent, so why did a dying Sentinel Prime broadcast on every band for nine seconds? It was the one message worth the noise: humans are here, they are too loud to be put down one post at a time, and every machine is to go quiet and hide what it guards. Wren translates one word, "quiet", and tells the commander that it is one word. She does not say that the rest is an order to the whole network, or that it was about them. The player should first take it for a plea or a threat, and learn what it was in Act III.

**Recurring cast**

- **Wren**, the ship's AI. She has read the sealed orders and is not allowed to say so. Over the campaign she breaks her orders one at a time.
- **Commander Adaeze Okafor-Reyes**, executive officer: loyal to UTSC, sure that a weapon is the only way humanity survives, and not wrong.
- **Dr. Imani Takeda**, chief of life sciences: the first to realize what the ash is, and the voice of Eden's life.
- **Dax Moreau**, chief engineer: cheerful, irreverent, and the first human to understand how the Aegis thinks.
- **Sgt. Kestrel Hale**, the first Cinder: blunt, brave, and still looking for the OAST squad she lost in the war at home. She runs the Anvil range in the prologue and goes down with Kindling K-03.
- **The Archive**: fragments of precursor records, recovered from Aegis vaults and read aloud by Wren, which tell the Precursors' own story in pieces.

**Prologue: The Last Burn (tutorial, about 20 minutes, before the clock starts).** Three parts, taught step by step in Onboarding.

- ***Trials.*** The *Ember* lies in the Cradle for its last trials, half fitted, its 40,000 sleepers already loaded for a mission whose orders are sealed. The new commander runs the rooms, a fleet exercise against a sparring frigate, and a live-fire exercise on Sgt. Hale's range. Okafor-Reyes grades every step; Wren is quietly kind about the grades.
- ***The Fall.*** Mid-debrief, Steadfast's comms go quiet. The Pale harvest fleet is simply there: cold, colourless, no transmission. The defense fleet engages, and High Command orders the *Ember* to execute its mission now, unfinished, while every other ship stays to buy the minutes its jump drive needs. The last thing the crew see of Steadfast is its sky turning grey.
- ***The Kindlings.*** The *Ember* drops out of its jump over Eden into an Aegis Vigil and its swarms. It launches all sixteen Kindlings to screen itself, fires the Dawnbreaker once, and watches the wing break: two Kindlings make the hangar as wrecks, and fourteen fall across Eden. The Vigil's lances strike three modules at once, Hydroponics, the Reactor and the Barracks, and the crew can only reach one in time: the player drags them into the room they choose to save. The loss sets your starting weakness, and the *Ember* limps into a high orbit with most of its decks sealed, five beacons calling from the canyon below.

**Act I: Landfall (Alert cap 2; no Signature yet).** Restore the *Ember*'s first decks, wake the first colonists, found the **Landfall Base** in Ashfall Canyon, and bring home the Kindlings that fell there. The one pressure this act teaches is the Aegis Alert: grow, and the machines answer, on the ground and with the Vigil's lances.

- *Set-piece:* **Hold the Landfall**, a timed defense of the base on its first night, which you can only win by sacrificing something.
- *Choice:* wake the 50 colonists you need, or the 50 who volunteered. Skill or heart.
- *Boss:* Kel-Vas, Sentinel Prime, at the canyon mouth.
- *Cliffhanger:* the dying Sentinel Prime broadcasts a pulse on every band at once. Wren translates one word and hides the rest. The word is *quiet*.

**Act II: The Quiet Frontier (Detection cap 50, Alert cap 3).** The act opens with the Pale. Kel-Vas's word made Wren listen, and far beyond Harrow she hears a Pale sweep pass: from here on she measures the colony's Signature, and Detection begins. Much nearer, the same listening picks up the faint beacons of the eight Kindlings that fell beyond the canyon rim, every one of them a crew to bring home and a voice the Pale might hear. Push into Silverrun Basin and the Glass Flats. Found new settlements, capture the first sensor-dampener node, and learn to grow without being heard. Aegis Skiffs start boarding the *Ember*, and Cinders are born.

- *Set-piece:* **The Long Convoy**, escort the first settler teams across the basin under Aegis attack.
- *Choice:* in the Glass Flats lies the wreck of a Pale whisper probe, ten thousand years old. Strip it for its technology (Moreau), at a Signature spike, or bury it and its silence with it (Takeda).
- *Boss:* the Plough, a Breaker tearing up the basin.
- *Cliffhanger:* a Pale sweep passes through Harrow itself, not beyond it. Every Aegis construct on the planet goes still until it is gone, and Takeda's instruments read the ash on the Ashfall as harvested life.

**Act III: The Long Dark (Detection cap 75, Alert cap 4).** Whisper probes enter the system and latch onto the hull, and the *Ember* must run dark. The vault strains, and the crew start to ask questions.

- *Set-piece:* **Silent Running**, a survival chapter in which the ship hides on emergency power while the ground fights unsupported.
- *Choice:* a fever spreads through the settlements. Send the scarce power to the Medbay and save the sick, or to the Spark Forge and finish the first Sparks before the Triad strikes.
- *Boss:* the Triad, a Castellan cell that has learned your tactics.
- *Cliffhanger:* Wren breaks her orders and plays the sealed orders to the commander. Okafor-Reyes confirms them: the mission was always the Pyre.

**Act IV: Last Vigil (Detection cap 90, Alert cap 5).** The Archive gives up the truth about the Pyre and the Aegis. The Pyre lies in the **Vault** under the Spire on the Drowned Coast, guarded by the Aegis's last and greatest defenses.

- *Set-piece:* **The Vault Assault**, a multi-stage battle with persistent damage across several play sessions, while the High Vigil's lances tear at the *Ember*'s decks above.
- *Choice:* what to do with the Vault.
  - **Take the Pyre** (Okafor-Reyes): bring humanity a weapon that can kill a harvest fleet.
  - **Seal the Vault** (Takeda): leave the Pyre where it lies, keep Eden alive, and hope silence is enough.
  - **Take the Aegis** (Wren and Moreau): rewrite the network's mandate so that it protects humanity too, with its dampening, Vigils and constructs on your side.
- *Boss:* the High Vigil, the Aegis's orbital citadel.
- *Cliffhanger:* the Vault's waking is heard, or a probe gets out. Somewhere in the dark, a harvest fleet turns toward Harrow.

**Act V: Silent Harvest (Detection cap 100).** The Pale arrive, quietly. Their extraction engines land on Eden and the ash begins to spread. Every system is a trade between saving the *Ember*, the settlements or the Vault, and your earlier choices decide who is still alive to fight beside you.

- *Set-piece:* **Silent Harvest**, a final battle across the *Ember*'s decks, the settlements and the Vault at once.
- *Ending:* see Endings.

**Between acts:** a short interlude from Wren's logs, an Archive fragment, a Memorial Wall tally, and the officers' verdicts on the commander: who trusts you, who doubts you, who is gone.

**Consequences that carry forward.** Every major choice sets a flag: who lives, which officers trust the commander, how loud the colony has been, how much of Eden has turned to ash. Act V checks about 20 of these, so two campaigns rarely end the same way.

## Campaign chapters and the map of Eden

The full campaign is a prologue (at Steadfast and over Eden) plus 20 chapters, four per act, played across about 90 hexes of interest in eight regions. Each chapter is one story mission, 2 to 4 ship or settlement goals and 1 to 3 side missions, about 2 hours of play over a day or two.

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
| 1 | First Light | Land and hold the first hex against a drone pack | Build Hydroponics, a Reactor and Quarters aboard; found the Landfall Base | The vault, the territory board |
| 2 | Eyes Out | Scout the canyon and recover Kindling K-03 | Fill every room; crew three improvements | Missions, Kindling recoveries, Sgt. Kestrel Hale |
| 3 | Scrap and Steel | Raid a wrecked lander under Aegis guard | Build a Salvage Bay and a Lab; build the first Mine on new land; bring home one more Kindling crew | Research, the officers' briefings, the Shield Array |
| 4 | The Canyon Mouth | Push to the Sentinel line | Story wake of 50: the ones you need or the volunteers | Walls, Turret Nests, the Sensor Suite, Point Defense |

Act finale: **Hold the Landfall**, then **Kel-Vas**.

**Act II: The Quiet Frontier (Silverrun Basin, the Glass Flats)**

| # | Chapter | Story mission | Ship or settlement goal | Unlocks |
| --- | --- | --- | --- | --- |
| 5 | Across the River | Capture the basin's sensor-dampener node | Found a second settlement and link it by road | Signature and Detection, settlers, Dampener Pylons and the Dampener Core; the Act II Kindling beacons |
| 6 | The Wreck | Reach the ancient Pale probe before an Aegis Skiff does | Strip it or bury it | The Precursor Vault, whichever the choice; if stripped, 60 Precursor salvage and the wreck's Pale research (Act III) |
| 7 | Cinderfall | Capture a Vigil's Uplink, then make the first orbital drop behind Aegis lines, on the Foundry holding Kindling K-12's crew | Build a Drop Bay; repel the first Skiff boarding | Cinders; from here on Skiffs board the *Ember* |
| 8 | Glass and Ash | Escort Takeda's survey team into the Glass Flats | Restore an ash hex to life | Ash restoration, the first Archive fragment |

Act finale: **The Long Convoy**, then **the Plough**.

**Act III: The Long Dark (Thornwood, Shardspine Mountains)**

| # | Chapter | Story mission | Ship or settlement goal | Unlocks |
| --- | --- | --- | --- | --- |
| 9 | Contact Above | Cut the first whisper probe off the hull before its scan finishes | Upgrade the Dampener Core; run dark for 12 hours | Probe incidents, running dark |
| 10 | The Listening Post | Take a precursor listening station in Thornwood | Turn it into a dampener, or strip it for Data | Archive fragments |
| 11 | Fever | Cross Stalker-held forest to reach a cure plant | Power to the Medbay or the Spark Forge | Sparks |
| 12 | Questions | Recover Kindling K-16, the wing leader, and the OAST team it carried, silent in the Shardspine since the ambush | Keep morale above 50 while dark | Officer trust events |

Act finale: **Silent Running**, then **the Triad**.

**Act IV: Last Vigil (the Drowned Coast, the Spire)**

| # | Chapter | Story mission | Ship or settlement goal | Unlocks |
| --- | --- | --- | --- | --- |
| 13 | The Truth | Recover the last Archive from a drowned relay | Tell the crew the truth, half of it, or a lie | Morale and officer trust shift |
| 14 | The Spire | Break the Aegis siege lines around the Spire | Found a forward settlement on the coast | The Vault map |
| 15 | Lampreys | Hold the coast while Pale lampreys board the *Ember* | Repair every wrecked room and raise the Shield Array to tier 3 | Lamprey incidents, the Ironclad tank |
| 16 | Three Keys | Three squads take three Vault keys at the same time | Run three missions in parallel | The Vault |

Act finale: **The Vault Assault**, then **the High Vigil**.

**Act V: Silent Harvest (all regions)**

| # | Chapter | Story mission | Ship or settlement goal | Unlocks |
| --- | --- | --- | --- | --- |
| 17 | Ashfall | The first Pale extraction engines land; the ground turns grey | Build Dampener Pylons around the settlements and evacuate the farms | Pale enemies |
| 18 | The Aegis Turns | The Aegis fights beside you, against you, or not at all | Depends on the Act IV choice | Aegis allies, if you took the Aegis |
| 19 | Everything Burns | Evacuate settlements under Pale attack | Choose which settlements and people to save | Final loadout |
| 20 | Silent Harvest | The final battle across the *Ember*, settlements and Vault | Survive the harvest fleet's countdown | The ending |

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
| The Kindling log | Sixteen numbered crews to find and bring home, each with a named pilot and a black box | A promise kept one number at a time |

**F2P rules.** Premium Cryo-stock buys more colonists faster, and ads can grant bonus Cryo-stock or speed up a timer. To keep the game fair, the story, all acts and all endings stay reachable without paying, and ads are always opt-in. Never sell ground-war power directly.

## Progression, research and endings

**Research** has four trees, one per department of the *Ember*. Each officer argues for their own tree in briefings, and each tree has an exclusive choice that locks out its alternative.

- **Doctrine (Tactical, Okafor-Reyes):** weapons, armor, tactics, squad size, the Cinders.
- **Life Sciences (Takeda):** food, medicine, housing, morale, settlements, ash restoration.
- **Precursor Engineering (Moreau):** reverse-engineered Aegis tech: shield-breakers, drones, grav tools, node hacking, the Sparks.
- **Signals and Starcraft (Wren):** dampening, stealth, sensors, ship defense and hiding.

Research costs Data and time. Precursor nodes need salvage from missions, and each one is a **breakthrough**: a Signature spike that the Pale might hear. That tension is the central trade-off of the mid-game.

**Officer trust.** Each officer has a trust meter (0 to 100) that moves with the commander's choices and with how often their tree and advice are followed. High trust gives a bonus: Okafor-Reyes gives +5 aim to squads, Takeda heals faster, Moreau crafts cheaper, Wren's ship answers incidents faster when it answers itself. Low trust brings refusals and story consequences, and at the worst an officer leaves their post, or takes a shuttle down to Eden and does not come back.

**Meta progression.** Veterans can be *Legacy-marked* so that a fallen hero's trait carries to a descendant or trainee. Between campaigns, the player unlocks new commanders, each with a starting doctrine. Examples: *Engineer-Commander* (stronger builds, weaker squads) and *Ghost Commander* (−20% Signature, slower growth).

**Failure is soft.** Losing a hex or a settlement does not end the run, and incidents wreck rooms but never the ship. Losing the *Ember* does end it, and that can only happen in a set piece (see Ship defense: vault incidents). This gives the player room to take risks on Eden while the ship stays the real stakes.

**Endings**

| Ending | How it is earned | Outcome |
| --- | --- | --- |
| Foothold | Seal the Vault or take the Aegis, survive the harvest, keep the *Ember*, and have at least a quarter of the sleepers living on Eden | Humanity has a living second world, at war but alive |
| Ashes of Eden | Take the Pyre and fire it in Act V | The harvest fleet burns, and so does Eden. Humanity survives aboard the *Ember*, carrying the weapon home over a world of ash |
| Beyond the Pale | Abandon Eden and run the *Ember* deeper into harvested space | The sleepers survive, the settlements do not; the last fire goes looking for another dark |
| Last Ember | Sacrifice the *Ember* to draw the fleet away | The colony lives on Eden without a ship, a way home or a sky they can trust |
| Eden Endures (hidden) | Take the Aegis in Act IV, keep Takeda's trust high and Detection under 50 through Act V | The harvest fleet passes Harrow and never finds Eden. Humanity and the Aegis keep the world quiet together |

## Research tree

The four trees hold 52 nodes, counting both sides of each exclusive choice: 13 in Doctrine, 12 in Life Sciences, 14 in Precursor Engineering and 13 in Signals and Starcraft. Each tree has one exclusive choice at tier 2: picking one side locks out the other for that campaign.

**Costs.** Tier 1: 50 Data and 30 minutes. Tier 2: 200 Data and 3 hours. Tier 3: 600 Data, 100 Precursor salvage and 10 hours. Kindling Refit is the exception and takes 50 salvage: the crew only study Precursor joints to mend a human hull. There is one research queue; a tier 3 Lab adds a second. Every Precursor Engineering node is a breakthrough: it adds 2 Detection at once.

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
| Combined Arms | 3 | A squad with a vehicle gets +5% auto-resolve success; second gadget slot |
| Powered Armor | 3 | Powered armor for Sparks |
| Hot Drop | 3 | Cinders can drop into a hex under attack within 5 minutes, and two teams per drop |

**Life Sciences**

| Node | Tier | Effect |
| --- | --- | --- |
| Hydroponics II | 1 | Rations +10% aboard and on Eden |
| Field Hospital | 1 | Healing 25% faster |
| Deck Restoration | 1 | Decks 4 to 6 can be restored |
| Morale Programs | 1 | Mess Hall and Rec Deck effects +50% |
| Settler Charter | 2 | Settlements house 18 before Habitats; founding costs 200 Alloys |
| Family Units | 2 | +1 colonist per day while morale is 70 or more |
| Fortress Settlements or Open Frontier | 2, exclusive | Fortress: walls and turrets +50% garrison. Frontier: improvements build 50% faster and cost 25% less on new land |
| Ash Restoration | 2 | Ash hexes can be restored to grassland (300 A, 24 hours) |
| Eden Biome Study | 3 | Every crewed improvement or settlement centre on grassland, river or forest yields +10 Rations |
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
| Drone Hijack or Drone Purge | 2, exclusive | Hijack: Engineers take control of Motes. Purge: any EMP destroys Motes, and drones stop raiding the edges of held land |
| Uplink Override | 2 | A captured Uplink turns its Vigil to your side instead of silencing it |
| Shield Harness | 3 | A personal 3-point shield for every soldier |
| Spark Program | 3 | Sparks and the Spark Forge (after chapter 11) |
| Precursor Studies | 3 | Reveals the Vault; required for Act IV |
| Kindling Refit | 3 | Repair K-01 and K-02. 600 Data, 50 salvage and 10 hours; opens in Act II, with the Precursor Vault aboard |

**Signals and Starcraft**

| Node | Tier | Effect |
| --- | --- | --- |
| Emission Discipline | 1 | Dampener Core tier 3; the ship's base Signature halved |
| Damage Control | 1 | Repairs cost half and take half the time; the Pressure doors upgrade |
| Shield Capacitors | 1 | Shield Array tier 3 |
| Sensor Suite | 1 | Sensor Suite tier 3; probes show their scan timer |
| Stealth Plating | 1 | The Stealth plating upgrade |
| Point Defense II | 2 | Point Defense tier 3 |
| Rail Capacitors | 2 | Weapons Deck tier 3 |
| Strike Doctrine | 2 | The Strike array upgrade: precision, line and carpet strikes; +1 Charge |
| Gunship Refit or Ghost Refit | 2, exclusive | Gunship: Point Defense stops 15% more and Charge refills 25% faster. Ghost: running dark keeps 60% of production and the noise floor rises by 2 |
| Dampener Pylons II | 2 | Dampener Pylons cover 2 rings of hexes |
| Long Orbit | 3 | Hiding costs half and lasts 36 hours |
| Reactor Overhaul | 3 | Reactors +20% Power; power surges no longer become fires |

A node either takes effect at once (for example Hydroponics II or Field Hospital) or unlocks something that is then bought with Alloys: a room's tier 3, a ship upgrade, a transport upgrade, gear or a vehicle. Tier 2 of a room never needs research. A room's tier 3 needs the node that names it; a room no node names needs any two finished tier 2 nodes (see M4 plan).

## Economy and balance

These are first-pass numbers for playtesting. The aim is a campaign of 6 to 8 weeks at three short sessions a day, with Act I done in the first week.

**Starting state after the prologue.**

- **Aboard the *Ember*:** 20 colonists awake (among them the command crews of K-01 and K-02, whose hulls made the hangar as wrecks, and the three Marines of the live-fire exercise, who start on the roster), 500 Alloys, 300 Rations, 100 Data, 0 Precursor salvage and 25 Cryo-stock.
- **Meters:** a Footprint of 0 (Aegis Alert 1). Signature and Detection start at the beginning of Act II, at 0 Detection and a noise floor of 8.
- **Rooms:** the Bridge, Quarters, a Reactor and Hydroponics, minus whichever module the prologue cost, plus the fixed Cryo Bay and Shuttle Bay.
- **Eden:** nothing yet. The Landfall Base is founded in chapter 1.
- **The Kindling log:** 2 Kindlings aboard as wrecks, 5 heard in Ashfall Canyon, 9 missing.

**Resources**

| Resource | Main source | Typical Act I income | Main sinks | Base cap |
| --- | --- | --- | --- | --- |
| Rations | Hydroponics aboard; farms on Eden | 120 per hour | 1 per colonist per hour | 1,000 |
| Power | Reactors aboard; power relay nodes | 100 per hour | 3 per room cell per hour | None; must balance |
| Alloys | The Salvage Bay aboard; mines on Eden | 80 per hour | Rooms, improvements, gear | 1,000 |
| Data | Labs, scouting, dig sites | 40 per hour | Research | 1,000 |
| Precursor salvage | Captured nodes, Aegis wrecks, missions | 15–60 per mission | Precursor research, Sparks, tier 3 rooms | 300 |
| Cryo-stock | 5 free per day, Kindling medical loads, store, ads | About 5 per day | 25 per standard wake of 5; speed-ups | 500 |

There is no other currency. Fuel is paid in Alloys (run orders, hiding), repairs in Alloys, and Charge is the Weapons Deck's stored shots (3 to 5, refilling 1 every 6 hours), not a resource.

Surface resources gather in each settlement's stockpile (cap 600 each) and reach the ship's stores on the next shuttle run.

**Population.** The *Ember*'s vault holds up to 200 colonists awake. Each settlement holds 12 to 30. Kindling recoveries add about 30 awake crew over Acts I and II. By the end of the campaign a well-run game has about 400 awake, with 40,000 still in cryo; the Mass Landing research and the endings count how many could be moved down.

**XP and ranks**

| Rank | Total XP | Missions to reach |
| --- | --- | --- |
| Recruit | 0 | Start |
| Private | 100 | 2–4 |
| Corporal | 250 | 5–8 |
| Sergeant | 500 | 9–14 |
| Lieutenant | 900 | 15–22 |
| Captain | 1,500 | About 25–35 |
| Major | Story or Legacy only | None |

Mission XP: Scout 20, Gather 25, Kindling recovery 40, Defense 50, Capture 60, Sabotage 60, Assault 100, plus 10 per kill. Hand-played battles give full XP and auto-resolved ones 0.8 times. Answering a boarding party gives each crew member or soldier who fought 10 XP.

**Signature (from Act II; per hour, recomputed on every change)**

| Source | Signature |
| --- | --- |
| The *Ember* in orbit | +3, less its Stealth plating; 0 while dark |
| Reactor cell aboard | +1 |
| Comms Array | +2, or 0 on tight-beam |
| Shuttle run | +1 for the hour of each run |
| Located Kindling wreck not yet recovered | +1 each, unless its crew were ordered to go quiet |
| Settlement | +2, plus +1 per 10 colonists living there |
| Mine | +2 |
| Habitat, Landing Pad, Turret Nest, Sensor Mast | +1 each |
| Power relay node | +1 |
| Fabrication vault node | +3 |
| Dampener Core aboard | −3 / −6 / −10 by tier, when staffed by Engineers |
| Dampener Pylon | −2 in its hex and the 6 around it |
| Sensor-dampener node | −4 in its hex and the 6 around it |

**Detection (from Act II).** Every hour Detection rises by 0.1 for each point of Signature above the noise floor, and falls by 0.25 while Signature is at or below it (twice as fast while dark). A colony at 12 against a floor of 8 gains about 10 Detection a day; a quiet colony loses about 6 a day.

**Spikes (added to Detection at once)**

| Action | Detection |
| --- | --- |
| Assault mission | +3 |
| Capture or Sabotage mission | +2 |
| Gather mission | +1 |
| Scout, Kindling recovery or any Silent mission | 0 |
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
| Settlement (its centre and the 6 hexes around it) | +6 |
| Other held hex (an improvement beyond the ring) | +2 |
| Captured Aegis node | +3 to +5 (see Eden: the territory board) |
| Soldiers on the roster | +1 per 2 |
| Spark | +3 |
| Vehicle | +1 |
| Destroyed Foundry | +4 (the Aegis remembers) |

A typical Act I colony (the Landfall Base, 4 improvements beyond its ring, one captured node and 8 soldiers) sits at about 21, so it is Watchful by the end of the act. A wide Act III colony with four settlements, 25 hexes beyond their rings, five nodes and 20 soldiers is near 105, Mobilized and close to Purge.

**Timers.** Missions take 5 minutes to 6 hours, builds 5 minutes to 8 hours, research 30 minutes to 10 hours, healing 30 minutes to 24 hours (2 hours for incident injuries), and the shuttle runs every 3 hours.

**Incident pace (first pass).** In Act I a player should see about one Vigil lance every one to two days and a fire now and then from overclocking. By Act II, with Skiff boardings, about one or two incidents a day; by Act IV, three to five. These are targets for tuning, not rules (see Open questions).

**Free-to-play economy**

- Cryo-stock is the only premium currency. It buys colonists and speed-ups; prices are set during soft launch.
- Rewarded ads: up to 5 a day, each giving 5 Cryo-stock or cutting one timer by 30 minutes (never more than half of it).
- Options to test: a one-time starter pack and a monthly supply pass that gives Cryo-stock daily.
- No paid weapons, soldiers or stats. The whole campaign can be finished without paying.

## Web and mobile design notes, MVP scope

**Platform.** A single responsive web app (HTML5 canvas or WebGL for the colony cutaway; DOM for menus), touch-first with mouse and keyboard parity. Save state to the cloud, with a server-side clock for offline progress so timers cannot be cheated by changing the device time.

**UI rules**

- Every core action reachable in two taps from the vault or the Eden board.
- One grammar everywhere: tap a thing, a sheet opens, and every action shows its cost or the reason it is unavailable.
- Portrait layout on phones, wide layout on desktop; the same screens, rearranged.
- Tactical battles use large tap targets and a confirm step, never drag-only.
- Notifications for mission returns, squads in contact, counterattacks, incidents and Detection thresholds, opt-in only.

**Art and audio direction.** Human military sci-fi at the look and quality bar of XCOM 2 and Halo: Reach / Infinite, on an XCOM-style tactical board (detailed in Art direction, audio and accessibility), with a cold blue palette for the ship and rust orange for the planet. Precursor structures and Aegis constructs glow teal; the Pale bring a cold sodium-amber. Sparse, low synth score with long silences; a distinct sting for Aegis presence and a lower, colder one for the Pale.

**MVP (first playable, milestone M3)**

1. The *Ember*'s vault: the M2 colony redrawn as the ship's decks, with 8 room types, 5 resources and deck restoring.
2. 20 colonists with traits, jobs and morale, one population shared by the ship, Eden and the roster, and the shuttle between ship and surface.
3. Eden's territory board: about 40 hexes of Ashfall Canyon with terrain yields, the Landfall Base, held land that grows one improvement at a time, crewed improvements and Aegis nodes.
4. Scout, Gather, Capture and Assault missions with travel time; squads of 4 to 5 from the roster; auto-resolve with the scouting boost; the M1 battles on large maps for hand play.
5. Footprint and the Aegis Alert (tiers 1 and 2) with counterattacks on thin hexes and Defense missions; shuttle interception with run orders and transport upgrades.
6. Act I story: 12 events, Sgt. Hale, the Kel-Vas boss, the first vault incident (the prologue's lance and fires) and an ending screen.

**Next after MVP:** vault incidents in full, the Signal (Signature and Detection) with Act II, Cinders, research trees and officer trust, more settlements and regions, then Acts III to V.

**Open questions for you**

- [ ] Free-to-play with timers, or a premium one-time purchase with no monetization pressure? Free to play. Players can purchase more cryo stock or watch ads to gain more.
- [ ] Persistent single-player only, or a shared planet with other players' colonies? Persistent single player only
- [ ] Is the Halo and XCOM influence a tone reference only, or should unit and enemy design stay clearly original? (This draft keeps everything original.) Unit and enemy design as well as campaign story are based on those games
- [x] Preferred art style: pixel, low-poly isometric or painterly 2D? Which fits Halo and Xcom styles best? Pixel/low poly isometric? Sci fi theme. **Settled: 2D pixel art** (see Pixel art direction).

## Pixel art direction

**Decision.** *Ashes of Eden* switches to 2D pixel art. The style test (src/game/pixel, `pixel-lab.html`: a Rifleman, an Aegis Sentinel, Eden battle tiles and a Quarters cutaway) was approved, and its renderer and look are the reference for everything below. This section **supersedes** the 3D-baked and chibi notes under Art direction (Rendering approach, the chibi figure rules, the per-class 3D looks, the sprite-sheet bake). Those notes are kept, marked superseded, as the record of the earlier direction; the parts of them that are about *what* things are (class identities, Aegis shells and teal seams, the colour hierarchy, battlefield presentation, accessibility) still hold, only *how they are drawn* changes.

**Scope.** Pixel art covers battle units, characters, the Eden war table, the title, portraits and icons. Ship rooms stay cutaways, now in pixel art **with a depth effect** (parallax layers, as in src/game/pixel/room.ts). Missions still play XCOM-style on the isometric grid. Soldiers are about 48 px tall in stocky power armour.

**Style rules**

- **Palette discipline.** One master palette (src/game/pixel/palette.ts), index 0 transparent. Colours come in short ramps of 3 to 6 tones per material, darkest first, hue-shifted (cool shadows, warmer lights), never pure black. New colours are appended (indices never move). A unit sheet uses at most ~40 colours (squad) or ~30 (enemies). No gradients, no dithering, no anti-aliasing, no alpha except the cloak shimmer, unit shadows and UI.
- **Outline.** A 1 px outline in the shared deep blue-black (`OUTLINE`) around every unit and prop silhouette; inside, only *selective* lines: where one part overlaps another, the part behind gets a 1 px seam in its own darkest tone. The cloaked Stalker's outline is its ghost tone.
- **Light.** Fixed in screen space, from the upper left and toward the viewer, for everything (units, props, rooms). 3 to 5 hard light bands a material; top and left edges of big plates catch a rim tone. Emissives (visors, seams, muzzle flashes) are fixed tones that ignore the light.
- **Sizes.** Unit cells are 64 x 64 px (feet anchor at 32, 55) for small units; Marines (about 55 px tall) take 80 x 80 with the feet at 40, 66; taller or wider units take bigger cells in multiples of 8 (a Sentinel 80 x 88, a Bulwark 96 x 88, a Breaker 128 x 112, the Plough's core 160 x 192). Battle tiles are 64 x 32 diamonds (the battle's own `TILE_W` x `TILE_H`). Rooms are 176 px a cell, 148 px tall (the colony's footprints).
- **Integer-only scaling, NEAREST filtering.** Everything is painted at 1x and only ever shown at whole-number scales with nearest-neighbour sampling, at whole-pixel positions. No fractional zoom, no rotation, no smoothing.
- **Readability at 1x.** Each class and each enemy must read at 1x by silhouette first, then weapon, then colour. Faction palettes never overlap: the squad is gunmetal plates with class accents (blue, gold, red, brown, green, orange) and cyan-family visors; the Aegis pearl, violet and teal; the Pale bone white and ash grey over oxblood sinew with a pale chartreuse drain glow.
- **Original designs only.** As before: inspired by the tradition, a copy of nothing.

**The rig pipeline (sculpt then pixel).** Units and props are not hand-drawn frame by frame. Each is sculpted once as a few dozen solid primitives (rounded boxes, ellipsoids, capsules, subtractive cuts) in model space, posed by parameters (feet, knee bend, weapon hold, lean), and sampled once per pixel centre through the battle's exact 2:1 isometric camera (src/game/pixel/rig.ts). The result is then treated as hand pixel art: quantised to the material's ramp, despeckled, seamed, rim-lit and outlined, and hand-authored pixel decals (pauldron markings, vents, crosses, hex lattices) and emissive overlays (muzzle flashes) are stamped on, only where the surface faces the viewer. So all 8 facings and every pose come from one description with correct handedness (no mirroring), and a new unit is a model plus a pose function. Rendering is deterministic.

**Battle units (P1, done).** `src/game/pixel/atlas.ts` bakes a unit kind into one indexed sheet: 8 screen facings across (the battle's facing index, 0 toward the camera, then clockwise on screen) by 17 pose rows: idle (4 frames), walk (6, two steps in 360 ms), aim (1), shoot (3: the muzzle flash, the recoil, the settle), hit (1) and downed or destroyed (2). Every art kind the battle uses maps to a pixel kind (`PIXEL_KIND_OF_ART`); Kel-Vas and the four Pale units have their own. The six classes are kits on one Marine body:

| Class | Plates / accent / visor | Silhouette and kit |
| --- | --- | --- |
| Rifleman | gunmetal / UTSC blue / cyan | crested helmet over a tall wraparound visor, domed blue pauldrons in three layers, a power pack with two upright cells, blocky battle rifle across the chest |
| Marksman | gunmetal / ranger-brown duster / cyan | wide-brimmed helmet, twin goggles and a respirator canister, open duster that flares past the legs with a bandolier, leather boot cuffs, a long scoped rifle held up past the shoulder |
| Heavy | gunmetal olive / red / red | flat-topped bucket helmet with a T-slit sunk between big signal-red slab pauldrons (the class colour; the rest is olive with a light lit edge), double-plated greaves, a footlocker of a pack with a drum feeding a rotary gun held at the hip |
| Engineer | khaki / orange / orange | utility helmet with a band visor, work lens and headlamp, a jointed tool arm reaching over the shoulder, a drone docked on the pack, a tool roll on the thigh, pump shotgun |
| Medic | field white / green / green | smooth dome with a big faceplate, green crosses on the shoulders and helmet and a big one on the wide white medical pack (never red), two gas bottles standing past the shoulders, a field case at the hip, a black SMG |
| Scout | charcoal / gold / gold | small helmet swept back to a fin with a chevron visor, slim build, one gold pauldron, a scarf, a whip antenna taller than its owner, chest magazine pouches, a carbine that is half suppressor |

**The squad's plating (as built).** The Marines were redrawn on a taller, heroic body (src/game/pixel/soldier.ts for the body and poses, soldierKit.ts for kits, helmets, packs and weapons): a near-black under-suit that shows at every joint, long legs with a flat-faced thigh, an angular knee cap, a greave that flares to a heavy boot, a waist, one large clean chest plate with a lit top edge, and broad pauldrons. Leg plates sit a tone under the rest and the leg behind another tone under that, so the eye goes to the visor, the shoulders and the weapon first; each class differs below the waist too. The rig's *plate shading* (`RenderOpts.plate`, off by default, used only by the squad's units) adds cast shadows under pauldrons, chin and weapon, harder tone bands, a reserved top tone for glints and dark seams between parts. Weapons share one gun-steel ramp and carry a charge strip in the class's visor colour. The walk counter-swings hips and shoulders, a shot kicks through the shoulder over three frames, and a downed soldier props on an elbow with a knee drawn up and two red beacons. Cinders are the same soldiers sooted a tone down under charred drop plates: a second shell on each pauldron, a scorched brow and collar, a heat shield with two fins and the ember chevron. The recon drone, turret kit, Field Turret, Mule and Bulldog (support.ts) are sculpted from the same steel, leather and plate. A Marine's strip and tracers use fixed head and chest marks, so antennas and tool arms never lift them. No palette entry was added.

The Rifleman's blue pauldrons are the approved style test; the UI's class accent for the Rifleman stays gold (`classAccent`). Rank and squad tints are an index remap at bake time (`rampSwap`).

**The enemies' second pass (as built).** Every Aegis construct, Kel-Vas, the Plough and the four Pale units were sculpted again (`constructs.ts`, `aegis.ts`, `plough.ts`, `pale.ts`), and the rig gained three options that are off for everything else: plates and blades that narrow or flare to one end (`endScale`), a darker lower edge on a plate (`under`), and cast shadows with depth (`shade.ts`). Rules the art now follows:

- **Aegis:** pearl plates over a dark violet frame, the top-left planes bright enough to stand off grey rock at 1x; teal light only as readable shapes in the gaps, and an eye that differs by type (the Sentinel a chevron visor, the Lancer one round lens, the Bulwark a wide slit, the Mote nothing but its eye). Posture says the role: the Sentinel is a wall with a shield, the Lancer a tall marksman, the Bulwark all shoulders with its core open at the back, the Breaker a tripod under a cannon longer than its hull, the Castellan robed in blades before an unbroken halo, Kel-Vas horned, mantled and carrying a greatblade.
- **The Pale:** bone plates over dark sinew, limbs that bend the wrong way, a hollow where a face should be, and the chartreuse glow only where they feed or listen.
- **States read by shape, not only colour:** the enraged Bulwark stands its shells open and grows horns, the crippled Breaker sits beside its snapped leg, the Plough's hurt leg burns through a torn shin and its opened core shows the heart.
- **Hit and destroyed:** a hit draws a split on the side we see (light behind a shell, dark sinew behind bone). A fallen construct lies whole in its dark frame while its plates slip off it (`comeApart`); a Winnower falls open round its stump and a Thresher draws its legs in. Their light goes out.
- Walks are posed from a phase of 0 to 1, so the number of walk frames is only a number in the frame table.

**Phased rollout**

| Phase | Content | Notes |
| --- | --- | --- |
| P1 | Battle units: the six classes, the Field Turret, every Aegis unit (and the cloaked, enraged and crippled looks), Kel-Vas, the four Pale units | Done, and wired into the battle: atlases are prebuilt files (`npm run build:pixel` -> public/pixel/units/), loaded per kind by src/game/battle/pixelUnits.ts and drawn by UnitSprite |
| P2 | Battle tiles, cover props and biomes: every tile type and cover kind, walk-in buildings with roof cutaway, the Ashfall and Glass Flats, night and dusk moods as palette swaps | Done, and the battle's default board (the 3D board bake is `?art=3d` only): six prebuilt tile sets (`npm run build:pixel` -> public/pixel/tiles/), ground composed per chunk in the browser, see below |
| P3 | Portraits and icons: soldier and officer portraits (helmet on and off), class, rank, ability, item and research icons | Done: portraits 64 x 72, icons 16 px, tree emblems 24 px, made in the browser at load (~70 ms for all), see below |
| P4 | The Eden war table: hex map tiles, settlements, sites, fronts and markers | Done, and the war table's default (`?art=3d` keeps the 3D bake, `?art=2d` the placeholder): all 134 contract keys drawn in the browser (~0.3 s, in 12 ms slices), see below |
| P5 | The title: pixel key art of the *Ember* over Eden at dusk, with parallax layers | Done: painted by the title scene in a few ms (`?art=3d` keeps the 3D render), see below |
| P6 | Ship rooms as pixel cutaways with depth (parallax back wall, mid set, foreground frame) for every room, and the colonist sprites that live in them | Done: all 84 room variants, the cutaway, FX and per-colonist sprites painted in the browser (`?art=3d` keeps the 3D bake), see below |
| P7 | The *Ember* redesigned (title, the cutaway's outer hull and backdrop, the war table's model), the UTSC insignia, Steadfast and its fall, the plot strip and the prologue's ships, the Kindling in flight and its wreck (board marker, beacon fix, crash-site parcel), range drones | With M4j; see The *Ember* and Steadfast below |

**The *Ember* (redesign, M4j).** The flagship follows the design language of the big naval carriers of military science fiction (a long armoured hull, a low command citadel, a spinal gun in the prow, flank hangar bays, heavy engine blocks, gunmetal plate and stencilled hull numbers), in a silhouette and insignia of our own: it copies no existing ship and borrows no existing emblem. Seen side-on, as on the title, the plot strip and round the cutaway, it is one long body of nearly even depth (shape C, the owner's choice of Dec 26, 2026, drawn again the same day round a longer gun and a grid of 24 by 7 rooms), and it reads from bow to stern. Every place on her lies in one plan, `src/game/pixel/ember/shipPlan.ts`:

- **The Dawnbreaker:** her backbone. The breech stands amidships, three decks deep, where the forward rooms begin; the coil-ribbed barrel lies open along her middle deck, runs out between the two stepped jaws of the prow and ends in a muzzle far ahead of them. The coils glow ember orange as it charges. The ship is built round the gun, and the rooms give way to it. **CV-77** stands on the upper jaw.
- **Midships:** slab sides in armour belts with trenches between them, where pipes, ladders and conduits run. Three quarters of her length is rooms: ten columns aft of the armoured bulkhead with the lift, fourteen ahead of it over and under the barrel. She is cut away the same from stern to bow, so every cell of the grid is always seen in its place. Before the Fall the forward half is unfinished decks, over and under the barrel, with four numbered hangars among them, two over the gun and two under it, and four Kindlings standing in each; nothing can be built there, and a tap says so. After the arrival its sections are burned decks with the wrecks of the hangars in them, until each is cleared. Beneath, the cryo keel: a shallow armoured strongbox slung along her, with rows of tiny amber lights, one for every few hundred sleepers.
- **The citadel:** well aft, over the first rooms, three low steps built into the spine, each shorter than the one below, with a long band of bridge windows in the topmost and a few masts. It is never tall: she is a hull with a bridge on it, not a tower with a hull under it.
- **Aft:** two engine blocks, one over the other behind one cowl and hardly taller than the body, each with a barred radiator and a drive bell. The drive plume is short and blue-white.
- **Finish:** gunmetal grey plate on a four-tone ramp with darker seams and worn edges; panels of oxide-red primer where the yard never finished the paint; hazard-orange edges on hatches and cradles; white stencils: the hull number **CV-77** large on the prow, *EMBER IN THE DARK* and the flame on her back forward of the bulkhead, over the rooms, where no cutaway ever reaches them, deck numbers and no-step marks.
- **The UTSC insignia (ours):** the **Undying Flame**: an open ring, broken at the top, with a single upright flame-shaped blade rising through the gap, over a short bar. No eagle, wings, globe or star field. It reads at 16 px as a ring and a spike, and appears on her flank, the Kindlings' tail fins, the war table's frame and the title.
- **At pixel scale:** up to 300 art px long on the title (on a phone 60 to 75, whole, in the sky over the wordmark, the one place no button ever comes), 96 px on the plot strip, a 24 px model on the war table's orbit lane, and in the ship view as the hull round the rooms, at the rooms' own scale. All on the master palette with the 1 px outline, light from the upper left, and no gradients.
- **In a ship battle** she is the same ship as every day, from the same plan and the same painter, side-on with the bow to the right and the player's own rooms open in her. Her outline never depends on the rooms she has. In the opening she is half built, her forward decks unfinished round the wing's hangars; after the Fall she carries the wounds her save says, and a battle's damage opens wounds of its own on her plate, never over a room. In the way out of the slip only what she loses from the hull she starts with counts: what is missing before that was never fitted, and shows as bare frames. A battle opens on the whole ship, then closes in on the rooms (at once with reduced motion or a tap); F shows all of her and goes back.
  - **The enemy** is not in her sky. It is seen in a window of its own, top right on a desktop and across the top on a phone: a thin frame, plain dark sky, the word "Ahead", the bow to the left, towards her (`sensorWindow.ts`). It has a camera of its own, so nothing in it crosses the frame. It is solid on every screen: on a phone the harbour at Steadfast goes by in what the window leaves, over the *Ember*'s back and through her open decks (`openSky`).
  - **A shot is seen in two pictures**, one after the other (`crossing.ts`). What the *Ember* fires leaves level for the right edge of her view and comes into the window level from its left; what the enemy fires goes the other way and comes in from ahead, under the window, down to its room. The aiming lines go the same way. When a shot lands is the rules' business and the drawing keeps to it.
  - **The Dawnbreaker** fires along her, dead straight. The view glides out to all of her with open sky ahead of the muzzle, the beam runs off the right edge, and a moment later it enters the window and strikes; then the view goes home. With reduced motion the view stays where it is and the directions are the same.
  - **The Kindlings** launch from the hangars: the view goes there first, they drop out into the open, climb her flank to their station beside the window, and make their runs off the right edge and through the window's foot. Nobody ever flies in front of a room. After the Fall there are never more than two (K-01 and K-02).
- **Every day**, where the rooms are managed, the same painter puts her round them. The rooms keep their grid places and sizes and the view opens on them; while they are worked the camera keeps to them and a strip of the plate round them, and further out it opens evenly up to all of her, so nobody pans into the empty bow by accident. F and the Zoom button step out to the whole ship and back; there she lies clear of the bars, banners and buttons, room signs and badges are put away, warnings stay as small signs of one size, nobody is picked up, and a tap goes in to the spot it touched. She has one outline that holds all seven decks and all 24 columns, sealed ones included, so she never changes shape; what changes on her are pieces laid over it (the wing's hangars or their wrecks in the forward sections, the state of the gun, wounds). Sealed decks carry rime along ceiling and floor and a dim, broken emergency strip, so that from far off they read as dark decks and not as a hole.
  - **On her:** the shuttle bay and the sleepers' module stand on her flat back; each standing Point Defense room has a small turret over it (moved aside if a bay stands there), and flak climbs from it; a Skiff clamps to her back over the hull-ring room it boards; the Vigil passes over the forward guns, in open sky. All of these ask `src/game/colony/shipHull.ts` where her back is.
  - **What is open and what is whole** follows from the save as it is; nothing is stored for it (`hullLook`). In the slip and until the fight over Eden is done she is half built, without wounds. Her closed decks in the slip are unfinished, not burned (`yardDecks.ts`): bare frames open to the dock, cable drums, stacked plate, welders' screens, the two lowest with no plate at all. Work lamps light them until the dock's power goes, from the far end inward, and then only the red ones burn. They burn out hit by hit in the fight out of the slip, and are the dark, buckled decks of the colony from the jump on. From then on she has two big wounds for each deck below the two she starts with, which close as deck 3, 4, 5 and 6 are restored, and two for each forward section, which close as it is opened; every section opened also mends the gun a step. Up to three small ones over the rooms are open while rooms lie Wrecked, one for each, and close as they are repaired. A battle's damage is its own and leaves nothing here but Wrecked rooms.
  - **Round her:** the sky stands on the screen, not in the world: stars, and Eden as a great cap with the day in its upper left, over her back while the rooms are worked and behind her when all of her is seen. In the slip Steadfast stands there, and the dock is round her: its wall and columns behind, a floor with keel blocks under her, arms with numbered clamps on her back. What can be counted (the tower with the slip's number, a cabin, hoists, drums, heaps of plate, frame numbers) stands there once, over a wall that repeats without showing it. The lamps go out from the bow aft (in bunches when many are in sight), and after the jump there is only the dark and her own lamps.
  - **Cost:** a worker paints her in pieces (`everyday.ts`, `hullPaint.worker.ts`), and develops them, the screen takes them within a few ms of each frame, and the pieces outlive the scene. What is only seen from far off is kept at half its size, closed wounds give their memory back, and pieces out of sight are not drawn. Seen whole she is one picture scaled down once.

**Steadfast and the prologue's ships (M4j).**

- **Steadfast:** a grey-brown planet netted with yard lights and the orange glow of arms works, with the Cradle's ring of gantries in orbit. Its fall is a palette remap, not new art: band by band its colour drains to ash grey while the yard lights go out.
- **The Pale's ships:** long bone-white spines with hooked arms, no lights and no outline glow, only the pale chartreuse drain glow where they feed: the same palette as their ground units, at plot-strip scale. They are the first Pale art built; their ground force still waits for Act V.
- **UTSC ships:** the sparring frigate and the defense fleet in the *Ember*'s language (split prows, gunmetal, stencils), smaller and simpler.
- **The Aegis Vigil and its swarms:** the Vigil in the Aegis's pearl, violet and teal; its swarms as clouds of tiny teal-eyed drones.
- **A Kindling in flight:** a 16 x 8 px blunt arrowhead with twin engine glows, a chin gun and a tail fin carrying the Undying Flame and its number (the number itself is a UI label when the wing is selected, so it stays legible). The wing is a cloud of up to 16 that thins as numbers fall.
- **A Kindling's wreck:** on the war table, an amber column marker with a broken-wing glyph and the number (the beacon pulses; under reduced motion it holds steady), and a heard beacon's fix as a dashed amber ring decal. In battle, the crash-site parcel: a scorched furrow (a new ground surface), the broken hull as a full-cover run with a walk-in tear, a sheared wing (half cover), a burning engine pod (fire hazard), a debris scatter (half cover), the survivors' camp (tarp and crates), the cockpit with the black-box socket, and the cargo crate, all as rig models in the Ashfall, outskirts, farmland and glass palettes.
- **The plot strip:** a starfield band with faint range ticks, ships side-on, volley tracers, the Dawnbreaker's charge pips and beam, intent markers, and the lance-warning bracket reused on the struck rooms' sign plates.
- **Range drones:** the Mote and Picket atlases with an index remap (`rampSwap`) to hazard yellow and black with a white UTSC stencil; no new rigs.

**Battle board (P2, done).** Ground textures (src/game/pixel/ground.ts) are seamless 4 x 4-tile patches (256 x 64 px, painted with periodic noise) per surface and biome: dust, canyon dust, turf, rock, two field directions, glass, road, walk, lot (and its Vael deck), floor (and Vael floor), plus high-ground tops, side-face strips (plinth, mesa, bank, dais; earth and glass-rock for the board's edge) and hazard tiles (fire, energy, ditch). Cover, walls, roofs and biome runs are rig models (src/game/pixel/boardProps.ts): 25 props in 4 camera rotations (sandbags, crates, barrier, car, barrels, containers, generator, tank, van, truck, building furniture, boulders, outcrop, bales, pylon, shards, roof clutter) and 18 runs in 16 neighbour masks (human and Aegis walls, windows, inner walls, roofs with doors, solid blocks, canyon cliffs, hedges, stone and dry-stone walls, fences, Vael walls). Walls stand 22 px (low enough to see units behind them); roofs are separate sprites so the cutaway still fades them. Everything is packed into six indexed sheets (src/game/pixel/tileAtlas.ts, `PIXEL_TILES_VERSION`; ground, props, human, aegis, canyon, farmland; ~150 KB together); a biome loads three or four. In the browser (src/game/battle/pixelBoard.ts) the sheets are decoded back to palette indices and src/game/pixel/board.ts composes each 8 x 8-tile ground chunk for the camera rotation: natural surfaces fray into each other along noisy borders, paved ones get a dark kerb, natural ground a faint dashed grid, world-anchored stamps, contact shadows under cover, raised high ground 16 px up, the board's edge. Light moods, contact shadows and the fog of war are palette remaps (src/game/pixel/remap.ts), never alpha overlays; emissive ramps keep their glow at night. Chunks near the camera compose before the first frame, the rest in 10 ms slices. Textures are NEAREST-filtered. The shield bubble is the 2D one sized from each atlas's head height. The title key art was a 3D render until P5. Board art time on a mission battle fell from ~60 s (3D bake, swiftshader) to ~0.5 s.

**Portraits and icons (P3, done).** src/game/pixel/icons/ draws every portrait and icon the art contracts name as indexed pixel art and registers it under the same texture key, so no screen changed its keys. Icons are drawn in a small character grid (`ink.ts`): a letter is a material ramp, a material's top and left edges step one tone up and its bottom and right edges one down (light from the upper left), capitals are the brightest tone, and everything gets the 1 px dark outline. Sizes: portraits 64 x 72 (head and shoulders on a dark scanline panel with the speaker's colour as corner brackets and halo); ability, research-node, gear, class, rank, branch, tree-tab, trust-badge and incident icons 16 x 16; tree emblems 24 x 24; battle status marks 9 x 9; resource icons 14 (bar) and 8 (inline); tray icons 18. Ability icons are tinted by class (rifleman gold, marksman cyan, heavy red, engineer orange, medic green, scout blue), an aura has corner brackets and a passive a notch so the kind reads without colour; gear marks I to III show as one to three pips and a steel, blue or pearl band; research nodes take their tree's colour (doctrine gold, life green, precursor orange, signals cyan). Cast portraits: Hale, Okafor-Reyes, Takeda, Moreau (four expressions each) and Wren as rings and a voice trace; Kel'Vas has none (no key). Every soldier has their own bust, made on demand and seeded by their id (skin, hair style and colour, face shape, scars, freckles, stubble), in their class kit, with a class helmet variant (`soldier.portrait.<class>.<0|1>.<id>`); the squads list and the soldier sheet show it. Textures are pre-upscaled by a whole number to the size the painted art had (nominal size x device pixel ratio) and NEAREST-filtered, so screens that size by texture work unchanged; icon slots were snapped to whole multiples (32 px rows, 48 px node glyphs, 16 px badges, 64 px busts). Generation is fast (about 245 keys in 60 to 90 ms), so nothing is baked at build time. `?art=3d` or `?icons=painted` keeps the painted icons. Still painted: node and ability frames, the trust meter, briefing cards, battle FX sprites (decals, auras, shield dome) and room art (Eden icons became pixel art in P4). The story cards and endings of both acts are pixel art too (src/game/pixel/story): Act I's in a chunk of its own that a story screen waits for, each made when shown and released when put away. The palette gained two skin ramps (SKIN_LIGHT, SKIN_DEEP); `PIXEL_ATLAS_VERSION` and `PIXEL_TILES_VERSION` went to 2 and the prebuilt files were rebuilt.

**Eden war table (P4, done).** src/game/pixel/eden/ draws every key of the Eden art contract (src/game/eden/art.ts, unchanged: 134 keys, the same frames and anchors) as indexed pixel art; src/game/eden/pixelArt.ts registers them NEAREST-filtered under the same keys, so the map plan, hit testing and every interaction are untouched. One art pixel is 2 nominal map px, so each frame is painted at half its nominal size (hex tile 64 x 80, anchor 32, 52; model 64 x 64; decal 64 x 56; marker 32 x 40) and shown with `setDisplaySize` as before. Hexes are table plinths: a terrain top (flats, forest, canyon, mountains, glass, ash, coast with a shoreline per variant; hand-placed relief from the P3 ink kit plus painted peaks and mesas), a 3 px side and the outline, rim-lit on the back edges; fog is a dark static plinth with a faint holo rim. Settlements, improvements, features, story sites, walls and constructions are rig models seen through a top-down-tilted camera (`makeCam` in rig.ts: the rig renderer now takes any orthographic camera; the battle's default is byte-identical) with a contact shadow. Decals are hand drawn: rivers and roads as arms per hex side, held-land borders (blue edge and a WASH tint), the Aegis zone (violet dashes and hatch), contested fronts (hazard rim, red wash, broken-shield badge), selection (double visor ring), hover, pulse, order targets, intel scanlines, route dashes and salvage sites. Markers (squads, Aegis forces, battle and story beacons, strike warnings, launch and inbound pods, shuttles and dropships) are outlined columns with a ground ring, and the alert, pod, order, upgrade and lock icons and the intercept cards are pixel too. The table backdrop is a dark hull band with a holo grid. Integer zoom: the camera zoom snaps to whole device px per art px (`pixelZoomStep(dpr)` = 1 / (2 x dpr): quarters at dpr 2), zoom limits snap inward, pinch and the zoom buttons step one level, and hexes, markers and the map root sit on whole device pixels. The phone fit (~0.42) snaps to 0.5, so the west edge of a full map starts slightly off screen (pannable). The palette gained four translucent WASH entries (held land, zone fill, zone hatch, contested), the only alpha on the table besides contact shadows and the salvage ghost; indices did not move and the prebuilt files were re-encoded with identical pixels. Load: the war table was ready ~29 s after the colony on swiftshader with the 3D bake, ~4 s now (tap to war table 77 s -> 52 s; the rest is the colony's 3D rooms, P6).

**Title (P5, done).** src/game/pixel/title.ts paints an original dusk scene in five parallax layers: a banded sky with stars and a moon, the UTSC *Ember* in high orbit (hull plates, modules, habitat ring, running lights, a short drive plume), far mountains, Aegis precursor spires (pearl shells, teal seams, an arch and a faint beam), the glass plain, and a front ridge with four P1 Marines (heavy, rifleman, medic, marksman) looking out. It is painted at about 400 art px on the long side and scaled by a whole number (`titleArtScale`), portrait or landscape, and the layers shift by up to 3 art px with the pointer (not under reduced motion). The logo and menu stay text, so translations are untouched. Boot to title fell from ~5.4 s (3.8 s of it the 3D render, swiftshader) to ~1.6 to 1.9 s.

**Ship cutaway (P6, done).** src/game/pixel/ship/ paints the colony screen. box.ts is the one shared one-point perspective room box (room space X, Y on the back wall, z 0 back to 1 front, projected between the back rectangle and the front frame): ceiling slab, bulkheads with pressure doors, side walls, floor (plate, grate or tile), wainscot, ribs, lamp fixtures with hard-banded light pools, then the frame, tier pips and the tier 3 pearl trim. Every room type is a light family and a dressing on that box (rooms.ts): bunks and lockers, a galley, a caged reactor core, grow racks, a gantry claw over a pit, lab benches and sample chambers, shelving, medbay beds and a regen pod, the shield projector and its capacitors, a radar console, the barracks (CDC banner), the range's lanes and targets, rifle racks, printers and a robot arm, a furnace and press, the bridge's panoramic window and holo table. Furniture stays at the back (z up to ~0.3) so the crew always stands in front. Tier upgrades add furniture and trim (more racks, beds, lanes and printers, a second chamber, the tier 3 pearl and teal finish), so the 84 variants (16 types x their art tiers x allowed widths) read differently; the room's anchors (medbay beds, shield capacitors, lab holo spots) are the contract's. Depth: each room has window holes and a foreground layer (crates, cables, rails, drums, vines). The colony puts a tiling starfield with Eden's limb (space.ts) behind the holes, moving at 0.8 of the camera so it almost holds still on screen, and draws the foreground above the crew, shifted up to 4 px against the camera; both update only when the view moves. cells.ts paints the excavated empty bay, three sealed-hull variants (frost, debris, a fallen beam, a lit, weak or dead emergency lamp), the hull-ring surface, the deck slab, the lift (shaft, pit, car) and the hull ring's wall with its windows (the hull and the sky round it: "The *Ember*", "Every day"); overlays.ts the scaffolds (build and repair), the wrecked soot, fire, breach, surge, lance, shield charge lights, the lab's research overlay and the Vigil. An unpowered room swaps to a lights-out palette remap of its art instead of a tint. Colonists (colonist.ts) are rig models with the P3 portraits' skin and hair seeds (`soldierFace`, the named cast's faces), in an outfit by post (jumpsuit, hard hat, lab coat, scrubs, overalls, cook, officer, fatigues for soldiers, casual when idle): idle 2, walk 4, work 2 frames, 48 x 72, one sheet per colonist and outfit (~35 ms), painted before the first frame and again when someone changes post. Painting is fast (a room ~4 ms; all 84 in ~0.35 s in node), so nothing is baked at build time: src/game/colony/pixelArt.ts paints the cutaway and FX at load in slices and each room the first time the colony shows it (`PIXEL_COLONY_VERSION` documents the look). Everything is 1 art px per world unit, NEAREST-filtered; the zoom levels snap to whole device px per art px (`pixelZoomLevels`: 0.5 / 1 / 1.5 at DPR 2), the world container sits on whole device px and actors on whole art px. UI markers, sign plates and the icons keep their painters (P3 icons). Colony load (tap New colony to the scene ready, swiftshader) fell from ~49 s with the 3D bake to ~6 s.

**Ship battles and the opening (M4k K3, done; art only).** src/game/pixel/shipbattle/ paints the battle: three enemies as side-on cutaways bow left (the Pale cutter, the Aegis Vigil ring and the Aegis raider), five openings each whose shape says what they are (dome screen, long guns, round core, flared drive, three-celled bays) in three looks, with a target mark and a fire over them, four hull stages, moving parts and a twelve-frame death; shots, beams, hits, screens, the numbered wing, the jump; the slip at Steadfast, Eden and six story cards. index.ts is the contract (`shipbattleKeys`, `shipbattleArt(key)`, `battleKeys(need)`), src/game/shipbattle/battleArt.ts makes the textures in slices, and nothing of it loads before a dynamic import. ship/crewMotions.ts adds 27 motions and a carry in 80 x 88 px cells, made from the same body as the colonist sheet, with a second work motion for every room that takes crew. Every table names its `still` frame for reduced motion. The hangar deck is `HANGAR_DECK` with the board theme `hangar`. All of it moves on `pixel-lab.html?only=shipbattle`. The *Ember* herself comes from src/game/pixel/ember, and the enemy stands in its window (Pixel art direction, "In a ship battle").

**The new opening (M4k K4b, as built).** Rules in `src/shared/campaign/opening.ts` (and `hangar.ts`), numbers in `src/data/campaign/opening.ts`, screens in `src/game/opening`, save version 14 (old steps: the rooms trial is the slip at the same stage, the exercise and live fire its end, the Fall the escape, the ambush Eden or the lances). Steps: `slip`, `escape`, `eden`, `hangar`, `lances`, `orbit`; the colony's minute does not move until first orbit, so leaving costs nothing. A battle is taken only as its seed and log, replayed by the rules (`reportOpeningBattle`); sent twice, it counts once. Decisions where the text above is silent: the wing over Eden breaks when the Dawnbreaker fires, the Vigil is half down or at three minutes, and then loses a craft every 1.2 s (`EDEN_COLLAPSE`, data in the battle's setup); at Steadfast the drive catches when the hull reaches 2 (`catchAtHull`); a battle played by hand leaves no room below 70 and no more than three people hurt, and the three lanced rooms are patched first; Skip and the scripted players take the plain path, which leaves nothing, so chapter 1 begins exactly as it did under the old opening (`tests/campaign/chapterOneStart.test.ts`), with the lances at the minute and incident number they always had; Hale fights the slip's fire but cannot put it out alone; automatic or skipped, the hangar leaves nobody hurt; the Marines fight as two riflemen and a heavy and join the roster with a Marksman, as before. Skip takes the plain path to first orbit; the slip has no Reactor until the player builds it (the Power chip reads Dock power), and shows only Build and the ship's own tab; an account that has finished (read from its saves, and remembered on the device) is offered it on the first card. Dev link: `/?backend=local&opening=slip|escape|eden|hangar|lances|orbit`. Checked by `scripts/opening-check.mjs`.

**What still uses the 3D pipeline.** Nothing by default: after P6 every screen (battle board, title, war table, colony) is pixel art. The 3D paths are kept behind `?art=3d` (and `?art=2d` still picks the flat placeholders); no 3D code was removed. Removal candidates once `?art=3d` is no longer wanted: src/game/art3d/colony/ (the colony bake, ~260 KB of source) and the colony branch of src/game/colony/artSource.ts, then the rest of src/game/art3d/ (board, eden, title3d, units, hero, models, kit) with the other screens' `?art=3d` branches and the three.js dependency. src/game/art2d/chibi's colonist sheet still backs the placeholder art.

**Integration notes.** *(Done in P1: zoom levels are 1x, 2x and 3x canvas pixels per art pixel, 2x the phone default; the atlases are baked at build time, not in the browser, and a missing or out-of-date file falls back to a lazy browser bake.)* The battle camera zoom must snap to integer scales (1x, 2x, 3x by viewport), with NEAREST filtering and sprite positions rounded to whole pixels; the current free zoom and the 3D bake's fractional scales do not apply to pixel art. Baking is ray-marched, so each atlas costs 0.15 to 1.4 s in the browser (about 15 s for all 24 kinds): atlases bake lazily per kind (only the kinds on the map, the squad first), asynchronously behind the loading bar, stay cached across battles, and can be persisted as indexed bytes in the art cache keyed by `PIXEL_ATLAS_VERSION`. Frames carry no shadow: the battle draws each unit's contact shadow (`unitShadow`). The hit flash is a runtime white tint.

## Art direction, audio and accessibility

*Ashes of Eden* aims for the look and quality bar of **XCOM 2** (the tactical board, chunky readable units, saturated-but-grounded colour, strong sun and shadow) and **Halo: Reach / Infinite** (heavy layered armour, reflective visors, elegant glowing alien technology, cinematic dusk key art). The squad is human and military: plated body armour over fatigues, helmets and headsets, pouches and straps, rifles and machine guns with real-world silhouettes. The colony is built from familiar objects: prefab buildings, trucks, fences, crates, barriers and street lamps. The Aegis's constructs are smooth, pearlescent, digitigrade shells with teal emissive seams and hexagonal energy shields. The the Pale are their opposite: cold, industrial and functional. It must never look generic, procedural or "AI-made": every shape and colour has a design reason. Unit and enemy design is openly inspired by Halo, XCOM and Fallout Shelter, but every character, emblem and screen layout is our own: no exact copies of other games' named characters, armour sets, species, insignia, logos or fonts.

**Rendering approach** *(superseded by Pixel art direction: kept as the record of the 3D-baked and chibi direction; what each unit and faction is still holds, how it is drawn does not)*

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
- *(Superseded: pixel art is now the main style, see Pixel art direction.)* Pixel art is no longer the fallback; the low-res fallback is the same renders at a lower resolution.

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
| The *Ember* | A long, armoured UTSC carrier in the naval tradition, our own design: an even, slab-sided body, the Dawnbreaker as her backbone from amidships to a muzzle far ahead of a prow of two stepped jaws, a low citadel, four hangars over and under the barrel, a cryo keel and two engine blocks; gunmetal with oxide primer, hazard orange and white stencils (CV-77, the Undying Flame); cold blue interiors with warm sodium-lit habitat decks; the outside is set out under Pixel art direction, the vault cutaway in The *Ember*'s look and feel |
| Eden | Living land: olive and sage plains, rivers, alien forests, mountains; scarred by grey ash canyons and black fused glass. Human settlements are built from familiar things: prefab huts, tents, shipping containers, utility poles and cables, fuel drums, generators, flatbed trucks and jeeps, concrete barriers, chain-link fences, sandbag emplacements, crates and pallets |
| The Aegis | Smooth pearlescent purple and silver shells with teal light seams; no hard edges; energy shields that ripple hexagonally and flash when broken |
| The Pale | Bone-white and ash-grey, matte and colourless, long thin limbs with hooks, drills and siphons, a faint cold white glow and a trail of dust; no faces, no lights that blink, no sound. Their opposite is the Aegis's warm teal elegance. Their ships are drawn first, for the fall of Steadfast (P7); their ground units are new art when Act V is built |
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
- A client that gets a colony saved by a newer version of the game says so, offers to reload, keeps its unsent actions and sends nothing more; it does not play offline on the older cache either.
- Before the version 13 server, the deploy copies the colonies, saves and battles once into an unexposed `backup` schema; the migration says how to restore.

**Payments and ads.** Web payments through a processor such as Stripe. If the game is later wrapped for the App Store or Google Play, purchases must move to their in-app billing. Rewarded video ads come from a web ad network that supports HTML5 games.

**Performance budgets**

| Target | Budget |
| --- | --- |
| Frame rate | 60 fps on desktop, 30 fps on a mid-range phone |
| First load | Under 10 MB and 5 seconds on 4G |
| Later assets | Streamed by region and act |
| Memory | Under 300 MB on phones |

**Analytics.** Log tutorial steps (each prologue step and engagement exchange), session length, Kindlings located and recovered (which, when, Auto or by hand, days waited), every mission (type, manual or auto, outcome), soldier deaths and causes, Signature and Detection over time, incidents (kind, who answered, online or offline, losses), probes cut loose or finished, chapter completion times, research and faction choices, store views, purchases, ad views and the screen where each session ends.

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
| The Hollow (Act V) | **The Pale**: silent harvesters of bioavailability who leave ash and dust; probes at the hull, a landing force in Act V | New art when Act V is built |
| Four human factions with loyalty | Removed. The *Ember*'s officers lead departments and research trees, with trust instead of loyalty | Story and research only |
| The Lantern, the Wardens' Pact | Removed. The Archive and the hidden Eden Endures ending | Story only |
| Threat meter | **Footprint** and the **Aegis Alert** (the Aegis) from the start, which makes counterattacks more frequent and heavier as the player grows; **Signature** and **Detection** (the Pale) from Act II | Alert in M3d; the Signal in M4 |
| Canyon colony cutaway | **The *Ember*'s vault**, Fallout Shelter style; the same rules and rooms, redrawn as ship decks | Reskin in M3a; rules unchanged |
| Sector map with outposts | **Eden's territory board**: terrain yields, settlements, held land grown one improvement at a time, crewed improvements, Aegis nodes and garrisons | Rules in M3b1, reworked in M3b3; war table in M3b2 |
| Colonial Defense Corps; squads of 2 to 6 | **UTSC Marines**; 4 to 5 picked from a barracks roster | The battle code already takes any squad size |
| Skyfall Troopers | **Cinders** (Orbital Assault Sabotage Troopers, OAST) | Not yet in code |
| Vanguard Program | **Sparks**, built in the Spark Forge | Not yet in code |
| Turn-based orbital rounds | **Vault incidents**: Vigil lances, boarders and latched probes fought inside the cutaway by the rooms' own crew (an interim design of real-time-with-pause orbital encounters was cut in the cohesion pass) | Prologue incident in M3e; the rest in M4 |
| Heavy branch Bulwark, Marksman branch Sentinel | Bastion and Warden, because Bulwark and Sentinel are now Aegis units | Not yet in code |

**The cohesion pass (Dec 15, 2026).** With the vault and the first Eden rules built, the design was four games stacked on one clock: a Fallout Shelter vault, a Civilization map with worked tiles and growing borders, XCOM missions, and a separate FTL-style real-time-with-pause ship combat mode with its own crew stations, plus a "Fly it" shuttle minigame. Each was sound alone, but together they asked a phone player to learn four control schemes and two staffing systems, and the threat meters arrived all at once. The pass keeps the four genres but makes them one game. The vault is home and the other modes hang off it. Orbital combat is folded into the vault as incidents, so ship defense is room staffing. Eden becomes a territory board whose improvements are crewed like rooms and whose land grows only by deliberate building. The shuttle's minigame becomes a one-tap run order. Battles keep their large maps but are always optional, with an auto-resolve formula in which scouting is the lever. Act I shows only the Aegis Alert, and the Signal arrives with the Pale in Act II. One population, one set of resources, one clock and one interaction grammar are now written rules (see Cohesion: four modes, one game).

**The fall of Steadfast (Dec 19, 2026).** The owner gave the story a new opening. The game now begins at **Steadfast**, humanity's last bastion world, where the player takes the *Ember* through its last trials (the rooms, a fleet exercise and a live-fire battle) before the Pale arrive and the *Ember* is ordered to run while the fleet stays. Over Eden the Aegis is waiting, and the *Ember*'s swarm craft, the **Kindlings** (K-01 to K-16), are launched and shot down across the planet. Finding and recovering their crews is a core loop from the first hour: Kindling recovery missions replace the old Rescue missions; escape pods from the *Ember* and the falling Kindlings are scattered near the wrecks and picked up along the way. Each Kindling carries about 300 crew woken from the 40,000 sleepers (4,800 in all), and the losses in the ambush are heavy. The flagship is redrawn in the language of the big naval carriers of military science fiction, in our own silhouette and with our own insignia. What carries over: the old prologue's three-lance, save-one-room incident (`strikePrologue`) is now the ambush's last volley; the incident rules are the whole of the prologue's ship fighting, which adds one strip of screen (the plot strip) and three order cards, and is not the cut real-time combat mode; chapter 2's pod becomes Kindling K-03 with Hale; the Rescue battle type stays for taken crews. The Pale are seen once, at Steadfast, and are still first heard near Eden in Act II. Built in M4j.

## Production plan

The game is built solo with Claude, so the plan is a ladder of milestones with no dates. Each milestone ends at a gate, and the next one starts only when the gate is passed.

| # | Milestone | Scope | Gate: done when |
| --- | --- | --- | --- |
| M0 | Foundations | Phaser and TypeScript project, Supabase project, string-key setup, first data files (soldiers, weapons, enemies), automatic web deploys | The game boots on phone and desktop in every supported browser, and every word on screen comes from a string key |
| M1 | Battle prototype | XCOM-style turn-based skirmishes on seeded procedural maps (about 56×56) in four biomes (colony outskirts, Ashfall Canyon, Silverrun farmland, precursor site), with two mission types (Eliminate, Hack relay) and five difficulties. Fog of war, line of sight, half and full cover with flanking, high ground, hazards and destructible cover. Hidden dormant, patrolling and guarding pods with the pod reveal. Shot preview with hit, graze and crit chances. Overwatch, hunker, reload, medkit, revive and evac. Rifleman, Marksman, Heavy and Medic against Motes, Pickets and Sentinels, with strip and drop. Walk-in buildings with roof cutaway, cover shields and day, dusk and night moods in the simple 3D-baked art. Saved every player turn | Every listed rule works end to end in the browser and is covered by tests; bots stay in their balance bands; a skirmish is tense and fun in 4 of 5 playtests, played one-handed on a phone |
| M2 | Colony prototype | Cutaway with 8 rooms, 20 colonists, 5 resources, assigning, collecting, server timers, offline progress | Returning after 8 hours shows a correct colony report, and changing the device clock changes nothing |
| M3 | First playable | The MVP list above, in seven slices (see M3 plan): **M3a** the vault (done), **M3b1** Eden's rules (done), **M3b2** the war table (done), **M3b3** the territory board (done), **M3c** missions and squads (done), **M3d** the Aegis answers (done), **M3e** Act I (done) | Every slice gate below passes, and a new player finishes Act I without help and wants to come back the next day |
| M4 | Core complete | All classes and ranks, Cinders and the Drop Bay, Sabotage missions, the four research trees and officer trust; vault incidents in full (Point Defense, Shield Array, Armory arming, Vigil lances on their pass schedule, Skiff boardings, Covering fire); the Signal with Act II and the Pale's first sweep (Signature, Detection, dampening, act caps, Silent and Overwhelming force); more settlements and the Act II regions; store and rewarded ads; accessibility options. In ten slices (see M4 plan): **M4a** research and officer trust, **M4b** soldiers: classes, ranks, abilities and gear, **M4c** ship defense in full, **M4j** the fall of the bastion and the Kindlings (built fourth), **M4d** the Signal, **M4e** the ground war (Cinders, Sabotage and support), **M4f** Eden grows (the Act II regions), **M4g** Act II, **M4h** accessibility and polish, **M4i** the store and rewarded ads | Every slice gate in the M4 plan passes, and every system in this document works end to end through Acts I and II. A scripted Act II player finishes Act II; incidents in a simulated month stay within the Incident pace targets; Detection never passes the act cap before the finale; split invariance holds for incidents and the Signal |
| M5 | Soft launch | Acts III and IV, Sparks and the Spark Forge, running dark and hiding, whisper probe, shade cutter, chaff tender and lamprey incidents, the High Vigil set piece, analytics, balance pass, public web release to a small audience | 35% day 1 retention, 12% day 7 retention, stable economy |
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

### M3 plan: first playable

M3 turns the vault into the first playable campaign: the *Ember*, Eden's board, missions and the Aegis's answer, through Act I. It is built in slices, each playable on its own and ending at its own gate. The cohesion pass (see Redesign history) changed the plan after M3b2: Eden's rules are simplified to a territory board in a new slice, M3b3, and the Signal moves to M4 with Act II.

**What is built**

- **M3a, the vault (done).** The colony cutaway became the *Ember*'s decks with no rule or layout changes: sealed hull cells, deck bays and steel girders replace rock; the surface row is the hull ring, with viewports onto Eden and the docked shuttle; the backdrop is the carrier's hull over Eden; new Bridge and Salvage Bay art, and a 2D fallback to match. The wording moved to the ship (Bridge, Salvage Bay, Storage Hold, restoring decks) while string keys and ids stayed the same.
- **M3b1, Eden's rules (done).** A seeded 40-hex Ashfall Canyon (a radius-3 region plus 3 edge hexes: canyon, mountains, forest, glass and ash, a 7-hex river with its flats, two ruins, a power relay, a sensor dampener, and a Foundry and a stronghold 3 hexes out) with fog. Settlements with borders that grew by population and age, and worked hexes (one per 2 colonists); terrain and improvement yields into stockpiles (600 each); seven improvements (Farm, Mine, Habitat, Road, Landing Pad, Sensor Mast, Dig Site) paid from the ship's Alloys; colonists sent down and recalled; a shuttle run every 3 hours that carries people down and stockpiles up, leaving 6 hours of Rations. Eden runs as step 7 of the one-minute simulation, so offline progress and the server's replay cover it. Colonists on Eden or waiting for the shuttle are not crew (`isAboard`). Save version 2, with a migration. Every shuttle run gets through; interception is a stub for M3d.
- **M3b2, the war table (done).** Baked hex terrain, nodes, the Foundry and stronghold, improvements, the Landfall Base, fog, borders and the shuttle marker, with a 2D fallback and a key-contract test. The Map tab opens the war table inside the vault scene, sharing its session, clock and top bar: pan, pinch and wheel zoom, fit on open, tap to select. Hex sheets show terrain, yields and owners with their actions (and the reason when an action is unavailable); the settlement panel sends colonists down, recalls them and cancels the queue; a shuttle strip counts down on the server clock and previews the cargo; the report shows shuttle runs.
- **M3b3, the territory board (done).** Borders and worked hexes are gone. A settlement holds land (its centre and the 6 hexes around it, then every hex where an improvement finishes, taken by the nearest settlement and the older on a tie), stored per settlement and growing only when the player builds on a revealed hex next to held land (not ash, not inside an Aegis zone: 2 hexes round a revealed Foundry). Farms, Mines and Dig Sites take a crew of 2 colonists living in the settlement and make nothing without it; auto-crew fills crews Farms first, then Mines, then Dig Sites, in the order the land was taken, with Farms always first while the settlement is Hungry or the *Ember* holds under 6 hours of its Rations; a `crewOrder` action reorders the priority from the settlement sheet. The centre yields its terrain while 1 colonist lives there; unimproved held hexes yield nothing. Fog clears within 2 of a settlement centre, 1 of other held land and 3 of a Sensor Mast. Save version 3: the v2 migration holds every hex of the old borders and every worked hex, and loses no hex, colonist or stockpile; the old `work` action is refused by the rules and the sync parser, and a client drops it from its outbox on read. The war table draws held land as the blue territory, crew pips on improvements and a Build here action on edge hexes; the settlement sheet lists crews, free hands and the reorder buttons. The gate held at the bible's numbers (the Landfall player ends 3 days with 14 held hexes from 7, 12 colonists, never Hungry).
- **M3c, missions and squads (done).** Rules, battles and screens. The soldier roster, enlisting and standing down, squads of 4 to 5, the four mission kinds with travel by the board's own terrain costs, intel, auto-resolve with the formula, the hand-played battle on a large map and its written-back result are all in (see the slice table). The **Squads tab** is open: the roster (class, rank, XP to the next rank, HP, wound timer, status and where a soldier is out, then empty slots up to the roster size), a soldier sheet with stats, kills and gear and Stand down (with the rule's reason while out), and Enlist, a picker of crew sorted by fit for the class on the active tab that opens a confirm sheet naming the ship job the colonist gives up. A tapped hex offers Scout, Gather, Capture and Assault where the hex could ever take them, each disabled with the rule's reason; a choice opens the **briefing** (strongest ready squad pre-chosen, an Engineer put in for a Capture, doctrine and Auto or By hand cycled in place, the odds bar with every modifier, the intel and a nudge to scout first, travel out and back, time on target, loot, XP and the garrison as far as the intel shows it). On the table, a squad is drawn walking its route by the server clock, the dropship legs, the target decal (blue, amber while a battle waits), intel overlays and the battle beacon; tapping a squad or beacon opens the **mission sheet** (status, countdown, Fight or Continue battle, the result when heading home). A banner on the Colony and Map tabs says when a squad is at target ("Fight or wait: auto-resolves in N min") and opens the mission; an auto-resolved mission shows a toast and an after-action sheet (outcome, roll, casualties, loot, XP, rank-ups, delivered on return). The temporary battle button is gone. Pure view modules in `src/game/squads` are tested in `tests/squadsview`.
- **M3d, the Aegis answers (done: rules, art and screens).** Footprint (settlement 6, other held hex 2, captured node 3 to 5, soldiers 1 per 2, destroyed Foundry 4) sets the Alert tier at thresholds 0, 20, 45, 80 and 130. The tier rises at once and falls one tier per two days; Act I caps it at tier 2 and the Footprint above the cap is Pressure, one extra attack a day per 10 points (the act is `aegis.act`, which M3e sets). Counterattacks come every 24, 12, 8, 6 and 4 hours by tier, each seeded inside its period so the count per day is exact however time is simulated. Each warns 30 minutes ahead (50 with a Sensor Mast) on the weakest held hex (garrison against local pressure, Foundries nearby add to it). The force is scaled by 1.3 so a lone pair of riflemen no longer holds everything. At the warning the garrison is fixed: the stationed soldiers who have arrived (best five, healthy first) are locked to that strike, one strike each, and the garrison total at that moment is what Auto and the odds on the strip use; stationing, relieving and standing down at that settlement are refused until the strike is over. The force is pods of mote, mote and skitter, plus a walker at tier 3, a colossus at tier 4 and a hierarch at tier 5. The player answers Defend (stationed soldiers fight it by hand through the M1 battle, with the attack's id as the `missionId`), Auto (the garrison's odds, Partial intel in its favour, never deadly; also offered on the landed card) or Leave (the hex is Contested without a fight; a garrison already as strong as the force fights as Auto instead, and Leave asks to be confirmed within 3 seconds); unanswered, it auto-resolves Standard at contact. Auto pays soldier XP only to the defenders rolled, scaled by force over garrison, and none at the 95 percent cap. A hand defense puts the Turret Nests (static player-team turrets, always on Overwatch, 6 HP) and a Wall cover arc on the map, and the pods advance on the landing zone from turn 1; it lasts at least 5 plus 2 minutes per enemy unit (cap 20) and an abandoned open battle auto-resolves Cautious after 2 hours. A garrison is 20 plus 5 per colonist of militia, stationed soldiers (full on the settlement hex and the ring around it, half on the next ring, nothing beyond; a newly stationed soldier counts only after a 60-minute walk), a Wall (30) and a crewed Turret Nest (45), one bible point being 10 strength. Tuned over 14 simulated days and eight seeds: a player with two stationed soldiers and some fortification loses about 0.9 hexes a week with Auto odds near 67 percent, two soldiers alone lose about 3, and an idle player (no soldiers, never answering) about 3.8. A Contested hex makes nothing and its crew stop working; it gives 180 online minutes to raise the garrison to the force's strength; else it is lost with its improvement, and a lost settlement centre sends its colonists home aboard. Injured colonists are put back on a crew when they heal. The Alert sheet shows only a coarse cadence (about every N hours), and nothing without held land. Offline protection: the countdown pauses, no attack starts, and one waits to warn when the player returns; nobody dies offline, they are injured (2 hours off the crew lists) and Contested hexes wait. Shuttle runs roll interception from 5, 10, 15, 20 or 25 percent by tier, plus passengers 5, the Landing Pad -5, Burn -5 and Chaff -10 (and 5 more on the next run), with outcomes Evaded 40, Damaged 45 (a quarter to half of the cargo, an hour late) and Shot down 15 (cargo lost, everyone aboard hurt and, online only, a 10 percent chance each to die when the player acted or synced within the last 5 minutes, then a 300 Alloy, 6 hour rebuild that the player starts from the Shuttle Bay; nothing is spent for them). Armor plating and Countermeasure pods are bought at the Shuttle Bay now; the tail turret, escort drone and baffled hull wait for research. Turret Nest (150 Alloys, crew 2) and Wall (60 Alloys, border hexes only) are the two new improvements. Still stubs: the Vigil and dark-running interception modifiers, the second shuttle. Rules in `src/shared/aegis` and `src/shared/eden/shuttle.ts`, numbers in `src/data/aegis` and `src/data/eden/shuttle.ts`; the colony report lists attacks, Alert changes and interceptions. Save stays version 4 with defaults for older saves.

- **M3e, Act I (done: vault incidents and the campaign, with their art and screens).** Fire, Hull breach and Power surge per the incident table (Boarding, Lamprey and Probe exist as types with no triggers). Rules in `src/shared/vault`, numbers in `src/data/vault`; they run as step 10 of the simulation, seeded from the campaign seed, the minute and the thing they are about, so one jump equals any split. Every room has integrity 100 (`Room.integrity`, absent means 100); a room with an incident, or at 0 (Wrecked), is offline (`Room.down`: no output, no power drawn or made, so a surge on the Reactor drops ship Power). Answer per minute follows the bible formula, with engineering or combat skill by incident, the matching trait and the Bridge bonus (the Bridge has two Command crew slots from part 2, so the bonus is live). A room holds its crew plus up to 4 responders (`sendCrew`, who leave their jobs and go back when the room's incidents end); offline the Bridge sends up to 2 idle crew or aboard soldiers to each incident. Fire costs 5 integrity a minute and spreads once after 10 minutes to a neighbour on the same deck; a surge becomes a fire after 5 minutes; a room at 0 burns out and stays Wrecked until `repairRoom` (a quarter of its tier 1 Alloys, 30 minutes of one crew member's work, Engineers 50% faster); crew patch a damaged room at 20 an hour. A fire hurts crew 2% a minute each: the hurt leave the room (`injuredUntil`, 2 hours), heal faster in a staffed Medbay (patients within the Medbay's capacity heal 25 / 50 / 75% faster by tier; the overflow heals at the normal rate, never slower than with no Medbay) and are put back to work when well. **Incidents in Act I never kill, and offline nobody dies**: nothing in this slice can remove a colonist (deaths from boarders arrive with Act II). Triggers: `overclock` (a room's tray gains one hour of output at once; 25%: a fire, a surge in the Reactor or an injured worker; 8 hour cooldown per room, about +8% over three days of hourly collecting) and Vigil lances (`vault.vigils`, one pass per 8 hours at a seeded minute, 10% + 5% per Alert tier; the campaign switches a Vigil on with `activateVigil` and off with `silenceVigil`, and a new colony has none). A Shield Array charge blocks a hit and a Sensor Suite adds warning (`lance_warning`, 10 / 20 minutes by tier); both rooms are locked until the campaign calls `unlockRoom` (`vault.unlocks`, `RoomDef.gate`). The prologue's three strikes are `strikePrologue`: each room takes a lance and a big fire, the crew can only be sent into one room (`prologue_cut_off` for the rest), the Bridge picks the first room after 3 minutes if nobody does, the chosen room is held and the others burn to Wrecked. Save stays version 4 with defaults for older saves; the sync parser checks `sendCrew`, `repairRoom` and `overclock`; the colony report lists incidents, lances and repairs.

- **M3e part 2, the Act I campaign (done).** Rules in `src/shared/campaign` (`step.ts` is step 11 of the simulation, after the vault), text and numbers in `src/data/campaign`, prose in `en.json` under `campaign.*`. `ColonyState.campaign` holds the mode, act, chapter, phase (`prologue`, `chapter`, `hold`, `boss`, `complete`), the goals met, flags, irreversible choices, the story sites, the missions won, the unlocks, officer trust, the event deck, the wake and Hold the Landfall. Save stays version 4: a new colony starts `unstarted` (nothing changes until the client sends `beginStory` on first launch) and **a colony from before the story loads as a `sandbox`** (no prologue, every gate open, the Shield Array and Sensor Suite unlocked, nothing to show in the Wren panel). Gates (missions, Walls, Turret Nests) apply only in `story` mode.
  - **Prologue.** `beginStory` sets `aegis.act = 1`, switches the Vigil `v1` on (12 hours of grace) and strikes **Hydroponics, the Reactor and Quarters** (Quarters stand in for the Barracks until that room exists); the Bridge default is the Reactor. When the held room is chosen and the fires are out the prologue ends: each lost room sets a flag (`lost_<room>`) and a weakness once (Reactor: -60 Alloys; Hydroponics: -120 Rations; Quarters: -10 morale on everyone), and the rooms stay Wrecked until `repairRoom`. Offline, the Bridge picks and nobody dies.
  - **The Bridge** (`command_bunker`) has **2 Command crew slots** (`RoomDef.crewSlots`, `slotsOf`, `takesCrew`), filled last by auto-assign so it never takes hands from power, food or alloys.
  - **Chapters** are lists of goals checked from the state every minute and latched (`goalProgress`; `restored`, `founded`, `story`, `staffed` (80% of crew places), `crewed` (3 finished Farms, Mines or Dig Sites with a crew), `built`, `new_mine`, `choice`). Chapter 1: restore the three rooms, found the Landfall Base, hold the first drone pack (a tier 1 story attack that comes once 4 colonists live at the base, answered like any counterattack; a lost base is relaunched). Chapter 2 opens missions; 3 opens research, the briefings and the Shield Array; 4 opens Walls, Turret Nests and the Sensor Suite. The Salvage Bay goal is a Mine Shaft plus a Lab.
  - **Story missions** are ordinary missions on seeded hexes in Ashfall Canyon (`pickSites`: no feature, no river flats, no ash; one ring each, so a seed always has the same sites): the pod (a Scout, chapter 2: rescues Sgt. Hale and one survivor), the wrecked lander (an Assault, 3), the Sentinel line (an Assault, 4) and the canyon mouth (the boss, after the finale). `Mission.story` carries the site; `launchSite`, `storyGarrison` and `BattleSpec.story` (`{site, boss}`) are the handoff to the battle.
  - **Sgt. Kestrel Hale** is a unique named soldier (`Colonist.named = 'hale'`, a sergeant with 500 XP). **In Act I she cannot die:** where a mission or a defense would kill her she is gravely wounded for 3 days instead (`spareHale`, a `hale_wounded` event), and she cannot stand down.
  - **The wake** (`chooseWake`, chapter 4, 25 Cryo, irreversible, stored in `campaign.choices.wake`): 50 sleepers thaw in batches of 10, one batch every 6 hours, only while the ship and bases have beds (otherwise it looks again in an hour). **The ones you need** wake with +2 on their two best skills and morale 55; **the volunteers** wake at morale 85 with the Loyal trait.
  - **Events** (12, `campaign.events`): seeded gaps of 6 to 12 hours after the first at 8 hours; one card at a time; each has 2 or 3 choices with mechanical effects (resources, morale, XP, colonists, fog, officer trust, flags, healing) and a free safe choice. A card waits for the player however long they are away and takes its safe choice after a day.
  - **Hold the Landfall** (`startHold`, `holdSacrifice`) begins when chapter 4 is done and the player calls the night. Its clock counts online minutes only. Three story attacks hit the base at 10, 40 and 70 online minutes (tiers 2, 2 and 4). **The sacrifice rule:** the last wave is held only once one sacrifice has been committed, and each adds 260 garrison to the base while the night lasts: a **rearguard** (a soldier gravely wounded for 3 days), a **kill zone** (raze one improvement on held land) or **red-lining the Reactor** (a surge the crew must put out). Committing it while the last wave is breaking the base turns that wave back at once. **Sacrifice rules:** none can be committed before wave 2; the rearguard must be a healthy soldier stationed at the Landfall Base; a kill zone must be a producer (farm, mine, dig site) or a Turret Nest, never a road or a wall; red-lining the Reactor sets a redline that lasts until the night ends (the vault's incidents are paused, not answered, while the Hold runs). Story attacks open their warning like any counterattack (`beginWarning`), so the player can defend by hand, and normal counterattacks are paused during the night. **A base that falls resets the night, never the base**: losing the centre during the Hold calls `failHold` (the waves and contests are cleared, `attempts` rises, the story reports `hold_failed`) and nothing is destroyed or killed. The war table takes the night tint while the Hold runs.
  - *Changed by the hand-play pass (below, "Battles by hand"): in a battle played by hand Kel-Vas's attack is 2 to 4 and he calls 4 Motes.*
  - **Kel-Vas, Sentinel Prime** is in the battle engine (`BattleUnit.boss`, `cloaked`, `phase`; data in `BOSS_UNITS`): 30 HP, armour 1, attack 4 to 6, a 12-point **overshield that kinetic fire damages at half strength** (`KINETIC_SHIELD_MULT`; energy and explosives full), so a default squad of mixed soldiers can break it; at half health he **cloaks** (hidden unless a soldier is within 3 tiles, so he cannot be seen, shot or overwatched from farther) and calls **6 Motes** (a `boss_phase` event). Winning the canyon-mouth mission ends the act: `kel_vas_down` and `act_1_complete` are set, `completedAt` is stored, and the screen shows the cliffhanger (Wren translates one word: *quiet*) and "to be continued". Act II is not built.
  - Actions go through `applyAction` (`beginStory`, `answerEvent`, `chooseWake`, `startHold`, `holdSacrifice`), with shape checks in the sync parser and report lines (`story` entries). Selectors for the screens: `campaignView`, `objectives` (Wren's panel), `pendingEvent`, `storySites`, `openSiteAt`, `wakeView`, `holdView` and `isUnlocked`.
  - **Review fixes (M3e).** The prologue's default saved room is Hydroponics (weaknesses: Hydroponics -60 rations, Reactor -5 morale, Quarters -10 morale); the story starts with +300 rations, so an idle player is not Hungry after a day; 4 hours into chapter 1 the Bridge's damage control repairs the prologue's wrecks offline (Reactor, Hydroponics, Quarters). Goals gained `crewed 5` (chapter 2), `stores 300 Alloys` (chapter 3) and `thaw 40 people` (chapter 4). Hale's rescue sets `hale_joined`. A Wrecked room empties its crew (they are reassigned) and stays out of auto-assign; a striking colonist cannot answer an incident; `hydro_blight` needs a standing Hydroponics. Story missions cap their odds at 75% (the boss at 50%), shown on the briefing. A shuttle shot down while Alloys are under 300 can be salvaged: 100 Alloys and 12 hours. Fresh colonies show the Begin card first and the story starts when it is dismissed.
  - **The gate** (`tests/campaign/actOnePlayer.ts`, `gate.test.ts`): a scripted first-time player, three short sessions a day over 24 seeds starting at different times, finishes Act I in **14 to 20 sessions (median 15; the test requires a median of 15 to 17 and a maximum of 20)**, is **never Hungry** (0 minutes, ship or base, against a limit of 1 hour), and touches **two modes at most** in every session (the vault and Eden; it plays every fight on Auto, except the Kel-Vas fight, which it hand-plays in an extra battle session). Rules are tested in `rules.test.ts`, Kel-Vas in `kelvas.test.ts`, and split invariance for the prologue, incidents and every phase of the campaign in `invariants.test.ts`. *M4h: the gate's Kel-Vas is still a die roll; see M4h as built, the balance pass, for Kel-Vas fought in the engine.*
  - **The player builds as the app does** (the Build button's builder, beds counted for people aboard) and does what the screens ask when things go wrong: it posts two soldiers before calling the night and red-lines the Reactor when no rearguard is posted, waits for a Farm or Mine it can staff instead of laying Roads, gathers when the colony tip says Alloys have run out, and takes the salvage rebuild when it is offered to save a stranded ship. Two traps it found are closed in the rules: a shot-down first shuttle no longer leaves a story colony unable to pay for a Mine (the salvage rebuild above), and a ship with under a Mine's price in Alloys and nothing mining is told where to get more (`colony.tip.alloys`). Hold the Landfall cannot be locked out by losses: enlisting and posting are free, and a sacrifice given once the last wave has broken on the base turns it back whatever its strength (`tests/campaign/act1Traps.test.ts`).

- **M4a part 1, research and officer trust (rules done; art and screens are the later parts).** Save version 5. Rules in `src/shared/research` (`rules.ts` the queue, costs and locks, `step.ts` step 12 of the simulation, `salvage.ts`, `effects.ts` for the live nodes, `bonuses.ts` for battles), trust in `src/shared/campaign/trust.ts`, the tree in `src/data/research` (51 nodes: Doctrine 13, Life Sciences 12, Precursor Engineering 13, Signals and Systems 13; `slice` names the slice that gives each its full effect), numbers in `src/data/research/balance.ts` and `src/data/campaign/trust.ts`. Builder's choices where the plan left them open:
  - **Salvage** is a fifth stock, `StockId = ResourceId | 'salvage'`; `ColonyState.resources` is a `Stock`. Settlement stockpiles and shuttle cargo stay on the four `ResourceId`s, so salvage always goes straight to the ship's stores (cap 300, not raised by Storage Depots). Sources in M4a: a crewed Dig Site (each hour, 20% for 5 S, seeded by the hex and the hour), a held Fabrication vault (10 an hour), mission loot (Gather 5, Capture 15, Assault 20, a boss 60 in place of the table) and the Tail turret (5 on every intercepted run). Sabotage and boarding come with their slices.
  - **The queue** holds 3 waiting nodes besides the running one (2 running with a tier 3 Lab). A node is paid when it starts; queueing starts it at once if a place is free and it is affordable, otherwise the queue waits (in order) for the Data. A running node cannot be cancelled; a waiting one can be taken out. Tier 1 opens with the `research` unlock (chapter 3), tier 2 with `campaign.act >= 2`, tier 3 with act 3 (listed, locked). The chapter and act gates read `campaign.act` in every mode, so a sandbox colony stays on Act I's rules. Precursor tier 2 needs `vault.unlocks` to hold `precursor_vault` (opened by M4f). Act II chapters are numbered 5 to 8, so a chapter gate is `act >= 2 && chapter >= n`.
  - **Exclusive pairs** lock as soon as the other side is done, running or queued. A briefing never recommends one half of a pair. An officer recommends the first open, unclaimed node of their tree in table order; starting that node (queued while it was the recommendation, and while nothing else of that tree was queued or running) is +3 trust, so a tree queued in table order earns the advice bonus once.
  - **Breakthroughs**: every Precursor Engineering node is recorded in `research.breakthroughs` (`id`, `minute`, `act`); the `research_done` event carries `detection` (2 from Act II, 0 in Act I). There is no Detection meter until M4d.
  - **Live effects.** Hydroponics II: Rations x1.1 (ship Hydroponics and every settlement). Field Hospital: wounds heal 25% faster (Medbay patients, mission wounds). Deck Restoration: in the story a dig of layer 4 or deeper needs it. Morale Programs: the Mess Hall's morale bonus x1.5. Fortress Settlements: Wall and Turret Nest garrison x1.5. Open Frontier: improvements on land no settlement holds cost x0.75 and build in half the time. Damage Control: repairs cost and take half. Shield Capacitors and Sensor Suite open tier 3 of their rooms. Node Hacking: a hack takes 1 turn (`BattleSpec.bonuses.hackTurns`; M4b reads it). Tail turret, Escort drone and Baffled hull unlock with Ballistics I, Drone Hijack and Emission Discipline.
  - **Tier 3 rooms** (`Tier` is 1 to 3): catalog values per cell, Quarters 16 beds, Mess Hall +15 morale, Reactor 150, Hydroponics 240, Mine Shaft 180, Lab 80, Storage 2,500, Medbay 3 patients and 75% faster healing, Shield Array 3 charges, Sensor Suite warning 30 minutes. The upgrade costs 6 times the base cost per cell plus 20 S and takes 8 hours; it needs the node the tree names (`tier3NodeOf`) or any two finished tier 2 nodes. The Bridge, Shuttle Bay and Cryo Bay are not upgraded until M4b. The Colony screen draws tier 3 rooms with their tier 2 art and `roomActions.ts` still stops at tier 2: the screens part opens it (`tier3Lock`, `tier3Cost`).
  - **Trust**: `campaign.trust` is 0 to 100 per officer, all five start at 50 and a v4 save becomes 50 plus 5 per old point, clamped. Event points are x5; the 3 (advice), 1 (node done) and 10 (story choice) moves are in `src/data/campaign/trust.ts`. Low (30 or less) lengthens that tree's research by half (rounded up); 10 or less means no briefing. Okafor-Reyes, Takeda, Moreau, Wren and Hale bonuses as in the M4 numbers; Hale has no tree and no briefing.
  - **Act II start.** `startActTwo` (`src/shared/campaign/actTwo.ts`) sets the act and `aegis.act` to 2, the chapter to 5, the flag `act_2_started` and switches the Vigil `v2` on; `tests/campaign/actTwoStart.ts` (`actTwoStart(seed)`, `actTwoStartTo(seed, minute)`) plays Act I and then calls it. The dev URL `?story=act2` (`src/game/colony/devStory.ts`, dev builds on the local backend, an empty slot only) builds the same colony.
  - **For the screens part:** `researchView(state)` (the sheet, queue and locks), `briefings(state)`, `trustView(state)`, `tier3Lock`/`tier3Cost`, the actions `queueResearch` and `unqueueResearch`, the events `research_started`, `research_done`, `salvage_found` and `trust_changed`, report entries `research` and `trust` plus `ColonyReport.salvage`, and `STOCK_IDS` for a top bar that shows salvage. The gate: the scripted Act I player now queues one recommended tier 1 node a visit from chapter 3 and finishes 4 to 10 of them (median pace unchanged at 15 sessions). `tests/researchview` waits for the screen models.

**Slices**

| Slice | Scope | Gate: done when |
| --- | --- | --- |
| M3a The vault | Done (above) | Screenshots approved; the M2 gate and every M2 test still pass |
| M3b1 Eden's rules | Done (above) | Every rule has a test in `tests/eden`; save v1 migrates to v2 |
| M3b2 The war table | Done (above) | Every action is reachable in two taps from the board; the art key contract and view tests in `tests/edenview` pass |
| M3b3 The territory board | Done (above) | Every rule in the section has a test (`tests/eden/territory.test.ts`). Every v2 save fixture migrates with no hex, colonist or stockpile lost (`tests/eden/save.test.ts`). Split invariance holds for crewing and expansion (one jump equals any split, in `tests/colony/invariants.test.ts`). A scripted Landfall player (`tests/eden/landfallPlayer.ts`, gate in `tests/eden/gate.test.ts`) over 3 days, for every seed: the Landfall Base is never Hungry, grows held land by at least 4 hexes, and every finished Farm or Mine is crewed. The M2f day-one gate still passes |
| M3c Missions and squads | The soldier roster drawn from the one population (enlist and stand down); squads of 4 to 5 with a support slot; Scout, Gather, Capture and Assault launched from a hex, with travel time across the board; intel levels; auto-resolve with the formula, the scouting boost and the three outcomes; Manual launches the M1 battle on a large map (about 56 by 56 and up) of the hex's biome with intel marking pods and objectives, and writes the result back (outcome, loot, XP, injuries and deaths); the after-action report; Capture node as a battle mission type | Auto-resolve odds stay within their bands, checked by a simulation test over many thousand seeded rolls (`tests/missions/autoresolve.test.ts`). A colonist is in exactly one place at every minute (`tests/colony/invariants.test.ts`). A bot-played battle's result is written back exactly once and replays the same (`tests/missions/handoff.test.ts`). Split invariance holds for travel and resolution. A scripted squad player across 50 seeds succeeds about 20 points more often with full intel than with none. The screens' models (roster rows, enlist sorting, briefing, mission sheet, route interpolation, map plan with mission layers) pass in `tests/squadsview`; every mission action is reachable in two taps from the board (hex, then the kind) and from the banner (one tap) |
| M3d The Aegis answers | Footprint and the Aegis Alert (all five tiers, with Act I's cap at tier 2 and Pressure above it); counterattacks on the weakest held hex every 24 to 4 hours by tier, with offline protection; garrisons, Walls and Turret Nests; Defense missions (by hand, auto-resolved with the garrison as the squad, or left); shuttle interception with seeded rolls, outcomes, run orders (Standard, Burn hard, Chaff screen) and transport upgrades; injuries, not deaths, offline | Counterattack frequency follows the Alert table: over 30 simulated days at each tier, the count per day is within one of the table's cadence, the act cap holds, and Pressure adds its extra attacks (`tests/aegis/counterattacks.test.ts`). No counterattack starts offline beyond the one that waits. Interception rates over 10,000 seeded runs are within 2 points of the table for each factor and order (`tests/eden/interception.test.ts`). No offline run kills anyone (a property test over seeds and run times). Split invariance holds for counterattacks and runs |
| M3e Act I | The prologue as the first vault incident (Vigil lances, fires, room integrity, Wrecked rooms and repair, injury and Medbay recovery, offline answering by whoever is in the room); 12 Act I events, Sgt. Hale, chapters 1 to 4, Hold the Landfall and the Kel-Vas boss; the Wren objectives panel; the ending screen | A scripted Act I player (`tests/campaign/actOnePlayer.ts`, gate in `tests/campaign/gate.test.ts`), playing three short sessions a day, finishes Act I within 20 sessions for every seed (median 15 to 17), never goes a full hour Hungry, and touches at most two modes in every session. The prologue's incident saves exactly the room the crew were dragged into (`tests/vault/prologue.test.ts`). Split invariance holds for incidents. The human gate: a new player finishes Act I without help and wants to come back the next day |

**Not in M3:** research trees and officer trust (M4a); fatigue and squad presets (M4b); Point Defense, Skiff boardings and Covering fire (M4c); the Signal (Signature, Detection, dampening, Silent and Overwhelming force) and production priorities (M4d); Cinders, Sabotage missions, mission modifiers, mid-mission events and support options (M4e); more than 3 settlements and roads that link settlements' stockpiles (M4f); the store and ads (M4i). They arrive in M4 (see M4 plan). The Shield Array was built in M3e at tiers 1 and 2.

**M3 gate.** Every slice gate above passes, and a new player finishes Act I without help and wants to come back the next day.

### M4 plan: core complete

M4 finishes every system the bible places in Acts I and II, and ends with Act II, *The Quiet Frontier*, playable from Act I's last screen. It is built in ten slices, in an order that keeps the game playable after each one: progression first (research, then soldiers), because every later system unlocks through it; then the ship's defense; then the new opening and the Kindlings (M4j), which is built on the full incident set and changes where every scripted player starts, so it must land before later slices extend the gates; then the Signal, before anything that makes noise; then the tools of the ground war that make it; then Eden grows and Act II is told on top of all of it; then accessibility and polish; and the store last, so that nothing in the game is designed around it.

**Where M3 leaves off.** Read with the M3 notes above. What M4 starts from:

- **Stubs and hooks.** `runsDark` in `src/shared/eden/shuttle.ts` always answers false. (`vigilActive` became real in M4c: Vigils and hexes name regions.) `aegis.foundriesDestroyed` is counted, but nothing can destroy a Foundry. Boarding incidents are triggered from M4c; Lamprey and Probe incidents exist as types with numbers and no trigger. `campaign.unlocks` gains `research` and `briefings` in chapter 3, but no research exists. `campaign.trust` holds small counters (+1 per event choice), not the 0 to 100 meter.
- **Missing from the catalogs.** Precursor salvage is not a stocked resource (`ResourceId` is Rations, Alloys, Data and Cryo), so nothing that costs salvage can be paid for: the Dampener Pylon, the locked shuttle upgrades, tier 3 rooms. Rooms stop at tier 2 (`Tier = 1 | 2`) and at 11 types: there is no Barracks, Armory, Training Range, Fabricator, Foundry, Chapel, Point Defense, Comms Array, Dampener Core, Weapons Deck, Drop Bay, Hangar, Rec Deck or Precursor Vault, and the fixed Shuttle Bay and Cryo Bay are not rooms (the shuttle carries everything; Cryo-stock has no use but the story wake). The Bridge is fixed, so one squad is in the field at a time (`MAX_ACTIVE_MISSIONS`). Missions stop at Scout, Gather, Capture and Assault, with no gear (every soldier carries mark 1), modifiers, mid-mission events, support options, fatigue or presets. Eden is one region of 40 hexes with at most 3 settlements, no Dampener Pylon and no roads that link stockpiles.
- **Stand-ins in battle.** The battle engine has stats for four classes and three Aegis units. Engineers and Scouts fight with a Rifleman's body and their own rifle, and Lancers, Stalkers, Bulwarks, Breakers, Skiffs and Castellans all fight as Sentinels (`BATTLE_CLASS` and `BATTLE_ENEMY` in `src/game/battle/missionBattle.ts`). No soldier has an ability, and the Engineer's hack is a plain Interact.

**Fixes to M3, by slice.** Where the code and this document disagree, the document stands and the slice named here brings the code in line:

- **M4a:** `campaign.trust` holds small counters (+1 per event choice); it becomes the 0 to 100 meter (a save from M3 starts at 50 plus 5 per point). The Medbay's tier 3 (3 patients per cell, 75% faster) arrives with tier 3 rooms; the catalog's "at once per cell" is the rule the code already follows.
- **M4b:** the counterattack forces in `src/data/aegis/balance.ts` send a Breaker (`walker`) as tier 3's heavy and a Bulwark pair (`colossus`) as tier 4's "Castellan"; they follow the escalation table instead (a Bulwark pair at tier 3, a Breaker and a Castellan, `hierarch`, at tier 4). `DEFENSE_XP` is 30; it becomes 50, as in Mission XP. The stand-ins go: Engineers and Scouts get their own battle stats, and Lancers, Stalkers, Bulwarks, Breakers and Skiffs stop fighting as Sentinels (`BATTLE_CLASS`, `BATTLE_ENEMY`). The class branch ids `sentinel` and `bulwark` in `src/data/classes.ts` (shown as Warden and Bastion) become `warden` and `bastion`, with their string keys (no soldier stores a branch yet, so no save changes).
- **M4c (done):** `vigilActive` now reads the real Vigil: one that is active over the landing hex's region. Act II and later always apply it; Act I follows `VIGIL_INTERCEPT_ACT1` in `src/data/vault/balance.ts` (`'chapter3'`, the default: from the chapter that opens the Shield Array; `'from_start'`; `'never'`). Point Defense joins chapter 4's unlocks, and a colony already past chapter 4 (or in Act II) has it unlocked on load (`withPointDefense` in the migration). Save version 7.
- **M4j:** the prologue is rebuilt (see the M4j row). `beginStory` moves from first launch to the end of the Eden ambush, so the colony's minute is 0 until then; `strikePrologue` stays as the ambush's last volley with its flags, weaknesses and Bridge default; chapter 2's pod becomes the story recovery of Kindling K-03 (`hale_joined` is kept); Mission XP's Rescue 40 becomes Kindling recovery 40.

**How each slice is built.** As in M3: rules (Sonnet), then art (Opus), then screens (Sonnet), then a review (Opus) and fixes (Sonnet). The Build column says what each part covers. Rules live in `src/shared` with their numbers in `src/data`; screens' models are pure modules under `src/game`, tested under `tests/*view`. Every slice keeps every earlier gate green, the Act I gate (`tests/campaign/gate.test.ts`) above all, and a slice that changes the save bumps its version with a migration and a fixture test.

**The Act II start.** Until M4g tells the story, Act II's systems are reached through one start: `tests/campaign/actTwoStart.ts` (written in M4a) takes the Act I gate player's end state for each seed and moves it to Act II (the act, Detection at 0, the Vigil `v2` switched on), and the dev URL `?story=act2` builds the same colony to play. Every Act II rule in M4a to M4f is tested and played from it. A colony still in Act I never meets them, and a pre-story `sandbox` colony stays on Act I's rules (see Open questions).

**Slices**

| Slice | Scope | Build | Gate: done when |
| --- | --- | --- | --- |
| M4a Research and officer trust | Precursor salvage becomes a stocked resource (`salvage`, cap 300) with its sources (see M4 numbers). The four research trees (all 51 nodes, both sides of each exclusive choice) in `src/data/research`, with the queue, costs, act gates, exclusive choices and breakthroughs (recorded now, counted as Detection from Act II). Effects for every node whose system already exists: Hydroponics II, Field Hospital, Deck Restoration, Morale Programs, Fortress Settlements or Open Frontier, Damage Control, Shield Capacitors, Sensor Suite, Node Hacking, and the shuttle's Tail turret, Escort drone and Baffled hull; every other node is in the tree and takes effect in the slice that builds its system (each later gate lists its nodes). Room tier 3 (`Tier` 1 to 3, catalog values, 6 times the base cost plus 20 S, 8 hours) behind its node. Officer trust as a 0 to 100 meter, with its moves, thresholds and bonuses, and the officers' briefings. Save version 5 | **Rules:** `src/shared/research`, `src/data/research`, trust in `src/shared/campaign`, salvage in `src/shared/colony`. **Art:** the four officers' briefing portraits (the story's paint kit), node icons by tree, tier 3 dressing for the existing rooms. **Screens:** the Research tab (four trees, the queue, costs, every lock with its reason, an exclusive choice behind a confirm that names what it shuts), briefing cards, the officers' trust strip, salvage in the top bar | Every node's cost, gate and effect has a test (`tests/research/rules.test.ts`). An exclusive choice locks its other side for good. The queue runs offline, and one jump equals any split (`tests/research/invariants.test.ts`). Trust's moves, thresholds and bonuses (`tests/research/trust.test.ts`). Every v4 save fixture migrates with its stock, trust and rooms kept (`tests/research/save.test.ts`). Screen models in `tests/researchview/research.test.ts`; every node is two taps from the Research tab. The Act I gate still passes, and its scripted player, who now researches, finishes 4 to 12 tier 1 nodes by the end of the act |
| M4b Soldiers: classes, ranks, abilities and gear | Engineer and Scout become full battle classes (the stand-ins go). Abilities by rank (see M4 numbers), branches at Sergeant, the Lieutenant's command ability, respec. From Act II a squad needs a leader of Corporal or higher. Readiness: fatigue and squad presets. The Bridge gains tiers (1 / 2 / 3 squads in the field). Five military and craft rooms: Barracks (roster cap, fatigue recovery; soldiers aboard sleep there), Training Range, Armory (attachment slots), Fabricator (weapons, gadgets, recon drone, turret kit) and the armor workshop (the catalog's Foundry; see Open questions), with Mk I to III crafting into a shared armory whose marks feed the formula. The Aegis's ground units in battle: Lancer, Stalker, Bulwark pair, Breaker and Skiff (the Castellan is built and waits for Act III). Garrisons and counterattack forces follow the escalation table. Mission XP per the bible (Defense 50) | **Rules:** `src/shared/battle` (abilities, units), `src/shared/missions` (leader rule, fatigue, gear in the formula, squad slots), `src/data/classes.ts`, `src/data/gear`, the rooms in `src/data/colony/rooms.ts`, forces in `src/data/aegis`. **Art:** Engineer and Scout battle sheets in full (8 facings, idle, aim, downed), ability effects, the five Aegis units as constructs with battle sheets, the five rooms baked at three tiers. **Screens:** the soldier sheet's class tree and rank-up pick, loadout and the shared armory, crafting queues on room sheets, presets and squad slots on the Squads tab, an ability bar of up to 6 in the battle HUD | Every ability works and has a test (`tests/battle/abilities.test.ts`). The bots stay in their bands with all six classes (a careless squad wins under 10%, a competent one 35 to 55%) in `tests/battle/classBalance.test.ts`. Each new Aegis unit's behaviour and counter (`tests/battle/aegisUnits.test.ts`). Ranks, respec, fatigue, the leader rule and squad slots (`tests/soldiers/ranks.test.ts`); crafting and the armory (`tests/soldiers/gear.test.ts`). The auto-resolve bands still hold with gear marks (`tests/missions/autoresolve.test.ts`). Counterattack forces follow the escalation table at every tier (`tests/aegis/forces.test.ts`). A bot-played battle with every class and every new unit is written back once and replays the same (`tests/missions/handoff.test.ts`). Screen models in `tests/soldiersview` |
| M4c Ship defense in full | Regions: every Eden hex and every Vigil names a region (Act I has one, Ashfall Canyon), and `vigilActive` reads the real Vigil. Vigil passes shown on their schedule on the Ship status sheet. Point Defense (stops boarding craft; Covering fire); Shield Array and Sensor Suite at tier 3; Armory arming; Skiff boardings from Act II's chapter 7 (their share of counterattacks, online only like counterattacks, spreading toward the Bridge when unfought); deaths from boarders while online, never in Act I and never offline; the Chapel and the Memorial Wall; the Pressure doors upgrade (Damage Control). The incident pace targets measured and tuned | **Rules:** `src/shared/vault` (boarding, defensive rooms, arming, deaths), `src/shared/eden/shuttle.ts` (Covering fire, the Vigil hook), regions in `src/shared/eden`, numbers in `src/data/vault`. **Art:** Point Defense and Chapel rooms; a three-construct boarding party in the cutaway and a Skiff clamped to the hull; flak and Covering fire effects; the Memorial Wall. **Screens:** the Ship status sheet (defensive rooms and readiness, shield charges, each Vigil's next pass window), boarders on the room sheet (strength, armed and unarmed crew), Covering fire on the shuttle strip, the Memorial Wall in the Chapel | Incidents in a simulated month stay within the pace targets for every scenario (`tests/vault/pace.test.ts`). Every boarding rule (`tests/vault/boarding.test.ts`); defensive rooms and arming (`tests/vault/defenseRooms.test.ts`). Interception with the Vigil and Covering fire is within 2 points of the table over 10,000 seeded runs (`tests/eden/interception.test.ts`). **Nobody dies offline or in Act I:** a property test over seeds, start minutes and time away, from the Act I start and the Act II start (`tests/colony/nobodyDiesOffline.test.ts`, new here and extended by every later slice). Split invariance for boardings, arming and Covering fire (`tests/vault/invariants.test.ts`). Screen models in `tests/vaultview/shipStatus.test.ts` (left to the screens slice; the rules slice ships the read models they use, in `src/shared/vault/view.ts`) |
| M4j The fall of the bastion and the Kindlings | Lettered j because a to i were already named; built fourth, right after M4c, because it rebuilds the opening on the full incident set and moves where every scripted player starts. **The prologue,** *The Last Burn*: the Steadfast trials (rooms, the fleet exercise, live fire), the Fall, and the Eden ambush, with the campaign's clock starting at its end. **Ship engagements:** the plot strip, the exchange loop, the three cards (Fire the Dawnbreaker, Brace, Launch Kindlings), the three engagement scripts as data, volleys as ordinary incidents, and M3e's `strikePrologue` as the ambush's last volley. **Live fire:** the M1 battle on a hand-made Anvil range map (the one map smaller than 56 by 56), three Marines against range drones (Mote and Picket rules on training charges: a downed Marine is tagged out, never hurt); the three join the roster. **The Kindlings:** all sixteen, with their numbers and names, generated from the campaign seed at the ambush (300-crew headcounts and named command crews, fates with the heavy losses, loads, crash hexes by the region recipe); escape-pod clusters from the *Ember* and the Kindlings, found by reveals and picked up on the way or by a pod pickup; survivors' free wakes; recovered pilots' flight rating, the shuttle pilot slot and the Point Defense spotter; the states; beacon fixes and locating by any reveal; Kindling recovery missions on the board (Auto and by hand) in place of Rescue; the condition rule; black boxes and the swarm study in interception; the Kindling log; K-03 as chapter 2's story recovery. Act I's five Ashfall wrecks are fully playable; the Act II wrecks are generated now and are placed, heard and freed by M4d to M4g. **Save version 8:** a story colony from version 7 gets its Kindlings from its seed (K-03 Recovered if Hale has joined, Ashfall's others on fogged hexes away from held land, or Located if their hex is already revealed); a `sandbox` colony gets none and shows no log | **Rules:** `src/shared/kindlings` (new: generation, states, locating, recovery outcomes, condition, swarm study, the log's read model), `src/data/kindlings` (the recipe, loads, story crews), the prologue's steps in `src/shared/campaign` (`beginStory` moves to the ambush's end), `src/shared/engagement` (new, pure: exchanges, cards, charge, volleys resolved through `src/shared/vault`), the Kindling recovery and pod pickup missions in `src/shared/missions`, its mission type and the crash-site parcel in `src/shared/mapgen` and `src/data/mapgen`, the swarm study in `src/shared/eden/shuttle.ts`. **Art (P7):** the new *Ember* (title repaint, the cutaway's outer hull and backdrop with the empty cradles, the war table's model) and the Undying Flame; Steadfast and its fall; the plot strip with the sparring frigate, the defense fleet, the Pale harvest fleet, the Vigil and its swarms, and the Kindling wing; the wreck marker, beacon-fix decal and crash-site parcel; range drones by palette remap; the Anvil range map. **Screens:** the plot strip over the cutaway with its card row; the prologue's captions and cards; the Kindling log on the Ship status sheet; beacon fixes and wreck markers on the war table, two taps from the board to a recovery briefing; the after-action report's survivors, box and load | The prologue plays end to end, cannot be lost and resumes at the step and exchange where it was left (`tests/campaign/prologue.test.ts`); the colony's minute stays 0 until the ambush ends (`tests/campaign/prologueClock.test.ts`); the ambush still saves exactly the room the crew were dragged into (`tests/vault/prologue.test.ts`). Every card, the charge and every volley rule, and a scripted engagement ends the same however it is paced (`tests/engagement/rules.test.ts`). Generation over 500 seeds always gives sixteen Kindlings in the recipe's split, every wreck on a legal fogged hex of its region at least 3 from the Landfall hex and 2 from another, K-03 the nearest in Ashfall with Hale alive, exactly 4 Lost and 2 Taken (`tests/kindlings/generate.test.ts`). States, locating by each kind of reveal and the log (`tests/kindlings/states.test.ts`); outcomes, condition, loads and the swarm study (`tests/kindlings/recovery.test.ts`). The auto-resolve bands hold for Kindling recovery (`tests/missions/autoresolve.test.ts`), and interception with the swarm study stays within 2 points of the table over 10,000 runs (`tests/eden/interception.test.ts`). Kindling recovery maps generate for Ashfall Canyon, colony outskirts, Silverrun farmland and precursor site over 200 seeds each and never fall back (`tests/mapgen/kindlingRecovery.test.ts`). **Nobody dies offline, extended:** no Kindling crew member dies or changes fate while the player is away, and no Auto or failed recovery harms a survivor (`tests/colony/nobodyDiesOffline.test.ts`). Split invariance for locating, recovery and condition (`tests/kindlings/invariants.test.ts`). Every version 7 save fixture migrates with nothing lost (`tests/kindlings/save.test.ts`). The Act I gate still passes, counting sessions from the end of the prologue (median 15 to 17), and its scripted player now recovers at least 3 of Ashfall's 5 Kindlings by the end of the act. Screen models in `tests/kindlingsview`. The human gate: a new player goes from Steadfast to Landfall in about 30 minutes without help, and can say what the Kindling log is for |
| M4d The Signal | Signature, recomputed on every change, with local dampening per hex; the noise floor; Detection's rates, Act II's grace day and act cap; spikes; the Pale's recon sweeps; the Aegis's hatred of noise; the Silent and Overwhelming force doctrines (and the Suppressor attachment); the Dampener Core room, the Dampener Pylon improvement and the sensor-dampener node's local −4; the Comms Array with tight-beam; production priorities, with Quiet; located Kindling wrecks as +1 Signature each until recovered, and Go quiet on the Kindling log. Everything is hidden and inert while the act is 1: nothing done in Act I counts | **Rules:** `src/shared/signal` (new) and `src/data/signal`, with hooks in Eden, missions, research (breakthroughs) and the Aegis (the sweep's pause, the region boost). **Art:** Dampener Core and Comms Array rooms, the Dampener Pylon on the board, the Signature pulse overlay, a sweep effect over the war table's sky. **Screens:** the top bar's Signature meter with Detection under it (from Act II), the Signal sheet (sources, the floor, the rate per day, the next sweep), the Signature overlay on the war table, doctrines and their spikes on the briefing, spikes in the report, Wren's first-time Signal prompt | Every Signature source and dampener (`tests/signal/signature.test.ts`). Detection's rates and grace, and the act cap never passed by any player over 30 days at any Signature (`tests/signal/detection.test.ts`). Spikes and doctrines (`tests/signal/spikes.test.ts`); sweeps, the Aegis's pause and the region boost (`tests/signal/sweeps.test.ts`). In Act I nothing about the Signal appears in the state's meters, the report or the top bar (`tests/signal/actOne.test.ts`). Split invariance for Signature, Detection and sweeps (`tests/signal/invariants.test.ts`). From the Act II start, for every seed, Signature lies between 14 and 24; left alone, the colony meets the cap within 5 days, and with a Dampener Core, a Pylon and the dampener node it gains less than half as much Detection over 7 days. Screen models in `tests/signalview/signal.test.ts` |
| M4e The ground war: Cinders, Sabotage and support | Sabotage (Foundries and pylons; Castellans from Act III) with its battle mission type; freeing taken Kindling crews (a won Sabotage or Assault on the site that holds them, with the Rescue battle mission type for hand play; escape pods are part of M4j); mission modifiers (one or two per mission); mid-mission events (one mission in three) with Take Command; support options: orbital strikes from the Weapons Deck (Charge), Cinder reinforcements, Extraction and Medevac; the Drop Bay and the Cinders (the course, drops a day, no drop under an active Vigil, a drop to answer a counterattack); the Hangar and support units (recon drone, turret kit, Mule, Bulldog) in battle and in the formula. Hot Drop and the Strike array are Act III nodes and wait | **Rules:** `src/shared/missions` (Sabotage, freeing taken crews, modifiers, events, support, Cinders), `src/shared/mapgen` and `src/data/mapgen/missions.ts` (Sabotage and Rescue maps), `src/shared/aegis` (a Cinder defense), `src/shared/battle` (the drop landing, support units). **Art:** Drop Bay, Weapons Deck and Hangar rooms; drop pods and Cinder drop armor for all six classes; the recon drone, turret kit, Mule and Bulldog in battle; Foundry-core and pylon parcels; orbital strike and drop markers on the war table. **Screens:** support choices and costs on the briefing, the mid-mission event card (from the banner, one tap), the drop sheet (from a hex or a counterattack's strip), Drop Bay and Weapons Deck room sheets, Cinder training on the soldier sheet | Sabotage, Cinders, support, modifiers and mid-mission events each have their rules tested (`tests/missions/sabotage.test.ts`, `cinders.test.ts`, `support.test.ts`, `modifiers.test.ts`, `midMission.test.ts`). Sabotage and Rescue maps generate for every biome over 200 seeds and never fall back (`tests/mapgen/sabotage.test.ts`). The auto-resolve bands hold with modifiers and support. A destroyed Foundry clears its zone and adds 4 Footprint. An unanswered mid-mission event, and anything that comes due while the player is offline, takes its safe default. Split invariance for every new mission kind and the drop; nobody dies offline. Screen models in `tests/squadsview` |
| M4f Eden grows: the Act II regions | The board grows: Silverrun Basin and the Glass Flats (seeded, fogged, opened by Act II) and the Canyon rim on Ashfall's edge, which holds `v1`'s Uplink. The Vigil `v2` over Silverrun from Act II; pylons on the board; the settlement cap by act; roads that link settlements into one stockpile; the second shuttle (Settler Charter); the Shuttle Bay's tiers as the run's carry cap and the Cryo Bay's standard wake, both as sheets on the hull art, not grid rooms; Ash Restoration; the Rec Deck and the Precursor Vault; Silverrun farmland and precursor-site battles for the new hexes (their biomes exist in `src/data/mapgen`); the eight Act II Kindling wrecks placed on the new hexes by the M4j recipe, with their taken crews' sites. Save version: the new hexes are added by migration | **Rules:** `src/shared/eden` (regions, generation, roads, the second shuttle, carry caps), `src/data/eden`, the wake in `src/shared/colony`, the rooms. **Art:** the two regions' terrain (river flats and farmland, fused glass, ash), pylons, the probe wreck and the Uplink as features, the war table zoomed from region to continent, the Rec Deck and Precursor Vault rooms, the second shuttle, the Cryo Bay module on the hull. **Screens:** region names and the continent zoom, the Cryo Bay sheet (wake), Shuttle Bay tiers, the road link on the settlement sheet, Restore on an ash hex | Each region generates to its recipe over many seeds (`tests/eden/regions.test.ts`). Every older save fixture migrates with no hex, colonist or stockpile lost (`tests/eden/save.test.ts`). Roads and shared stockpiles, the second shuttle, carry caps and wakes (`tests/eden/linked.test.ts`, `tests/eden/shuttle.test.ts`, `tests/colony/wake.test.ts`). Interception rolls each shuttle separately and stays within 2 points over 10,000 runs. A scripted basin player (`tests/eden/basinPlayer.ts`, gate in `tests/eden/basinGate.test.ts`), from the Act II start over 5 days: founds a settlement in Silverrun and links it by road, is never Hungry, and grows held land by at least 6 hexes. The M3b3 gate still passes. The war table holds the frame-rate budget with every region revealed. Screen models in `tests/edenview` |
| M4g Act II: *The Quiet Frontier* | The story from Kel-Vas's word to the Plough: Act II opens (the act and the Alert's cap move to 2 and 3, Detection starts, `v2` switches on, Wren hears the sweep); chapters 5 to 8 with their goals, story missions and unlocks; 12 Act II events; the probe wreck choice; Wren hearing the Act II Kindling beacons with the sweep (chapter 5); K-07's courier case event; K-12's crew freed by Hale's first drop (chapter 7); the first boarding as a story incident; the Long Convoy; the Plough; the cliffhanger and "to be continued". Hale becomes the first Cinder. Trust moves at every choice | **Rules:** `src/shared/campaign` (Act II chapters, the convoy, the Plough's site), `src/data/campaign` (chapters, sites, events), the Plough in `src/shared/battle`. **Art:** the Plough (three legs and a core), the probe wreck, the convoy on the war table, Act II story art (the sweep, the wreck, the cliffhanger), Act II portraits. **Screens:** chapter cards, the wreck's choice sheet, the convoy strip and its route choice, the Act II ending screen | A scripted Act II player (`tests/campaign/actTwoPlayer.ts`, gate in `tests/campaign/actTwoGate.test.ts`), three short sessions a day from the Act I gate's end state over 24 seeds: finishes Act II within 32 sessions (median 21 to 26), is never Hungry for a full hour, touches at most two modes in every session, never sees Detection above 50, ends with at least 3 settlements, and Hale is alive. Rules in `tests/campaign/actTwoRules.test.ts`, the convoy in `tests/campaign/convoy.test.ts`, the Plough in `tests/campaign/plough.test.ts`, split invariance for every Act II phase in `tests/campaign/actTwoInvariants.test.ts`; nobody dies offline. The human gate: a player who finished Act I plays Act II without help, and can say why Detection rose |
| M4k Calls from Eden: the missions nobody planned | Lettered k because a to j were taken; built right after M4g, before M4h and M4i (owner's decision, Dec 24, 2026). Time-limited missions that Eden offers and the player answers or lets go, so two campaigns with the same story play differently. Ten first archetypes over the existing mission kinds, each drawn with its own hex, garrison, twist and terms; paired calls where a squad must choose; modest consequences for a call let go; a short chain now and then. From chapter 3. This is the first build of the bible's "1 to 3 side missions" a chapter and of its surprise events' distress signals. See *Calls (M4k)* | **Rules:** `src/shared/calls` (the draw, pairing, expiry, consequences, chains), `src/data/calls` (archetypes, twists, terms). Launches go through the existing mission rules. Save version: calls are added by migration. **Art:** a marker for each archetype with its time ring, a card illustration for each, icons for twists and terms, battle dressing where a twist needs it. **Screens:** the call's card, markers and strip on the war table, a chip in the colony, the pair shown side by side, results in the away report, a one-time Wren tip | Calls are legal, winnable and split invariant over many seeds, and no save order rerolls one (`tests/calls/draw.test.ts`, `tests/calls/invariants.test.ts`). **Variety:** over 24 campaigns to the end of Act II, no two share the same list of calls, a campaign meets at least 8 of the 10 archetypes, and the same archetype with the same twist never comes twice running (`tests/calls/variety.test.ts`). A call is always reachable by a road or air rule the player already has. Letting every call go never stops the story, and answering every call is not needed: both Act gates pass with their players ignoring calls, and a third player who answers sensibly finishes Act II sooner or stronger, but not by more than a quarter (`tests/calls/player.test.ts`). Nobody dies and nothing held is lost to a call that expired offline |
| M4h Accessibility and polish | The accessibility options (below) and a Settings sheet (from the title and the top bar); the notification bell's list; a first Codex (Archive fragments, files of the Aegis units met, Wren's logs, tutorial replays); a balance pass over Acts I and II with the scripted players (`npm run balance:act2`); frame-rate and load budgets with six classes, five new units and three regions | **Rules:** relaxed timers only (the mid-mission event window is a rule input); everything else is client settings. **Art:** three colour-blind variants of the theme palette, hatch patterns for the odds bands and threat tiers, a high-contrast set, the legible font. **Screens:** Settings, every sheet at 150% text, the focus order, the accessible mirror, the Codex | Palettes stay distinct under each colour-blind simulation (`tests/accessibility/palettes.test.ts`). Every sheet's layout fits at 150% text on a 360 by 640 portrait screen (`tests/accessibility/textScale.test.ts`). Every motion effect reads reduced motion, and nothing flashes more than 3 times a second (`tests/accessibility/motion.test.ts`). Every hold has a tap alternative and every action a label key (`tests/accessibility/labels.test.ts`). The M4 balance report shows every Act I and Act II gate inside its bands |
| M4i The store and rewarded ads | The store and ads as designed below: the Cryo-stock wallet with server-granted purchases, speed-ups, rewarded ads with their daily cap, and the no-pay-to-win and offline-fairness rules as tests. It ships behind a switch that is off until the owner answers the open questions; with no payment processor or ad provider set, the store shows only the free Cryo the game already gives | **Rules:** `src/shared/store` (wallet, speed-ups, ad cap), and edge functions for receipts and ad rewards. **Art:** the store's Cryo packs and the speed-up icon; nothing in the game world. **Screens:** the Store sheet from the top bar, a speed-up button on every timer that allows one, the opt-in ad offer card | The wallet, grants and speed-up limits (`tests/store/wallet.test.ts`); the daily ad cap on the server's day, and a reward granted once per verified view (`tests/store/ads.test.ts`); a purchase granted exactly once per receipt, however often it is replayed (`tests/store/receipts.test.ts`); **no pay to win:** no action that spends Cryo-stock changes a seeded roll, odds, garrison, Alert or Detection, checked over every action that can spend it (`tests/store/fairness.test.ts`); the whole of Acts I and II can be finished without paying (the Act I and Act II gates run with the store off) |

**M4 numbers.** First-pass numbers, chosen so each slice's gate can be tested; they go into the matching section of this document as each slice lands. Where the bible already gives a number, it stands.

*Research (M4a).*

| Tier | Cost | Time | Opens |
| --- | --- | --- | --- |
| 1 | 50 Data; a Precursor Engineering node adds 10 S | 30 minutes | When research opens (chapter 3) |
| 2 | 200 Data; Precursor Engineering adds 40 S | 3 hours | At the start of Act II. OAST Program needs chapter 7; Precursor Engineering's tier 2 needs a Precursor Vault aboard |
| 3 | 600 Data and 100 S | 10 hours | Act III (M5): listed and locked in M4 |

- The queue holds 3 nodes in order, each paid when it starts, and runs offline. A tier 3 Lab adds a second queue.
- Every Precursor Engineering node finished is a breakthrough: +2 Detection from Act II, nothing in Act I.
- A room's tier 3 needs the node the tree names for it; a room the tree does not name needs any two finished tier 2 nodes. The fixed rooms (the Bridge, the Shuttle Bay and the Cryo Bay) are upgraded on their sheets for 500 A (tier 2) and 1,500 A plus 20 S (tier 3); the tier 3 of the fixed rooms is deferred to M4b with the Bridge tiers, and M4a stops them at tier 2.
- Precursor salvage (S, cap 300) comes from a crewed Dig Site (each hour, a 20% chance of 5 S, seeded), a captured Fabrication vault (+10 an hour), mission loot (Gather 5, Capture 15, Assault 20, Sabotage 25, a boss 60), a defeated boarding party (5) and the Tail turret's downed drones (5). The workshop turns 1 S into 5 A.

*Officer trust (M4a).*

- Each officer's trust (Wren, Okafor-Reyes, Takeda, Moreau and Hale) runs from 0 to 100 and starts at 50. A save from M3 starts at 50 plus 5 for each point of its counter.
- Moves: an event choice ±5 for each point the M3 data gives (so +1 becomes +5); starting the node an officer recommended in their briefing +3, once per briefing (the bonus counts only while nothing else of that officer's tree is waiting or running, so queuing a tree in table order earns it for the first node only); finishing a node in their tree +1; an irreversible story choice ±10 (the probe wreck: Moreau and Takeda).
- High (70 or more): Okafor-Reyes gives +5 aim in battle and +2 points of success on Auto; Takeda's Medbay heals 25% faster; Moreau's crafting and repairs cost 15% less; Wren's Bridge sends 3 crew to each incident offline instead of 2, and its bonus cap rises to 40%; Hale gives +10 Will to any squad she is in.
- Low (30 or less): the officer's bonus is off and their tree's research takes 50% longer; at 10 or less they give no briefing. No officer leaves their post in Act II: leaving is a story beat from Act III (M5).

*Soldiers (M4b).* Rank XP stays as in Economy and balance. Mission XP adds Kindling recovery 40 (the old Rescue), Sabotage 60 and Defense 50 (the code has 30); answering a boarding gives 10; the Training Range gives 10 / 20 / 30 an hour up to Sergeant, and a soldier who reaches it leaves the Range, freeing the place (the Range refuses one with nothing left to learn). Fatigue after a mission is half the time on target, from 30 to 120 minutes; the Barracks speeds it by 25 / 50 / 100% and raises the roster cap from 8 by 8 / 16 / 24. The Bridge's tier sets the squads in the field (1 / 2 / 3), and a Captain on the roster adds one, up to 4. Respec costs 50 Data per rank level and 12 hours off the roster.

Every soldier learns one ability at each rank: the class's ability at Recruit, a pick of two at Private, the class aura at Corporal, a branch (and its ability) at Sergeant, and one of the three command abilities (Rally, Coordinated Fire, Fall Back) at Lieutenant. Abilities change only hand-played battles, except Forward Recon.

| Class | Recruit | Private (pick one) | Corporal aura | Sergeant branches |
| --- | --- | --- | --- | --- |
| Rifleman | Suppress: 2 ammo, the target is Suppressed | Run and Gun (shoot after a Dash, once in 3 turns) or Hail of Bullets (a shot that cannot miss or graze, 3 ammo, once in 3 turns) | Steady: allies within 4 tiles +5 aim | Fireteam Lead: Covering Advance, allies within 4 get +1 Mobility and +10 Defense for a turn (once in 3 turns). Breacher: the SG-4 Breacher, and a kill with it gives 1 AP back (once a turn) |
| Marksman | Steady Aim: 1 AP, the next shot +15 aim and +10 crit if the Marksman does not move | Deadeye (−15 aim, +50% damage) or Spotter's Eye (shoot what any ally sees, within range, at −10 aim) | Spotter: allies within 6 tiles +10 aim at targets the Marksman sees | Warden: Kill Zone, overwatch fires at up to 3 movers (once in 3 turns). Reaper: a kill gives 1 AP back (once a turn) |
| Heavy | Suppressing Cone: every enemy in a 3-tile cone is Suppressed, 2 ammo | Shredder (every hit strips 1 armor) or Hold the Line (hunkering also gives +1 armor) | Anchor: allies within 2 tiles +10 Defense | Bastion: a Shield dome once per battle, no gadget needed. Demolisher: the RL-3 Hammer, with one extra rocket |
| Engineer | Hack: captures a node or console (2 turns of Interact; 1 with Node Hacking), can be interrupted | Field Turret (a 6 HP turret on overwatch, once per battle) or Repair Cover (rebuild a destroyed cover tile next to them, 1 AP) | Tinker: turrets and drones within 4 tiles +10 aim | Fabricator: two turrets per battle. Saboteur: Shield Break, strips every shield point from one Aegis unit within 6 tiles (once in 2 turns) |
| Medic | Field Triage: medkits heal 1 more and clear Burning | Remote Revive (revive within 4 tiles) or Steady Hands (+1 medkit) | Field Care: allies within 4 tiles bleed out a turn later | Field Surgeon: medkits heal 6, and the revived rise at half health. Combat Chemist: Stim, an ally within 4 tiles gains 1 AP (once per ally per battle) |
| Scout | Scan: 1 AP, reveals cloaked units within 6 tiles (Scouts already see 11) | Shadowstep (moving does not draw overwatch, once in 2 turns) or Flanker (+20 crit when flanking) | Pathfinding: allies within 4 tiles +1 Mobility | Pathfinder: Forward Recon, the battle starts with Partial intel marked, and Auto gains +5 points. Ghost: Ghost Strike, a shot from outside every enemy's sight is a certain crit (once in 3 turns) |

*Soldiers, battle fixes (M4b review).* The ability table above is the rule, as implemented in `src/shared/battle/abilities.ts` and `modifiers.ts`. Where it left a number open: Kill Zone's shots take no overwatch aim penalty; Run and Gun is armed for 0 AP (it needs 2 AP in hand) and the next Dash leaves one shot (nothing else); Suppressing Cone is 3 tiles long with a 45 degree half-angle, aimed at a target within 3 tiles; Spotter's Eye shoots at targets an ally sees within weapon range; Shield Dome is placed within 6 tiles in sight (a 3x3 that blocks every shot into it, for the enemy phase after it is placed); Ghost Strike needs a tile no enemy sees and then cannot miss; Fabricator gives two turrets per battle in all (a plain Field Turret gives one); Repair Cover restores the cover tile a shot destroyed (a destroyed tile is remembered for the battle); Shadowstep is a 1 AP move (no overwatch is drawn; pods in sight still wake); Field Triage does not clear Burning (no such status yet); Stim cannot target the Medic herself. Abilities that fire or spend ammo (Suppress, Cone, Hail of Bullets 3 ammo, Kill Zone and Ghost Strike 1 ammo) are refused when the magazine cannot pay, and ammo never goes below 0. The Bulwark pair: the back takes double damage, and the survivor gains +1 AP every turn when its partner falls. **Hack.** A node console (the Capture node mission) is hacked by an Engineer with 2 turns of Interact, 1 with Node Hacking (`BattleSpec.bonuses.hackTurns`); the hack ends the Engineer's turn, must be continued on the next turn on the same tile, and is interrupted when she is hit, moves, or falls; others cannot hack a node. The Hack relay terminal stays a 1 AP Interact for anyone.

*Gear marks in battle (M4b retune).* Gear should help without breaking the hand-played bands (`tests/battle/gearBalance.test.ts`: on the M1 skirmish with the six-class squads, a squad in all Mk II gear wins at most 65% (competent) and 15% (careless); in all Mk III gear at most 80% and 30%). One point of HP or damage swings a 4 to 6 HP soldier's fight more than any aim bonus, so a mark adds aim and armor only: weapons Mk II +2 aim and Mk III +4 aim (no damage); armor Mk III +1 armor (Mk II nothing in battle, no HP). Attachments: Scope +3 aim, Laser sight +1 aim and +3 crit, Stock +4 crit; Plating +1 armor. Measured over seeds 1 to 48: no gear 39.6% (competent) and 2.1% (careless); all Mk II 52.1% and 0.0%; all Mk III (three attachments and Plating) 77.1% and 0.0%.

Gear: weapons and armor at Mk I cost 100 A and 30 minutes, Mk II 300 A, 10 S and 2 hours (Ballistics I, Body Armor I), Mk III 800 A, 40 S and 4 hours (Ballistics II, Body Armor II); gadgets and utility items 50 A and 20 minutes; attachments 80 A and 30 minutes. Gear is never used up, and is lost only with a soldier who dies on a failed mission. The recon drone and turret kit cost 150 A each from the Fabricator; the Mule 400 A and the Bulldog 800 A and 20 S from the Hangar, so the Mule arrives with the Hangar in Act II.

Aegis forces by Alert tier (garrisons and counterattacks): tier 1 pods of Motes and Pickets with Sentinels; tier 2 adds a Lancer to every pod after the first, and Skiffs join counterattacks; tier 3 adds a Bulwark pair as the heavy and a Stalker at every stronghold; tier 4 a Breaker and a Castellan; tier 5 waits for M5 (Ascendant units). This replaces the M3d forces, which fielded a Breaker at tier 3 and a Bulwark pair as the Castellan. *Review decisions:* a garrison never fields a Skiff (counterattacks only); the feature tables list the full roster and a unit above the current tier stands in as Sentinels; a Bulwark is two `colossus` units (value 22.5 each); Sentinel +2 shield, cloaked Lancers and +20% HP are applied when a battle is built. Gear is lost only when the mission (or a defense) failed; a soldier lost on a won fight or with a shuttle returns it to the armory. Mk I armor and a class's own Mk I weapon are free, so not craftable; gadgets, Trauma kit, Comms unit, recon drone and turret kit cannot be crafted until M4e gives them effects. A craft job stores what was paid and refunds it.

*Incident pace (M4c).* Measured over 30 simulated days and 8 seeds, with the player always online (the worst case, since offline boardings wait like counterattacks) and Pressure at 0. A **strike** is a lance fired or a boarding craft launched, blocked or not; this is what "one or two incidents a day" means, and what the report lists. The mean must fall within 20% of the expected figure, and a ship with a staffed Shield Array and Point Defense (both tier 1) must take at most half its strikes as incidents in a room, with no server day of more than 4.

| Scenario | Vigils | Alert | Strikes a day (expected) |
| --- | --- | --- | --- |
| Act I | `v1` | 1 | 0.45 |
| Act I | `v1` | 2 | 0.6 |
| Act II, before chapter 7 | `v1`, `v2` | 2 | 1.2 (lances) |
| Act II, before chapter 7 | `v1`, `v2` | 3 | 1.5 (lances) |
| Act II, after chapter 7 | `v2` | 2 | 0.8 (0.6 lances, 0.2 boardings) |
| Act II, after chapter 7 | `v2` | 3 | 1.2 (0.75 lances, 0.45 boardings) |

**M4c as built (rules).** Decisions where this document was silent, and what was measured.

- *Pace, measured* (30 days, 8 seeds, player always online, defended ship with a staffed tier 1 Shield Array and Point Defense; `tests/vault/pace.test.ts`). The numbers as written met every target, so nothing was tuned.

| Scenario | Lances a day | Boardings a day | Strikes a day (expected) | Strikes that reached a room | Most incidents started in one server day |
| --- | --- | --- | --- | --- | --- |
| Act I, `v1`, Alert 1 | 0.47 | 0 | 0.47 (0.45) | 2% | 2 |
| Act I, `v1`, Alert 2 | 0.62 | 0 | 0.62 (0.6) | 4% | 2 |
| Act II before 7, Alert 2 | 1.22 | 0 | 1.22 (1.2) | 13% | 3 |
| Act II before 7, Alert 3 | 1.51 | 0 | 1.51 (1.5) | 15% | 3 |
| Act II after 7, Alert 2 | 0.60 | 0.24 | 0.84 (0.8) | 27% | 2 |
| Act II after 7, Alert 3 | 0.78 | 0.44 | 1.22 (1.2) | 35% | 4 |

- *Boardings.* Open when the act is II or later and the chapter is 7 or later. The share of counterattacks that board is 0 / 10 / 15 / 20 / 25% by Alert tier 1 to 5 (so a tier 1 colony is never boarded). The roll is seeded from the campaign seed and the attack id. Boardings follow the counterattack rule: only started while the player is online; an offline attack waits and boards (or strikes) on the player's return. Point Defense rolls first (its stop chance, scaled by staffing, 0 while cooling); a craft that gets through clamps to a seeded finished room on the surface row, never the Bridge (any other room if the row has none). The party is a `boarding` incident (strength 18, 4 integrity a minute) with `source: 'boarding'`.
- *Spreading.* A party nobody has fought for 10 minutes (20 with Pressure doors) cuts into the neighbouring room nearest the Bridge, keeping its strength; a room it wrecks moves it on the same way instead of ending it. Rooms are neighbours through the same-deck bulkhead, or by overlap on the adjacent layer. A party that takes any damage counts as fought that minute. A beaten party leaves 5 Precursor salvage.
- *Arming.* The Armory needs at least one crew at work in it to arm anyone (4 / 8 / 12 by tier, added across Armories). Order: every active soldier aboard (always, taking no place), then the player's pinned list (`armCrew`), then the best Combat, then lowest id. Armed crew answer boarders at 1.5x and are injured at 3% a minute instead of 5%.
- *Deaths.* Only from boarders, only in Act II or later, only while the player is here in the strict sense (5 minutes), and one injury in five is a death (`BOARDER_DEATH_PERCENT` 20, seeded by incident, minute and colonist). Never offline, never in Act I (`tests/colony/nobodyDiesOffline.test.ts`).
- *Chapel and Memorial Wall.* The Chapel has no crew, one cell, tier 1 to 3. When anyone is lost (boarders, the shuttle, a mission or a defense) every survivor gains a one-time morale lift of 3 / 6 / 9 by the best standing Chapel's tier; the loss goes on the Memorial Wall with its cause either way. The Wall can be visited only while a Chapel stands.
- *Covering fire.* A run order costing nothing and worth -8 points; it needs a staffed, standing Point Defense, otherwise the run flies Standard. Flying it takes Point Defense offline for 30 minutes after the run (`vault.coveringUntil`), during which it stops no craft.
- *Pressure doors.* Bought once for 300 Alloys on the Ship status sheet once Damage Control is researched; boarders wait 20 minutes instead of 10 and fires spread at half speed.
- *Defended ship, as tested.* Staffed means the rooms have crew at their posts; the test ship keeps all 20 colonists aboard with a one-cell Point Defense and an attentive player (repairs and sends idle crew). An unattended ship is expected to fare worse; that is the player's job, not a target.
- *Regions and Vigils.* `RegionId` on every hex and Vigil; Act I's only region is Ashfall Canyon (`v1` hangs over it), `v2` hangs over Silverrun Basin. Vigil pass times are exposed per Vigil (`vigilSchedule`: next pass, its 8-hour window, the Sensor Suite's warning minute, any lance already on its way).
- *Read models for the screens slice* (`src/shared/vault/view.ts`): `shipStatus`, `defensiveRooms`, `shieldView`, `vigilSchedule`, `coveringFireView`, `boardersInRoom`, `memorialWall`.

Point Defense stops 20 / 35 / 50% of boarding craft at full crew, scaled by staffing. The Armory arms 4 / 8 / 12 crew while at least one crew member works there; soldiers aboard are always armed. Boarders kill only while the player is online in the strict sense (an action or heartbeat in the last 5 minutes, as for a downed shuttle): one injury in five is then a death. The Precursor Vault adds a 2% chance a day of a reactivation surge.

**M4c as built (screens).** Decisions where this document was silent.

- *Ship status sheet.* Opened from the Bridge's room sheet (the Ship tab stays locked until M4j). A tabbed list (`SHIP_TABS` in `src/game/colony/shipModel.ts`; M4j adds `kindlings`): **Defense** (the guns, Shield Array, Sensor Suite and Armory with tier, role, crew and readiness; shield charges; Skiff boardings; Covering fire; armed crew; the Pressure doors purchase; then the Bridge, Medbay and Chapel; the Memorial Wall) and **Vigils** (each Vigil's region, the 8-hour window of its next pass in local time, the Sensor Suite's warning, a lance on its way, a silenced Vigil). Rows are one line each, so every string is short.
- *Boarders in the cutaway.* The party is drawn on the room's middle cell, idle until crew stand in the room (then the attack frames), flipped to face the Bridge; a Skiff is clamped to the hull above a hull-ring room with boarders. Point Defense flak plays over every standing Point Defense room when a craft is engaged or Covering fire flies, and a stopped Skiff breaks up over the first one. While a party is aboard the armed crew (the Armory's pick, and soldiers) are drawn with the armed sheet.
- *Room sheet.* A room with boarders gets a Boarders section (strength, armed and unarmed crew by name, when they cut through) and an Arm crew button; the Armory has a Who is armed button. Both open the arming list: tap a crew member to pin them (`armCrew`), Clear empties the list; soldiers show as always armed.
- *Covering fire.* A fourth run order on the shuttle strip (a row of its own) once a Point Defense is built: free, -8 points, with its cost (Point Defense offline 30 minutes after the run) or why it cannot go. The tracer frames play over the shuttle marker on the war table while the next run will fly it. The report gains a line when it flies.
- *Memorial Wall.* The overlay step follows the fallen count; tapping the wall (or the Chapel's Memorial Wall button, or the Ship status row) lists name, role (their best skill, kept on the entry as `skill`), cause and date, newest first, only while a Chapel stands.

*The Signal (M4d).*

- **Signature** is the sum of the bible's sources. A ship's own sources (the *Ember*, Reactors, the Comms Array, shuttle runs) less the Dampener Core count down to 0 at the least. On Eden, each hex's sources less the local dampening covering it (Pylons −2, the sensor-dampener node −4, each on its hex and the 6 around it) count down to 0 per hex. A convoy on the move adds 3 (M4g).
- **Detection** rises 0.1 an hour per point of Signature above the noise floor (8) and falls 0.25 an hour at or below it, between 0 and the act's cap. For the first 24 hours of Act II it rises at half that rate while Wren teaches the meter. Act II's cap is 50, and it holds until the act is complete (after the Plough); Act III's cap applies from then (M5).
- **Spikes** are the bible's table; founding a settlement is +3. Spikes count double during a sweep.
- **Sweeps.** From Detection 26, a Pale recon sweep passes once each server day, at a seeded minute, for 2 hours. Wren warns 60 minutes ahead, plus the Sensor Suite's warning. While it passes the Aegis goes still: counterattacks and Vigil passes that come due wait for its end, and none is lost.
- **The Aegis hates noise.** A spike of 2 or more in a region that has a Foundry or an active Vigil raises that region's attack tier by one (within the act's cap) for 24 hours. The cadence does not change.
- **Doctrines.** Silent adds no spike, but there is a 20% chance (10% if every soldier carries a Suppressor) the squad is noticed and the mission becomes Standard, spike and all. Overwhelming force is +15% success and three times the spike.
- **For scale:** a typical colony at the start of Act II is at about 19 (the *Ember* 3, two Reactor cells 2, the Landfall Base 3, three Mines 6, a Habitat, a Turret Nest and a Sensor Mast 3, the power relay 1, and a shuttle run's hour now and then). Left alone it gains about 26 Detection a day after the grace day and meets the cap on the third day. A staffed Dampener Core, the basin's dampener node and a Pylon bring the same colony to about 10 to 12, or 5 to 10 a day.

*Ground war (M4e).* Cinders: a 12-hour course in the Drop Bay (the soldier keeps their class), drops 1 / 2 / 3 a day by the Drop Bay's tier, into any hex whose region has no active Vigil; the drop takes 15 minutes, the team lands on any open tile of the drop zone with +1 AP on the landing turn, carries 1 less ammo in each weapon and has no evac zone, and comes home on the next shuttle from the nearest settlement. A drop that answers a counterattack's warning adds the team's strength in full to the hex's garrison for that strike. The Weapons Deck holds 3 / 4 / 5 Charge and refills 1 every 6 hours while staffed. Every mission rolls one modifier, and one mission in three a second; mid-mission events come to one mission in three, wait 5 minutes (10 with relaxed timers) and take the leader's safe choice when unanswered, or at once while the player is offline. Escape pods are gone: the Kindlings replace them (M4j). A taken Kindling crew is freed when the site holding it is cleared by a Sabotage or Assault ending in a success or hard success. Sabotage takes 1 to 3 hours on Auto and pays 100 A and 25 S.

*Review decisions (M4e), where the text above is silent:*

- **Medevac** costs 40 Alloys, paid when it is called, once a mission. The wounded heal in half the time.
- **Modifiers by hand:** Elite presence adds a Castellan to the strongest group; a Storm grounds the recon drone; Night darkens the map. Hostages and Precursor relic pay no bonus in a battle fought by hand. Timed pays its loot bonus by hand only when the battle is won by the end of turn 12.
- **Take Command with support called:** reinforcements fight beside the squad. A strike already fired lands as the squad makes contact: every unit of the strongest group loses 6 (shield first) and stays standing on 1 HP at least.
- **A held crew's pen:** captives who reach the evac zone free that share of the crew. While any are left behind the site still stands, the mission counts as partial and the rest stay Taken.
- **What a hex rolls** (modifiers, event, odds roll, map) is seeded by the hex, the mission kind and the missions carried through there, so queuing, cancelling and extracting reroll nothing.
- **Extraction** is possible until a battle is opened or a result filed. It pays no loot, XP or pods, and damages no support unit.
- **A defense drop** comes home by the next shuttle and then rests like any squad.
- Sabotage and the Rescue map open with Act II. Cinder reinforcements are a flat +10 points on Auto whatever their number (1 to 3).

*Eden in Act II (M4f).*

| Region | Hexes | Terrain | Features | Vigil |
| --- | --- | --- | --- | --- |
| Ashfall Canyon (Act I) | 40, plus the 6-hex Canyon rim | As now | The rim adds `v1`'s Uplink | `v1` until chapter 7 |
| Silverrun Basin | 37 (a radius-3 region) | River flats and grassland, forest, some canyon | Sensor dampener (chapter 5), power relay, 2 ruins, a Foundry, 2 pylons, a stronghold, its own Uplink | `v2`, from Act II |
| The Glass Flats | 37 | Fused glass, ash, mountains | The probe wreck (chapter 6), Fabrication vault, 3 ruins, a Foundry, a pylon, a stronghold | None: where Cinders first drop |

- Settlements: up to 3 in Act I and 6 in Act II, at least 3 hexes apart; founding costs 300 A (200 with Settler Charter).
- Roads: settlements joined by an unbroken line of held hexes with Roads share one stockpile (capped at 600 per settlement in the group), and the shuttle's reserve is reckoned over the group.
- The Shuttle Bay carries 300 / 800 / 2,000 of each resource per run by tier; the second shuttle (600 A, Settler Charter) flies every 90 minutes and rolls separately.
- The Cryo Bay wakes 5 / 6 / 7 colonists for 25 Cryo-stock, only while there are beds; they thaw in 1 hour.
- Ash Restoration turns an ash hex to grassland for 300 A and 24 hours.

*M4f rules as built.* Choices made where the text above was silent:

- **The board.** Silverrun and the Glass Flats are hexagons of 37 beside each other on Ashfall's edge; the Canyon rim is six hexes of Ashfall Canyon (so `v1` covers it) with the Uplink on its outer two. They are added when Act II begins, or by the v11 migration for a colony already in Act II. Aegis works stand on each region's far side, so no new zone reaches Ashfall. On every board a Road can reach both new regions from the Landfall hex without destroying a Foundry or restoring ash: the tiles the three pieces take are chosen for it (and should a saved board ever allow none, the fewest unheld, empty ash hexes are cleared to canyon).
- **Roads.** A Road can also be laid beside an improvement that already stands: improvements cannot be removed, and an Act I base could otherwise be walled in. A Contested hex breaks the line until it is held. Linked settlements share the stockpile evenly each minute.
- **Shuttle.** The second shuttle flies 90 minutes after the first, with its own damage, loss and rebuild; it shares the queues, run order and upgrades, and the pilot flies only the first. A run is +15% when any region it serves (the landing hex's or a settlement's) has an active Vigil. The carry cap applies from Act II, and older settlements load first.
- **Cryo Bay.** A standard wake needs free beds for everyone it brings, one wake at a time, in any act. Those beds are promised while it thaws: neither the story wake nor a Kindling free wake takes them.
- **Settler Charter.** Settlements house 18 before Habitats (the cap stays 30).
- **Family Units** is not built yet: the text does not say where the daily colonist arrives, whose morale counts, or what happens with no free bed. The node stays closed until those are set.
- **Rooms.** The Rec Deck's morale adds to the Mess Hall's; its tier 3 trauma treatment waits for a trauma system. The Precursor Vault (400 A a cell and 50 S) opens for building with Act II, and its reactivation is a power surge in its own room.
- **The Kindlings.** K-12's crew is held in the Glass Flats' Foundry.

*M4e and M4f, second review.* Decisions taken while fixing its findings:

- **Large squads.** Every soldier starts a battle with a legal move. When a squad and its support guns would pack one in, that soldier starts on the nearest open tile that leaves nobody boxed in.
- **What a hex rolls.** Missions carried through are counted per hex and kind, so a Scout does not reroll an Assault. A count saved for a bare hex is given to every kind there.
- **The hull bays in Act I.** Both open once the prologue is over, since the standard wake works in any act. The Shuttle Bay leaves out what is not live yet: the second shuttle, the carry cap and its own tier (the tier only raises the carry cap).
- **Extraction** is reported as pulling out, not as a defeat, with no casualty, loot or XP rows. The rules still count it as a failed mission.
- **A Cinder riding home** from a defense drop cannot be stationed until they are back.
- **Night** makes a dark map and helps a Silent squad. It does not shorten sight in a battle fought by hand, and its text does not say it does.
- **The continent view.** A tap selects a hex once a hex is at least a finger tall on screen; below that it goes to the region. A region's name always goes to the region.

*Act II (M4g).*

- **Chapter 5, Across the River:** capture the basin's sensor-dampener node; found a second settlement and link it by road. Opens the Signal, the Dampener Core and the Dampener Pylon. Wren hears the beacons of Silverrun's and the Glass Flats' eight Kindlings with the first sweep; K-07's courier case is an Act II event once it is recovered.
- **Chapter 6, The Wreck:** reach the Pale probe in the Glass Flats within 12 hours of the chapter's start (a Scout), or fight the Skiff that got there first (an Assault); then strip it (60 S, +5 Detection, Moreau +10, Takeda −10, the flag `probe_stripped` that opens Act III's Pale research) or bury it (−5 Detection, Takeda +10, Moreau −10). Either way, the chapter opens the Precursor Vault.
- **Chapter 7, Cinderfall:** capture `v1`'s Uplink on the Canyon rim (it can be captured from the first day of Act II, so the chapter must accept one already captured); research OAST Program and build a Drop Bay; drop the first Cinder team (Hale) behind Aegis lines on a Glass Flats Sabotage of the Foundry that holds Kindling K-12's crew (they come home with it); repel the first boarding, a story Skiff that comes only while the player is online. Opens the Cinders; from here on Skiffs board the *Ember* (their share of counterattacks).
- **Chapter 8, Glass and Ash:** escort Takeda's survey team into the Glass Flats (a Rescue map, with the survey team as the ones to bring out); restore an ash hex. Opens Ash Restoration and the first Archive fragment.
- **The Long Convoy:** a settler team of 8 colonists and an escort squad cross the basin to found the third settlement, counted in online minutes like Hold the Landfall (twice each hex's travel time). Three ambushes, each a story attack at tier 3, are answered like counterattacks, with the escort squad plus 5 per settler as the garrison and Cinders allowed. The route is the player's choice: the river road (one ambush fewer, half again as long) or the highway (a +4 Detection spike, 30% quicker). A lost ambush sends the convoy back a waypoint and injures the settlers; nobody dies, and the convoy waits while the player is away.
- **The Plough:** a Breaker with three legs (12 HP, armor 2 each) and a core (40 HP, 10 shield, armor 3) that can only be hit once two legs are down. Each enemy turn it erases every cover tile in a 3 by 3 area around one soldier, and its mortar hits 4 to 6 in a 3 by 3 area. Auto is capped at 50%, as for Kel-Vas.
- **Hale** cannot die in Act II, as in Act I: her fate turns from Act III.

*M4g art as built.* All of it is pixel art in the existing palette (252 of 256 colors). The Plough is one machine of a hull on three towering legs, each leg a target with whole, damaged and fallen looks, and the hull turns see-through when it hides a soldier. The war table shows the Long Convoy (parked, rolling, halted, ambushed, unloaded) with a lane for each road, the probe wreck held by a Skiff, stripped or buried, Takeda's camp, and the Plough standing and fallen (`src/game/squads/convoyLayers.ts`). The story has eleven cards and two full screens (`src/game/story/art.ts`), made when first shown. Every officer has an Act II look, Hale in Cinder armor; Act I keeps its own.

*M4g rules as built.* Choices made where the text above was silent, and what the gate measured.

- **Opening.** A finished Act I colony opens Act II with the `beginActTwo` action (the screens offer it from the Act I ending). A story colony already waiting in Act II gets chapter 5 on load (save version 12), with the board and fog as saved; whatever it has already done counts at once. A sandbox colony stays on Act I's rules.
- **Chapters.** A story goal is checked from the state: the dampener node held (or none on the board); two settlements joined by road (a contested hex stops the sharing, not the goal); v1's Vigil silent; OAST Program researched; a Drop Bay; K-12's crew home (the first drop won, or the crew already freed); the first boarding beaten; the survey team out; an ash hex restored (or none any road could reach). The Dampener Core, the Pylon, the Drop Bay and the Precursor Vault open with the act, as M4d to M4f built them, not chapter by chapter.
- **The wreck.** A Scout within 12 hours; after that the same site is an Assault. A squad that has already been there counts. Burying it also takes the wreck off the board.
- **The first drop** must be a Cinder drop, with Sgt. Hale in it while she is fit (away, hurt or gone, it goes without her). A story mission waives the Corporal leader rule when nobody on the roster could lead.
- **The first boarding** is kept for the story: no counterattack boards in chapter 7 until it has been beaten. It goes past Point Defense and starts only while the player is online.
- **The convoy.** It starts at the Landfall Base and founds on open basin ground about 5 hexes out; with no room for another settlement the settlers join the farthest one. The new settlement starts with 600 Rations. The column moves only while the player is online and an ambush only launches while they are here (5 minutes); the +3 Signature counts only while it is moving. The escort and settlers are away from the ship's work. It can be turned back, and turns back by itself with no escort left. A Cinder drop into an ambush ignores the Vigil (the column's beacon guides the pods). The first road chosen moves trust: the river road Takeda +5, the highway Okafor +5.
- **The Plough** comes alone, awake from the first turn, and walks up to 3 tiles toward the squad each turn until it is within 7. It takes the soldier whose 3 by 3 area holds the most soldiers, then the most cover. Armor counts against the mortar and is not stripped. The core's fall takes the last leg with it. It is fought on the basin's generated farmland.
- **Sgt. Hale** is also spared a boarder's death in Acts I and II.
- **Events.** Twelve Act II events and, apart from them, the courier case, which comes first once K-07's box is out and waits for an answer (it is never taken for the player).
- **The end.** The Plough down sets `act_2_complete`, and a sweep passes. Detection keeps Act II's cap until Act III.
- **Review fixes (M4g).**
  - **The column.** Settlers and escort cannot be given any other post. A lost hand-fought ambush wounds those who fell. The +3 Signature counts only while the column moves. Both roads keep to revealed hexes outside Aegis zones where there is a way; the highway takes the quickest such way, the river road leaves it and follows the water, and the time on each comes from the quickest way, so the two keep their 2.14 ratio.
  - **The story.** Once the Skiff is at the wreck it must be taken. The first drop waits for a Hale who is only tired or resting. Every choice of every Act II event moves trust, and an event comes only when the colony has what it speaks of. The courier case can still be found after the Plough. The wreck's +5 is not doubled by a sweep. The old tone is one of the Ember's own distress beacons: nobody is on the other end, and nothing is sent.
  - **The Plough.** Its mortar reaches 11 tiles. Auto counts its core as 200 and each leg as 60. The briefing names the counters: legs first, anti-armor, Mk II gear, the mortar's reach. No telegraph was added: the strike lands on the turn it is aimed, as written above.
  - **Losing it.** A failed Auto costs what any failure does (no loot, wounds, fatigue, the launch's Detection) and nobody dies. A hand-fought loss leaves the site open; a new squad can be enlisted at once.
- **Second review (M4g).**
  - **The Plough is a landmark.** Where its core stands is always known, to the player and to the battle's knowledge state (`knownLandmarks`): known, never targetable until seen, with shooting, cover and the legs' places unchanged. The battle opens with a look at it and back (a cut under reduced motion; a tap ends it), it stands as a ghost of itself while out of sight, it is marked on the minimap and at the screen's edge, a line names it with its bearing and legs, and a mortar from out of sight is traced back to it. The camera frames it once, at the first real sighting, without turning the board or changing a zoom the player chose.
  - **Before and after.** A boss briefing (Kel-Vas's too) opens by hand, with the brief, Auto's cap and the counters above the buttons and a warning beside Mode that soldiers lost by hand are lost for good. A story site's win line is told with the result. An auto-resolved finale's ending waits until its result has been seen and closed. Reports say what the rules did (spared Sgt. Hale did not fall). The title replays the latest finished act's ending, Wren offers both, and Begin Act II plays an unread Act I ending first.
  - **The convoy and the panels.** The highway's +4 Detection is exact, sweep or no sweep. The wounded are not ready. Tips wait while a strike banner is up, and the recent-events line stays off buttons.
- **The Plough in the engine** (the scripted battle player, `tests/campaign/ploughBot.ts`, squads of five, the maximum; 48 seeds, with the Will that Hale's High trust gives; it shoots only what the squad sees and knows the core's place from the same knowledge the screens use): a squad nobody prepared (Mk I Sergeants under one Mk II Lieutenant, one Heavy, no picks) 42%; Sergeants in Mk II with two Heavies and picks 69%; the same with Mk III armor 92%; five recruits 0%; recruits re-equipped in Mk II 38%. Two RL-3 Heavies in Mk II win 83%, just above the band. Without High trust the unprepared squad does about the same (40%). Worth a human playtest. *Re-measured (M4h) on the maps the game builds, 48 seeds: 0, 38, 42, 69 and 92% as above (recruits, recruits in Mk II, unprepared, prepared, Mk III armor). The two-RL-3 and no-trust figures were not re-measured.*
- **Gate, measured** (`tests/campaign/actTwoGate.test.ts`, 24 seeds, counted from Begin Act II): the scripted player prepares for the Plough and fights it in the engine, with real deaths (won 24 of 24 battles, 11 soldiers lost). 18 to 30 sessions, median 22; no Hungry spell; Detection at most 50; at most two modes a session; at least 3 settlements; Sgt. Hale alive every time. It dampens (a staffed Core, Pylons, hushed beacons, no more Mines with the stores full): Detection opens below the cap in 304 of 469 sessions (by seed, 29% to 100%); without dampening it was about 28% when last measured, with an earlier player. Act II's Signature is high for the cap: a colony that keeps mining still sits at 50 for much of the act.
  - **The builder.** The player builds with the colonist the Build button would pick, and no build is refused for who the builder is. It once ran slow that way (7 of 24 seeds over 32 sessions) through its own mistakes, not the numbers: it built Quarters for people who live on Eden until the three open decks were full, leaving no room for a Foundry, so no Mk II armor, and it waited at the Plough for gear it could not make. It now counts beds as the game's tip does, and restores decks (Deck Restoration) when they are full. It also sends Corporals or better, never a Recruit, and Gathers for salvage when Mk II gear needs it.
  - **After a wipe.** With the whole squad killed at the Plough, all 24 seeds win again: 23 within 30 sessions; seed 12 after 38. The gate tests seeds 1, 2, 4 and 7 (7 to 12 sessions). A Training Range that kept finished Sergeants in its places was a trap here (7 seeds had not won within 40 sessions): a soldier at Sergeant now leaves the Range.

**Calls (M4k).** The story is the same in every campaign; what happens around it should not be. Until now every optional mission was a hex the player picked, and the hex would wait forever. Calls are the missions that come to the player: Eden offers them, the clock runs, and some must be let go. They are named *calls* because *the Signal* is already the Aegis's hearing.

- **When.** From chapter 3 (after the first Kindling is home), one call or a pair every 18 to 30 hours of the colony's time, at most two open at once. None comes during a story mission's launch window, a convoy, the Plough or the first 12 hours of a chapter. A call stays open 20 to 36 hours, long enough that a player with three sessions a day always sees it at least twice. The gap runs from when the last draw opened, not from when it closed, so the pace holds whatever the player does with it; with two calls already open the draw waits for a place. A colony untouched for 48 hours draws no new calls until its player is back, so nobody returns to a pile of missed ones.
- **What a call is.** An archetype (what is happening), a hex, a garrison from the current Alert tier, a **twist** (one thing that makes this one different), and **terms** (what it pays and what letting it go costs). All of it is shown on the card before launch: a call may be hard, but it never hides its price. Everything is drawn once when the call opens, from the campaign seed and the count of calls so far, so reloading, cancelling or launching something else never changes it.
- **Pairs.** About one draw in three opens two calls together, far enough apart that one squad cannot do both before they close. A player with two rested squads can; that is the reward for having them.
- **Letting go.** Each archetype has one consequence, always modest and always announced: the reward is gone, and for some the Aegis gain something small and temporary (a hex's garrison up by a tenth for two days, the next strike a little stronger, Detection up by 3). A call never takes a held hex, a building, a colonist or a soldier. Survivors nobody reached are not shown dying: they went to ground, and the next survivor call may be theirs.
- **Chains.** About one call in five, once won, leaves a lead: a second call of a named kind, better paid, within two days. A chain is never more than three calls.
- **Offline.** A call that closes while the player is away takes its consequence at half strength and is told in one line of the report.

| Archetype | From | Fought as | What is happening | Pays | Let go |
| --- | --- | --- | --- | --- | --- |
| Pod beacon | Ch 3 | Recovery | A late escape pod has woken its beacon and the Aegis hear it too | 4 to 10 colonists | They go to ground |
| Aegis supply column | Ch 3 | Assault | Carriers crossing open ground with a light guard | Alloys, salvage | The next strike is stronger |
| Downed drone | Ch 3 | Gather | One of our recon drones came down with its data | Data; full intel on two hexes | Detection +3 (Act I: Alert footprint +2 for two days) |
| Precursor cache | Ch 4 | Capture | A sealed store has opened, for now | Precursor salvage | It seals again |
| Listening post | Act II | Sabotage | A new ear on the region: small, loud and undefended for a day | Signature −3 for two days | Signature +2 for two days |
| Cut-off crew | Act II | Rescue | Settlers or a Kindling's stragglers penned by a patrol | Colonists, one with a rare trait | They go to ground |
| Garrison relief | Act II | Assault | A patrol is forming up to strike a held hex | The strike never comes | The strike comes, announced as usual |
| Courier hunt | Act II | Assault, timed | A fast Aegis courier will cross three hexes and be gone | Intel on every garrison in a region | Those garrisons up a tenth for two days |
| Storm salvage | Act II | Gather | The Glass Flats' storm has bared an old wreck; it will be buried by morning | Salvage, sometimes gear | It is buried |
| Quiet ground | Act II | Scout, Silent only | A patrol sleeps on a road we want; learn it without waking it | Detection −5, a lead | Nothing |

- **Twists** (each archetype allows some, one is drawn): *second wave* (more arrive on a named turn), *double the prize* (and an elite pod with it), *scattered* (the squad lands in two groups), *borrowed ground* (an unusual map for the region), *guest* (a named colonist or officer comes along and must get home), *false call* (the beacon is bait; Wren gives the odds of it, and a won trap pays more), *already looted* (scavengers got there first: fewer guards, less loot), *hard light* (Aegis shields until a pylon on the map is broken), *no dropship* (walk home). Twists are separate from mission modifiers and never contradict one: a call rolls at most one modifier.
- **Rewards** are worth about one and a half times the same mission on a plain hex, never something the story hands out, and never needed for a goal.
- **Balance.** Calls must not turn into chores. A player who answers about half of them should feel busy, not behind.

*M4k rules as built.* Rules in `src/shared/calls` (and `src/shared/battle/twists.ts`), numbers in `src/data/calls`, save version 13 (its migration adds nothing: the calls' state is made on first use). The bible's numbers above are unchanged; the hand-play and Auto weights were tuned afterwards (below).

- **The draw.** Each roll has its own stream (campaign seed, call number, what is rolled), so nothing else in the game moves it. Fog and squads in the field have no say in a call's hex. Kinds met least are drawn first, and a lead names one of the least-met kinds. A lead takes the place of the next ordinary draw and comes no sooner than it would. The gap (18 to 30 hours) runs from when the last draw opened; with two calls standing the draw waits for a place, and with one standing a paired roll brings one. Among kinds met equally often, one a standing call's lead names waits behind the others. A capture is drawn only when there is a settlement to fly from, and nothing is drawn with fewer than four active soldiers. A "story mission's launch window" is read as: a story squad in the field, Hold the Landfall, Kel-Vas, a story strike, the first boarding while aboard. An open story site alone does not block.
- **Pairs.** At least 5 hexes apart, and a soldier who went on one cannot take the other. Distance alone cannot stop one squad doing both within 20 hours, so this is the rule that does.
- **A squad on its way.** Sending a squad takes the call: its clock stops and the squad plays it. A squad pulled out hands it back with the same terms and battle seed while time remains; otherwise it has failed.
- **Ends.** A loss costs what letting go costs. A partial success pays half and costs nothing (Garrison relief: the strike still comes, at half strength). By hand, survivors are paid by the number walked out, and half of that if the call is only half done (a guest lost). A people call fought by hand that ends with nobody walked out is recorded failed: no people and no other reward, the usual price of a failed call, and the squad keeps its XP. Letting go by hand is allowed at any time, at full price. Away half strengths: strike +5%, Detection 1.5, Footprint 1, Signature +1, garrisons +5%, and a relief strike at half force.
- **Leads.** A lead won while another waits queues behind it (`calls.queued`, absent in older saves) and opens after it.
- **Never seen.** A call that opens and closes with the player not there at any time between costs nothing, and the away report passes over it.
- **Auto.** A call's guards are weighed by its own numbers, not the sum of its units: 217 in Act I and 359 in Act II, times the archetype's weight (0.95 to 1.05), the twist's (−5 to +5%), a correction for eight pairings, and +20% for a sprung trap; never above 90%. The card's strength is that figure.
- **Calls and the board.** A call takes no land and destroys nothing. The player's own mission can go to the same hex.
- **Kinds.** Cut-off crew is timed and rewarded as a Kindling recovery (90 minutes, no Detection) and fought as a Rescue. Quiet ground is a Scout fought as a hack: read the console and leave. By hand any kill makes it half; on Auto a squad that is noticed (20%, or 10% suppressed) gets half. The courier's battle is lost after turn 60 and Auto takes 5 points off.
- **Twists.** *No dropship:* the way out is at the far edge, no Medevac or Extraction, the walk home takes three times the walk out plus an hour, and the squad rests twice as long. *Hard light:* shield +2 on every guard until the pylon is broken (1 AP, the Hack button); the pylon stands on the squad's way to the objective, at least 6 tiles from any other pylon where the map allows; Auto counts the guards 5% up, and an Engineer takes 7 points of that share off. *Guest:* a colonist fixed when the call opens, as an untrained rifleman; if the guest has left the colony the call goes on without one. Sgt. Hale as a guest is spared as ever. *False call:* the screens are told only the odds; the briefing gives both chances ("38%, or 22% if it is bait"). The card, the pod count and the intel marks are the same whether or not it is bait: the trap's pod is placed after the garrison and no intel counts it. *Second wave:* neither the card nor the map at the start counts it; the twist's own line says it comes. *Scattered:* −5 on Auto.
- **Modifiers.** Act II only, half of calls, never Elite presence or Hostages, never one its twist contradicts.
- **Screens.** See *M4k as built (screens)* below.

*M4k as built (screens).* Screen models in `src/game/calls` (`model.ts`, `markers.ts`), tests in `tests/callsview`.

- **War table.** Each call's marker stands on its hex with the time ring under it and the link and lead marks over it, below every other marker. On a hex with something else on it (a story site, a squad, a strike) the call steps down and left and drops its ring. A tap opens the card; the hex sheet offers it too. A call with its squad on the way keeps its marker without a ring; one that closes while the table is up leaves the struck-out mark until the next load.
- **People calls by hand.** The line under the header keeps the count ("Survivors out 0 of 4: wait for them at the way out"); the last soldier cannot leave with anyone still following or waiting without a tap confirm (*Keep fighting* first); the briefing says "By hand, those you walk out are those who come"; the after-action says when nobody was brought out.
- **Card and briefing.** The card is a war-table sheet: picture, Wren's line, time left, twist, garrison as intel allows, pay, the cost of letting go and the best squad's Auto odds stand above *Send a squad*; *Let it go* is a smaller button with a confirm (*Keep it* first). On a screen under 700 px high the picture, the line and the longer rows go below the buttons. *Send a squad* opens the ordinary briefing, told the call: Silent fixed where the call asks for it, both chances for a false call, the guest named, the walk home, permanent death by hand, and those who went on the other call of a pair left out.
- **Chip and list.** A chip on Colony and Map counts the calls and the shortest clock ("last" in words in the last six hours). It stands under a strike card and yields to open sheets. It opens a list under the banners; a pair is kept together with "one squad cannot do both", side by side from 600 px wide, else one above the other.
- **News.** A call that opens, or enters its last hours, is said once a session on the event line, never over a sheet, menu or tip. The after-action says how the call came out and what a false call was. Wren's tip about calls is an ordinary tip: with the first open call the device sees (after any earlier tip), once, and "Skip tips" silences it.
- **Battle.** The twist is said at the start and its standing note (survivors, wave turn, hard light, clock, way out, two groups, the guest, borrowed ground, and what a false call was once the squad has met the Aegis) stands under the header, which is one line and cuts off on a phone. Guest and courier carry their marks. The hard light's pylon has a teal square mark and the label *Light pylon*. Scattered: both groups in the opening view where they fit, else an arrow at the edge; no dropship: the way out is marked from the start with an arrow and a distance. A false call's truth is said at the first contact, not before.
- **Courier.** A Stalker at every tier (added after the garrison is stood down to the tier), marked by its own unit id. The header says *Run the courier down*; an arrow at the edge gives its tracked bearing and distance, and a red marker stands on its tile while nobody sees it. The courier and its escort take the pod positions nearest the landing (the scripted player meets them in turns 1 to 7).
- **Dev URLs** (local backend, empty slot): `?story=act2&calls=pod_beacon:guest,listening_post:hard_light` opens those calls (two are paired); `?story=act2&fight=pod_beacon:guest` also lands a squad by hand on it.
- **A new settlement** is now said on the founding sheet to start with no Rations; centres on canyon make none.
- **After review (screens).** Quiet ground keeps Silent through the Mode button, by hand and on Auto. A call's mission is named for the call (the card and briefing say *Call from Eden* under it). The briefing states the pay in the card's words, adds what Auto or a modifier brings home of the goods, and never prices in bait. Its squad list names the guest; a guest who has left the colony is said so. Hold the Landfall, the convoy and the Plough's briefing say how many soldiers are out answering a call; the card says nothing of the finale. The send-down sheet warns of a settlement whose centre is Contested, or with no Rations in store that would make none.
- **Short phones (360x640).** The away report's summary scrolls with the timeline when there is no room for both, and its time column is as wide as the widest time. The Squads header scrolls with the roster when it would leave under two rows. Back in a briefing stands above the support buttons. A six-slot ability bar closes up to fit.

*Measured.*

- **Hand, re-measured (M4h) on the maps the game builds** (`npm run balance:act2`, `docs/balance-report.md`; the calls' battle player, which uses no class abilities; the act's squad of five, unscouted; all 52 pairings, 16 fights each, 64 to 96 a kind). By kind, with its 95% margin: quiet ground 83 (±9), downed drone 82 (±8), cut-off crew 80 (±8), garrison relief 78 (±9), listening post 73 (±10), pod beacon 70 (±9), supply column 68 (±9), precursor cache 58 (±11), courier hunt 56 (±12), storm salvage 53 (±11). **Every kind is in 55 to 80% within its margin, so nothing was tuned;** quiet ground and downed drone sit at the easy edge. By pairing: median 75%, 19 to 100%; 23 in 55 to 80, 9 under, 20 over (±20 or so at 16 fights). The two lowest were checked on 48 other seeds: storm salvage with double the prize 19%, then 42%; pod beacon as bait 31%, then 48%. Survivors brought out and Act I kinds met again in Act II were not re-measured.
- **Hand, old, replaced by the line above** (the scripted battle player, which fetches survivors and holds the way out for them; the act's squad of five, unscouted; all 52 pairings, each fight its own draw of the call; a people call won with nobody out counts as lost). 6 seeds a pairing (about ±35 points at 95%), 24 for listening posts and seven that had looked low (about ±20). By hand: 37.5 to 100%, median 67; none under 35%; 15 pairings in 55 to 80, 16 under 55, 21 above 80. By kind: precursor cache 53, storm salvage 52, supply column 57, courier hunt 60, pod beacon 65, quiet ground 67, listening post 69, cut-off crew 72, garrison relief 80, downed drone 81. **The aim of most pairings in 55 to 80% is not met pairing by pairing**; downed drone and garrison relief are still on the easy side and were left alone. Pod beacons brought out 141 of 216 survivors, cut-off crews 124 of 162.
- **Auto** (pinned by `tests/calls/auto.test.ts` over all 52 pairings, without modifiers): unscouted 45 to 86% (a second wave on a cut-off crew now weighs 8% more, from 89%); the best squad with the hex fully known never passes the 90% cap. A false call's bait on Auto: 28 to 51%. Act I archetypes met again in Act II by Sergeants were not measured by hand.
- **Guards** changed for hand play: pod beacon 6 units (from 3), listening post 6 (5; one Mote of the larger pod is now a Sentinel, as 30 wins of 30 showed it was a walkover), quiet ground 7 (6), precursor cache 5 (6), courier hunt 4 (5); lighter elite pod and trap pod at tier 2; a false call never rolls *contested*.
- **Variety** (24 campaigns, the gate players answering Eden). At their own pace (Act II in about a week): 17 meet 8 kinds, median 9, fewest 5; no two lists alike; never the same pairing twice running. The seeds that miss 8 had fewer than 8 calls in all (5 to 7), so no draw could give it to them: story squads, the convoy, the Plough and each chapter's 12 quiet hours block about a third of that week. With the story moving every third session: all 24 meet 10.
- **Players** (Act II, 24 seeds; the answering player answers while the story waits and with any squad left at a session's end): ignoring Eden, median 21.5 sessions; answering, 22, with 1.06 times the soldier XP and 56 calls answered. Stronger, not sooner, and still well under half of the calls. Answering seed 11 once had a Hungry spell of 1,050 minutes: the scripted player sent settlers to a Contested centre with empty stores, which it no longer does. A real player gets no warning on the send-down sheet yet. Seeds 8 and 7 ran 16 and 6 sessions longer: seed 8 lost the Plough battle once and rebuilt; seed 7 won it first time but took longer to be ready. Whether squads tired or hurt on calls caused either was not established. A call's wounds and fatigue are those of any mission, and the card gives no warning of its own about the finale.

**Store and rewarded ads (M4i).** The bible's rules stand: Cryo-stock is the only premium currency, ads are always opt-in, the whole story can be finished without paying, and nothing that wins the ground war is for sale.

- **What can be bought:** Cryo-stock, in packs. Cosmetics later, if the owner wants them (paint schemes, helmet variants, emblems), and never with stats.
- **What Cryo-stock buys:** the standard wake (25 for 5 colonists) and speed-ups. A speed-up costs 1 Cryo per 15 minutes it removes, and a timer can be sped to no less than a quarter of its full length. It works on builds, upgrades, research, crafting, healing, repairs, the shuttle's repair or rebuild and a wake's thaw, and on a squad's way home, never its travel out or its time on target. The speed-up sheet offers the whole step and, where that is more than one Cryo, a single one beside it.
- **What an ad rewards:** 5 Cryo-stock, or 30 minutes off one timer (never more than half of what is left). At most 5 a day, counted on the server's day. Ads never interrupt: they are offered only on the Store and on a timer's speed-up sheet, never in a battle, an incident, a story scene or the first session, and never as a condition for anything.
- **Never for sale, by ad or by Cryo:** Alloys, Rations, Data, Precursor salvage or Charge; soldiers, gear or XP; anything that changes a roll, the odds, a garrison, interception, the Alert or Detection; skipping a counterattack, an incident, a sweep or a story choice; protection while away.
- **Offline fairness:** nothing bought acts while the player is away, so a paying and a free player who are both offline are equal. The free daily 5 Cryo, Kindling medical loads and events keep wakes open without paying.
- **Trust and safety:** the server grants every purchase and ad reward (a receipt from the payment processor, a server-to-server reward callback from the ad provider), once per receipt and never from the client. The store is behind a switch, so the game ships complete without it. Moving to the App Store or Google Play later means their in-app billing (M7).

*M4i rules as built.* Rules only (`src/data/store`, `src/shared/store`); the screens and art come after. The switch is the server's `STORE_ENABLED`, off unless it is exactly `true`. It stops selling and spending only: off, `speedUp` and ad callbacks are refused and nothing is for sale, while verified receipts are still recorded and waiting grants still reach the colony. No save version change: every new field is optional.

- **Speed-ups** are one recorded action, `speedUp` (timer and the most Cryo to spend). It costs 1 Cryo for every started 15 minutes it actually removes. All removals on one timer together may not exceed three quarters of its full length, and at least a minute is left, so the simulation finishes it and never the action. Where a timer's full length is not kept (healing, a dropped team's walk home, an improvement started while the store was off) it is what was left at the first speed-up, which only makes the floor stricter. Minutes are the timer's own: a fast builder's are fewer.
- **Which timers:** room builds, upgrades and repairs, deck digs, Eden improvements, hull-room upgrades, running research and crafting (not waiting queue entries), healing and wounds, Hangar repairs, the shuttle's repair and rebuild, the thaw, a returning squad and a dropped Cinder team. Not: travel out, time on target, fatigue, respec rest, training, the Cinder course, a walk to a garrison post, the Long Convoy, warnings or Ash Restoration.
- **A sped shuttle repair keeps its dice and the Aegis's odds:** the interception, cargo and crew draws stay those of the minute the run was due, and the Alert, Vigil and dark-running parts of the chance are those of the first payment. Flight order, cargo, pad, upgrades and pilot stay the player's own.
- **The wallet:** only the server adds Cryo, from tables no client can write. A receipt counts once and a view once by primary key, and the five views a day by a unique (player, day, place) key across all three slots. The colony takes a grant at its next sync, once, even above the 500 cap (the cap still stops the daily gift). A grant waits for its slot if the colony is deleted first.
- **A paid purchase is never lost:** a verifier that fails answers with a server error, so the provider sends again. A pack taken off sale stays in the list, marked `retired`, and is still granted. A verified receipt naming an unknown pack, player or slot is kept in `unmatched_receipts` for someone to settle by hand. Purchase records have no foreign key, so deleting a user or a colony keeps them.
- **Grants** are read oldest first, 50 of a kind a sync. The colony forgets a grant's id only when the database confirms its mark.
- **The store never stops a sync:** if its tables fail, the error is logged, the sync goes on and the grants wait.
- **The row lock** compares an integer `revision` that a trigger counts, so writes by an older function count too. Without the column the function falls back to `updated_at`.
- **A speed-up is never backdated:** one stamped more than 5 minutes before server time is refused and the rest of the sync applies. Offline, the client shuts spending until the next sync. `wake` keeps its own minute: a free player can order it offline, and refusing it would lose what they did.
- **A dropped Cinder team** keeps its own ledger, and where teams share a return minute the strictest decides. Healing is shown and removed in whole minutes.
- **An ad's speed-up** obeys the quarter floor too. If the timer has finished or can be cut no further by the time the reward arrives, it pays the 5 Cryo instead.
- **Ads are not offered** in the prologue or the story's first hour, in an opened battle, during any incident, while an event card waits, or for Cryo at the 500 cap.
- **For sale:** nothing. Packs have a shape and no price, and the list is empty. No payment or ad provider exists: the verifier is an interface with no implementation, so both callbacks refuse everything.
- **A limit of the fairness rule:** a purchase changes no roll, odds, garrison, Alert or Detection at the moment it is made. A build or a heal that finishes sooner still has its ordinary effect sooner (a Dampener Core lowers Detection earlier, a healed soldier stands in a garrison earlier). That follows from the list of timers above.
- **Before switching on:** apply both M4i migrations before deploying the functions, then choose providers and write their verifiers (`supabase/config.toml` already lets their callbacks through without a player session), and settle the open questions on accounts, refunds and deleted colonies.

*M4i art as built.* Pixel art in the existing palette, no colour added (`src/game/store/art.ts`, made by `ensureStoreArt` in `src/game/store/artSource.ts` when a screen first shows it, so nothing is painted while the store is off).

- **Packs:** the top bar's Cryo-stock canister drawn large and always at one size, so a bigger pack is only more canisters: one, three on a tray, six in a carry frame, twelve in a ship's case. Plain steel: no gold, sparkle, ribbon or alarm colour, and a test holds them to it. A pack's exact amount is the card's number, never the picture. `packStep` picks the picture for any number of packs.
- **Icons:** the speed-up is a dial with two chevrons (the calls' last hours keep the hourglass), the ad offer a ship's screen with a film ready to play. Neither moves.
- **Header:** the Ember's cryo stores, with racks of the same canisters, a porthole on Eden and a crew member at the counter. A store room, not a shop.
- **Lab:** `pixel-lab.html?only=store`, on the sheets' own colours at 1x and 2x and in high contrast. `tests/pixel/store.test.ts` measures the same.

*M4i screens as built* (`src/game/store`). With the switch off no control, word or picture of the store is made; offline counts as off.

- **The door** is the Cryo-stock chip, drawn as a button while the store is open. No row is added; where the short bar folds the chip away it is behind More, and the bar folds again as the Store opens.
- **The Store** is one sheet: the header, the title, the balance, what Cryo-stock is for, the packs, the free ways and the ad with how many are left. With no packs it says nothing is for sale. No prices are shown anywhere.
- **Speed up** is a small button on the timer's own sheet (a room, its crafting and Hangar repairs; a colonist or soldier; a hull bay and the war table's Shuttle Bay; a settlement; a research node; a mission on its way home). A dig has no sheet of its own: while one runs, the action cluster's Digging button opens its speed-up. The speed-up sheet shows time left, what it becomes, the cost, the floor and Confirm, which spends the most that helps and that the player holds. The ad choice is under it.
- **Stricter than asked:** the Store and the speed-up buttons are hidden wherever ads are refused for the moment, not only the ads: the prologue, the first session, an opened battle, while any incident burns and while a story choice waits.
- **Provider:** `StoreClient` (buy, watch an ad) has no implementation in the product; without one the buttons say why. Granted and pending come from the server's reply, and the Cryo-stock arrives with the next sync.
- **Dev switch:** `?store=fake` (a pretend provider with test packs) or `?store=on` (nothing configured), in a dev build on the local backend only; `?backend=local` with it. The fake runs the server's own handlers.
- **Not done:** prices and real packs (owner's question); not tried with a real screen reader; the header picture is drawn at half size on a 1x screen narrower than 384 px.

**Accessibility (M4h).**

- **Text size** from 80% to 150% in four steps, applied to every text style, with sheets that reflow (no clipped text at 150% on a 360 by 640 portrait screen). A legible font option.
- **Colour-blind palettes** for deuteranopia, protanopia and tritanopia, covering the odds bands (green, amber, red), the Alert's five tiers, Detection's bands, the squad's blue against the Aegis's red, health strips, intel levels and the war table's overlays (held land, Aegis zones, Signature). **Nothing by colour alone:** the odds bar always shows its percentage and a band word, the red band is hatched, an Alert tier always shows its number, and threat markers differ by shape.
- **High contrast:** a stronger panel and outline set for the UI. The map palette stays restrained.
- **Reduced motion** (it exists for the battle; extended everywhere): no screen shake, no slow motion on kill shots, instant camera moves on the board and in the cutaway, a steady red outline in place of an incident's flashing room, and the night tint and sweep effect without animation. In every mode, nothing flashes more than 3 times a second.
- **Holds and gestures:** every hold has a tap alternative (End Turn: tap, then tap Confirm; Leave on a counterattack: a confirm sheet rather than a 3-second window), every long-press has a visible ⋯ button, and every drag a tap-tap path, as now.
- **Relaxed timers:** mid-mission event windows doubled or switched off (the leader then always decides).
- **Screen reader and keyboard, as far as a Phaser canvas allows:** a hidden live region reads out reports, toasts, incident and counterattack warnings, sweeps and the start of each battle turn; an off-screen mirror of the open sheet gives each action a labelled button, so a screen reader and the keyboard (Tab, Enter, Esc) can work any sheet; the canvas has a focus ring for the selected room, hex or unit.
- **Captions** for key sounds once audio lands (the sound cues do not exist yet).

*M4h as built, part 1* (Settings, motion, holds, relaxed timers; palettes, high contrast and the font are in the second note; text scaling and their Settings rows in the third; the screen reader mirror and keyboard focus are still to come):

- **Settings** are stored a key each in `src/game/settings.ts` (old keys unchanged). The sheet opens from the title and from a gear in the top bar, with rows only for what works: reduced motion, battle speed, decision timers and, in an Act II colony, the Signature overlay.
- **Motion** is decided in `src/game/motion.ts`. No looping picture changes more often than every 167 ms in any mode, which is 3 flashes a second. Under reduced motion, whatever a tween moves jumps to its end, fades stay, and each room with an incident has a steady red outline.
- **Tap paths:** End Turn is a tap, then a tap on Confirm (or a hold); Leave opens a confirm sheet; the selected colonist has a ⋯; scrolling lists have a page button.
- **Relaxed timers** are the colony action `setRelaxedTimers` (normal 5 minutes, doubled 10, off). A choice made on a device is sent to each colony as it opens; a colony whose player never chose keeps its own.
- **Zoom and lists:** a Zoom button on the cutaway and the war table in every act: on the war table it goes through three zooms in turn, on the cutaway it steps out to the whole ship and back (closer in: a double tap on a room, the wheel, a pinch, E); the Calls list has the page button.
- **Not met yet:** dragging the camera has no full tap path on the war table or the cutaway.

*M4h as built, art and colour:*

- **Palettes.** `src/game/ui/palettes.ts` holds the colours that carry a meaning, once as designed and once for each of deuteranopia, protanopia and tritanopia; `theme.ts` puts the chosen set into the shared colours. Within a group (odds bands, health, sides, Alert tiers, the table's borders, intel, lanes) every pair stays at least 20 CIEDE2000 apart as that player sees it (18 for the Alert's five tiers). The pixel art keeps its 256-colour palette: only the war table's borders, zones, Signature rings, intel frames and Alert medallions are recoloured, as they become textures, and only when a palette is on.
- **Nothing by colour alone.** Odds in the Squads tab and mission sheets carry a word (good, fair, poor), the poor band and high Detection are hatched, the Alert chip shows its tier's number, strike lanes are crosses where routes are dashes, room lights are a disc, a triangle or a square, and Aegis units are diamonds on the minimap.
- **High contrast** makes panels solid with thick bright edges and lifts words to 7:1 (4.5:1 otherwise). The map and sprites do not change.
- **Legible font:** Atkinson Hyperlegible Next (SIL Open Font License, two Latin weights, 25 KB), fetched only when chosen. Data text runs about a quarter narrower than Plex Mono, headings about a fifth wider than Barlow Condensed.
- **Lab:** `pixel-lab.html?only=access` shows every group as designed, as a colour-blind player sees it, and with the option on. `tests/accessibility/palettes.test.ts` measures the same.
- **Not met yet:** float texts in battle and the resource colours in reports keep fixed colours, and long headings wrap sooner in the legible font.

*M4h as built, part 2* (text size, the remaining Settings rows, leftovers):

- **Settings** has a row for text size, the legible font, the palette and high contrast. Choosing one starts the scene again (the colony saves first) and reopens the sheet where it was. Settings is not reached from a battle.
- **Text size** is 80, 100, 125 or 150%. Every UI font size goes through `textPx` / `fontPx` (`ui/theme.ts`); labels on the pixel art keep their size. Sheets measure their rows; lists, story cards and long results page; a box that cannot grow shrinks its word, never below its size at 100%.
- **Large text on a phone:** lists take the whole screen; Squads and Research show a strike as its one line (a tap opens the Colony tab); with a strike card up the colony's call and story chips wait; on a screen under 700 px high the battle drops the standing how-to-move hint and may put five abilities to a row.
- **The top bar** on a narrow screen that is low (under 700 px) or set to large text shows stocks, power, the dials and warnings, the rest behind **More**: at 360 by 640, three rows with a warning (about 140 px, from four and 185) and about 180 px at 150%.
- **The page button** has its own strip under a scrolling area.
- **Leftovers:** a rescue call with nobody brought out says *Call failed*; a Silent call fought by hand rolls no notice (left to resolve itself, the roll is made then); odds carry their band word (a risk is worded from the player's side, so a low one is *good*); the move hint names the tiles' look.
- **Test:** `tests/accessibility/textScale.test.ts` lays the screens out at 150% on 360 by 640 with both fonts on a stand-in for Phaser with average glyph widths, and names every file that draws words. It is not a render: the war table's two buttons and the cutaway's labels are checked by eye only.
- **Not met yet:** the board is a narrow band in battle at 150% on 360 by 640; the colony's tip card and action buttons crowd the cutaway there; the Squads roster shows one soldier a page; the shuttle's order buttons give a plain percentage.

*M4h as built, the notification list and the first Codex:*

- **The bell** sits beside the gear. It counts what needs an answer: strikes, squads in contact and battles left open, mid-mission decisions, calls in their last hours, rooms with incidents, story choices, and a grounded shuttle that can be rebuilt. Idle research, idle workshops, wrecked rooms and no work under way are listed but not counted. The list is read from the state (`src/game/notices`); only the last 20 toasts and away reports are kept, per colony, on the device. Where the bell would add a row to the top bar, the chips narrow to their words, then take their short names.
- **The Codex** (`src/game/codex`) opens from the Ship status sheet and from the colony's Settings, not from the title (no colony is loaded there) and not from a Wren button (there is none yet). Sections: Archive fragments (one, after chapter 8), Aegis files, Wren's 13 logs, the Kindling log, places, people, and tips with story cards. Only what was met is listed; counts stop at the act the story is in. "New" marks are kept on the device.
- **Units met** are the one thing added to the save: `ColonyState.met`, optional, noted when a squad reaches its target and when a force lands on held land. A save from before it starts from the garrisons of the story missions it won.
- **Replays** show a card again and write nothing. The prologue's cards and the endings are not in the Codex (the title replays the endings).
- **Not met yet:** a strike notice goes to the strike cards, which show the most urgent first; a finished build or research leaves no entry of its own, only the idle one.

*M4h as built, part 3* (battles with large text, the screen reader mirror, the keyboard):

- **The board keeps 45%.** On a portrait screen where the standing controls would leave less (360 by 640 at any text size, 390 by 844 from 125%), the battle folds them: one card for the soldier, the actions and abilities in a tray behind **Actions** that shuts after a choice, the camera buttons behind **View**, a twist's or the Plough's line behind **Notes**, and no standing move hint. Measured at 59 to 69% of the screen; one extra tap for an action, none for a move or a shot by tapping the target. 390 by 844 at 100% is unchanged (so a landmark's line there still lies over the top of the board).
- **Large text elsewhere:** a briefing and a call's card put the odds and their buttons first and take the screen under the header; a mid-mission card takes it too; Squads lists the soldiers before the slots and presets; on the war table and cutaway a button that would lie on a banner, a chip or the action buttons is left out (the Signature switch is also in Settings, pinch zooms, the Colony tab has the story chips).
- **Mirror** (`src/game/access`): read off the display list four times a second and written only on change. Every button speaks for itself, hand-drawn tap targets are marked, scrolling sheets give all their rows and actions, and words belonging to none are read as rows. Live regions say toasts, banners, the event line, strikes, mission banners, every incident, sweep and call, the combat log, previews and the chosen soldier; a repeat within 6 s is dropped.
- **Keyboard:** Tab and Shift+Tab walk the mirror's buttons with a ring on the canvas; arrows step between buttons, or with none focused between rooms, build spots, hexes or tiles; Enter and Space press; Esc closes or goes back. **The next soldier in battle moved from Tab to N.** Settings lists the keys on a device with a keyboard.
- **Checks:** `tests/accessibility` (fonts measured from the shipped files by `scripts/measure-fonts.mjs`), and in a real browser `scripts/keyboard-check.mjs` (found a colony, crew a room, build, one battle turn, keys only) and `scripts/large-text-check.mjs` (no overlapping controls on the cutaway and war table).
- **Not met yet:** not tried with a real screen reader. Colonists and squads on the board cannot be picked by keyboard (rooms' Add worker, the Squads tab and the banners cover the same actions). Research tiles scrolled out of view reach the mirror only through the page button. Camera drag still has no full tap path on the war table or cutaway.

**Cohesion in M4.**

- **One dial per act.** Act I shows the Aegis Alert alone, and Act II adds Signature and Detection. Nothing in Act I is counted toward the Signal; a test checks it.
- **Nobody dies offline.** Kindling crews' fates are fixed at the ambush and never change on a clock. Boarders kill only while the player is online in the strict sense; auto-resolve, Cinder drops on Auto, the convoy, sweeps and offline incidents injure; story attacks and the convoy count online minutes. `tests/colony/nobodyDiesOffline.test.ts` grows with every slice.
- **Two modes at most.** The Research and Squads tabs, the Ship status and Signal sheets, the Store and Settings belong to the vault; a drop, a strike or a mid-mission event is answered from its notification or the board, so it counts as Eden. The Act II player's gate checks every session.
- **One grammar.** Every new room, node, soldier, drop, strike and store item is a sheet whose actions show their cost or the reason they cannot be taken.

**Not in M4.** Acts III to V and what they bring (Kindling K-16 and chapter 12, running dark, hiding, whisper probes and every later Pale threat, Sparks and the Spark Forge, the Castellan in a counterattack, Act III's research effects, the Strike array, Hot Drop, Long Orbit), and from the bible's other sections: squad bonds, trauma traits, hero arcs, staff posts, Legacy and Major, Relics, the Construct Workshop, the Daily Dispatch, speech bubbles, web push notifications (M5); Weekly Operations, Endless Frontier and Ironman (M7). See Open questions.

*M4h as built, the balance pass.* `npm run balance:act2` (both acts; `scripts/balance-act2.mjs`, jobs in `tests/balance/measure.ts`, bands in `bands.ts`) plays independent parts on two processes, about 27 minutes in all, and writes `docs/balance-report.md`; `--quick` is about a minute and writes nothing. Until the parcels were listed alphabetically the tests built other maps than the game, so hand-play figures from before are replaced by the report's. Fast guards: `tests/balance/drift.test.ts`. No game number changed in this pass.

- **Gates** (24 seeds): Act I 14 to 20 sessions, median 15; Act II 18 to 30, median 21.5 with calls ignored, 17 to 39 and median 22 answering them. No seed is blocked, none is Hungry, Detection at most 50.
- **Act I's slack.** Three seeds still finish at 20. Two take only a partial success or a failure at Sentinel Line several times running; the third spends 7 sessions on Kel-Vas, losing the scripted player's four-in-five roll twice. Taking one warden or one sentry off Sentinel Line's second pod changed no seed's sessions, so nothing was changed.
- **Kel-Vas by hand is not met.** The calls' battle player wins 0 of 64 with the squads the Act I player brings (about one Sergeant, three Corporals and a Private or Recruit). In a probe it also won none with abilities and the boss singled out, or with five Sergeants in Mk II, and 0 to 3 of 16 against Kel-Vas alone. The bible gives no band and the engine test's small-map fight still passes, so the boss was left as written; it needs a human playtest, or a battle player that hunts a cloaked boss.

*Battles by hand, as built (after M4h).* Hand play could not be won: the scripted player won no Gather, Capture or Sabotage and never beat Kel-Vas. Two causes. **The test player** backed away from pods it could not see, sat on overwatch out of range while one soldier was shot, and read the live positions of enemies out of sight; a new one (`tests/battle/fairBot.ts`) knows only what a player sees, closes up to a fight and uses the abilities that pay. It plays the calls as well as the old one, and against whole garrisons still wins almost nothing. **The game:** a hex's garrison is three to five pods of three to five units, two or three times a call's, against five soldiers of 4 to 8 health who do not heal; three Sentinels alone outlast five Privates. Better aim, weaker enemy aim or more armour barely moved it; fewer units did. Hence the field rule above, and for Kel-Vas, who beat the Act I squad about half the time even alone, his two hand-played numbers. The same held for an Elite presence's Castellan: with the rest of the field cut to nothing, Elite captures were still won about one time in eight until its blow was lowered. All travel in the battle's setup (`BattleSpec.pods`, `boss` and `elite`), so a battle opened before them replays as it was. No unit's Auto value, no formula and no pod stage changed. Measured figures are in `docs/balance-report.md`; guards in `tests/balance/handPlay.test.ts` and `tests/missions/handField.test.ts`. Not yet done: a human playtest, and story sites other than Kel-Vas were not measured by hand.
- **Plain missions by hand** (unscouted, 48 seeds, no band given): Gather, Capture and Sabotage 0%, Assault 0 to 4%, Scout 42 to 71%, defense 15 to 48%, while Auto offers up to 95%. A hex's garrison is four pods of about three, which this battle player does not survive. Whether a person can is not known.
- **The Long Convoy's first ambush** by hand: 71% over 6 colonies, 48 fights; Auto 95%.

**M4 gate.** Every slice gate above passes, the Act I gate still passes, and a player who finished Act I plays through Act II without help and wants to keep going.

**M4 open questions for you**

- [ ] **Store and ads:** do they ship in M4 at all, or stay switched off until the soft launch (M5)?
- [ ] **Prices:** the Cryo-stock packs and their prices, and whether to test the bible's starter pack and monthly supply pass.
- [ ] **Payment processor and ad provider:** the bible names Stripe as an example processor; no ad provider is assumed. Which ones, and does the provider offer server-side reward checks (M4i needs them)?
- [ ] **Ads and privacy:** consent for personalised ads by region, and the minimum age, if ads ship.
- [ ] **Cosmetics:** sold in the store in M4, earned only, or later?
- [ ] **Speed-ups:** should Cryo-stock speed up research and crafting (progress, but not ground-war power directly), or only builds, healing and travel home?
- [x] **The Vigil over the Landfall:** decided in M4c and confirmed by the user: the +15% applies in Act I from chapter 3, once the story opens the Shield Array (with the Countermeasure pods), and always from Act II. This is the most conservative option that keeps Act I's interception inside its targets: the chapters before 3 fly at the plain 5 to 10%, and from chapter 3 on 20 to 25% (a 10 to 15 point jump the Shield Array already signals). The choice is data, not code: set `VIGIL_INTERCEPT_ACT1` to `'from_start'` or `'never'` to change it. Sandbox colonies (no story) count everything as open. Still open for you to overrule.
- [ ] **Pre-story colonies:** should a `sandbox` colony be offered a jump into Act II, or stay on Act I's rules for good?
- [ ] **The ship's Foundry:** the crafting room shares its name with the Aegis's Foundries on Eden. Rename it (for example *Plate Shop*)?
- [ ] **The squad leader rule:** apply "a leader of Corporal or higher" from Act II only, as planned, so Act I's recruits can still launch?
- [ ] **Deferrals:** the "Not in M4" list leaves out several systems the bible describes for Acts I and II (bonds, trauma, hero arcs, staff posts, the Construct Workshop, the Daily Dispatch, speech bubbles, push). Is that acceptable for "every system works through Acts I and II", or should some come into M4?
- [ ] **Research pace:** the bible's costs (tier 1 at 50 Data and 30 minutes) make research quick against Act I's 40 Data an hour. Keep them, or double tier 1 and 2 if the Act I and Act II players finish their trees too early? *Measured in M4a review (seeds 1 to 6):* the scripted Act I player ends with 4 to 6 tier 1 nodes (the gate allows 4 to 12), 78 to 114 salvage, 450 to 750 Data and no Dig Site or vault, so all its salvage came from missions (about 20 a day). Tier 2 costs 200 Data and 3 hours against about 40 Data an hour, so the roughly 23 non-Precursor tier 2 nodes take about 5 days of Data, less than Act II's planned 7 to 9 days. Salvage demand in Act II (Precursor nodes about 280, tier 3 rooms 20 each, shuttle upgrades 20 to 30) is well above mission income, so Dig Sites (an expected 24 a day each) and vaults matter; that looks intended. No change yet: revisit when M4d and M4e add their own sinks.
- [x] **The Kindlings' number and split (M4j):** settled: sixteen, split as written, K-16 held for Act III. Each carries about 300 crew woken from the sleepers (see The Kindlings).
- [x] **Time pressure on a found wreck:** kept as written (Wounded after 3 days; +1 Signature from Act II, which Go quiet removes).
- [x] **Lost and taken crews:** settled, heavier: the user asked for heavier losses. Four crews died in the crash, two were taken, and a surviving wreck holds 20 to 45% of its 300; escape pods from the *Ember* and the Kindlings are scattered near the wrecks.
- [x] **The tutorial's order:** settled: rooms, then the fleet exercise, then live fire.
- [ ] **Ship engagements after the prologue:** they are prologue-only, to keep the cohesion pass's rule that orbital threats are vault incidents. Should they return for the set pieces (the High Vigil, the Silent Harvest finale), or stay a one-off?
- [ ] **The live-fire map:** the Anvil range is hand-made and smaller than 56 by 56, the one exception to the large-map rule, so the lesson fits in 6 minutes. Acceptable?
- [ ] **The three Marines:** the live-fire exercise's three Marines start on the roster (out of the 20 awake). Keep them, or start with an empty roster as before?
- [x] **Names and marks:** settled (Dec 2026). The user asked for poetic, military sci-fi names: the bastion world is **Steadfast**, its orbital shipyard ring **the Cradle**, its training ranges **the Anvil**, the *Ember*'s spinal gun the **Dawnbreaker**, hull number **CV-77** and the **Undying Flame** insignia. Each Kindling also carries a poetic name beside its number (see The Kindlings).
- [x] **Kindling pilots:** settled: pilots give bonuses, as shuttle pilot (−2 to −4 interception by flight rating) and Point Defense spotter (+5 block); see Pilots.
- [x] **New Kindlings:** settled by the owner on 26 December: only K-01 and K-02 can be made to fly again; no new hulls. See Two Kindlings, never sixteen.
- [ ] **The map's size:** three regions of about 37 hexes each make the board about 120 hexes after Act II, against the bible's "about 90 hexes of interest" for the whole campaign. Is that the right scale for the war table on a phone?

### Working rules, cut list and open questions

**Working with Claude**

- Claude writes code, data files, tests and in-game text from this document. You play each build, judge whether it is fun, make the calls and direct the art.
- Build in thin slices: one feature playable end to end before starting the next.
- This document stays the source of truth. When the design changes, change the doc first, then the code.
- Rules with numbers (hit chance, auto-resolve odds, economy ticks, offline progress) get automated tests, so balance changes cannot quietly break them.

**Art and audio for a solo build.** Use placeholder shapes or asset packs until M3. Commission or buy final low-poly art and audio only after the battle prototype has proved fun.

**Already cut (the cohesion pass).** These are out of the design, not deferred:

- The real-time-with-pause orbital combat engine and its crew-stations screen (orbital threats are vault incidents). The prologue's ship engagements are not it: three scripted scenes, paced by the player and made of incidents (see Ship engagements).
- "Fly it", the shuttle minigame (replaced by run orders).
- Worked-tile picking and border-radius growth on Eden (replaced by held land and crewed improvements).
- Signature and Detection in Act I (they start in Act II).
- Fuel and Charge as currencies, and captured soldiers in auto-resolve.

**Cut list.** If time runs short, cut in this order:

1. Endless Frontier and New Game+ (moved to after launch).
2. The Walker suit and Ironclad tank.
3. Lamprey boardings and harvest swarms (Skiff boardings stay; the Pale stay overhead until Act V).
4. Improvements beyond Farm, Mine, Habitat, Wall and Dampener Pylon.
5. The Pale's ground force (the finale is fought aboard the *Ember* and on the board, with the Aegis as the ground enemy).

Never cut: tactical battles (as an option), auto-resolve, named colonists, the vault and its incidents, the territory board, the two meters (Signature and the Aegis Alert) and the *Ember*.

**Open questions**

- [ ] Team and budget: solo, a small team, or a studio? Solo, Claude. Milestones and roadmaps are not time based
- [ ] Platforms: web only, or also wrapped for the App Store and Google Play later? We b primarily. Wrapped in the future
- [ ] Launch languages beyond English? English for now. Design languages inputs to be dynamically changed and translated later for easy and reliable switching
- [x] Title: *Ashes of Eden*, chosen from *Silent Harvest*, *Ashes of Eden*, *The Quiet Frontier*, *Last Vigil* and *Beyond the Pale*; the others name acts and an ending. A trademark search is still needed before launch (M6).
- [x] Who built the Aegis? The Precursors, Eden's extinct civilization; "the Precursors" is their name.
- [x] The planet is Eden (Harrow IV is only its catalog number in the Harrow system). The harvesting enemy is the Pale.
- [x] Four modes, or one game? One game: the vault is home, the other modes hang off it, and they share one population, one set of resources, one clock, one threat dial at a time and one interaction grammar (the cohesion pass).
- [ ] Incident frequency: are the Incident pace targets (a lance every day or two in Act I, one or two incidents a day in Act II, three to five by Act IV) right for a three-session day, or do incidents need a daily cap so they never crowd out building? (M4c measured them against the pace table in the M4 plan with the numbers as written, and no tuning was needed; see "M4c as built". A day of more than 4 incidents in a room counts as a failure.)
- [x] Does auto-crew priority need player control in M3, or can the fixed order (Farms first while Rations are short) ship alone, with the reorder control in M4? Built in M3b3: the `crewOrder` action reorders a settlement's priority from its sheet, and Farms still come first while Rations are short.
- [ ] Should Vigil lances land while the player is offline, or wait like counterattacks? Offline they injure and never kill, but a wrecked room overnight may still feel unfair.
- [x] A hand-played battle pauses its mission. An opened battle left untouched for 24 hours auto-resolves on Cautious with no deaths, so a squad cannot be parked forever (M3c review).
- [ ] Hand-played results are replayed by the server, but one with no proof is still taken (without Cryo-stock). Should a leaderboard (M5 or M7) refuse those, store each log's hash and, at M7, salt the auto-resolve seed?
- [ ] Store: should buying need a linked account? Play uses anonymous sign-in, so clearing the browser loses paid Cryo-stock.
- [ ] Store: what happens on a refund or chargeback? There is no reversal path.
- [ ] Store: what happens to unspent paid Cryo-stock in a colony the player deletes? It is destroyed without warning.
- [ ] Should the reorder of auto-crew priority be per settlement or colony-wide?
- [ ] Is 20 points of success for full intel the right size of boost, or does it make Scout missions compulsory before every assault?
