# Last Horizon: Game Design Bible

Dec 14, 2026 · @Alvin

## Premise, tone and pillars

*Last Horizon* (working title; *Outpost Zero* is the alternative) is a sci-fi survival game for the browser, on desktop and phone. It mixes a hex colony builder, XCOM-style turn-based squad battles and real-time-with-pause ship combat. Every acre you claim makes your colony a little louder, and something out in the dark is listening.

Humanity is losing a war of survival against the **Harvesters**, a cold, hyper-advanced alien empire. They do not conquer worlds; they strip them of their **bioavailability**, their biological capacity to support life, and leave lifeless, barren husks behind. As commander of humanity's last heavy flagship, the ***Meridian***, you lead a covert colonization mission far outside known space. The ship carries seed stock, fabricators, a command AI and 40,000 people in cold sleep.

The target world, **Cinder** in the Harrow system, is not the empty sanctuary the briefings promised. It is a living world, and it is guarded. An extinct precursor civilization left behind an automated defense network on its surface: drones, constructs and fortified fabricators that are hostile to every intruder. Their vaults hold the weapon and energy technology humanity needs to fight the Harvesters. To save the species you must salvage that technology and grow the colony, without broadcasting enough intelligent activity to draw the Harvesters' deep-space scans.

**Tone.** Grim but human. The weary heroism of military sci-fi and its big, silent alien architecture; XCOM's tension of losing named people; Fallout Shelter's warm, readable colony life; the tense pause-and-plan ship fights of FTL-style games. Victories are small, costly and quiet.

**Design pillars**

1. **Every success makes you louder.** Expansion, orbital drops, power plants and research breakthroughs raise your **Signature Output**. Growth is a bet, and staying hidden is a strategy you build for.
2. **Named people matter.** Colonists have faces, traits and histories. Losing a veteran should hurt in a three-minute session.
3. **Two fronts, one clock.** The Grid on the ground, the Harvesters' probes in orbit. Neither can be ignored for long.
4. **Short sessions, long arcs.** Meaningful play in 3 minutes; strategic play across weeks.

## World, the enemy and the factions

The game has two enemies, and they never talk to you. One is the planet's old defense network, which you fight for ground and technology. The other is the empire that drove humanity here, which you hide from.

**The Harvesters (the apex threat).** A cold, industrial empire that drains worlds of their biological viability. Their motive is not faith or hatred: it is resource stripping. They sweep neighbouring sectors for signatures of intelligent life, because an active civilization means a rich, viable ecosystem worth harvesting. Power grids, comms traffic and industrial emissions read to them as beacons. They are seen mostly in orbit until the final act: fast recon probes first, then scout ships, then the harvest itself.

**The Grid (the frontier opponent).** Players also call it the Wardens. It is a relentless automated network of drones, constructs and fortified fabricators left by the **precursors**, an extinct civilization (their name is still to be chosen). The Grid is hostile to all intruders and does not negotiate, which keeps the enemy clear and readable: there are no alien politics to follow, only machines to outfight, hack and take apart. Its vaults hold the energy and weapon technology humanity needs.

| Grid tier | Role | Counter |
| --- | --- | --- |
| Drones | Scouts, harassment, resource raiding | Point defense, cheap infantry |
| Warden constructs | Garrisons, shielded infantry | Shield-breakers, flanking |
| Walkers and siege constructs | Siege, cover destruction | Anti-armor, Engineers' mines |
| Overseers | Command nodes that buff constructs and call reinforcements | Snipers, sabotage missions |
| Defense satellites | Orbital platforms that fire on anything in orbit over their region | Ship weapons, hacking |

**The Signal.** Every colony expansion, orbital drop and technology breakthrough raises your **Signature Output**. Stay quiet and you stay invisible. Push too fast without countermeasures and Harvester recon probes lock onto your sector, forcing you to defend the flagship in orbit while you hold the ground below. Engineers, the precursors' own sensor-dampener nodes and relay nodes can mask the colony, so every expansion is a trade between growth and silence.

**Human factions inside the colony.** Each has a leader, a research bias and a loyalty meter.

- **Command (Admiral Okafor-Reyes):** military doctrine, discipline, ship systems.
- **Founders (Dr. Imani Takeda):** agriculture, medicine, long-term settlement.
- **Salvagers (Dax Moreau):** scavenging precursor tech, black-market gear, risky experiments.
- **The Quiet (Chaplain Ilse Varga):** morale, faith, and the argument that silence is survival and that some precursor tech should never be woken.

**The ship's AI, *Wren*,** guides the player as a calm voice with her own secret: she knows more about why Command chose Cinder than she is allowed to say.

## Systems at a glance

&#91;embedded content: core systems · the growth loop and the Signal\]

Read the left column top to bottom for the growth loop. Every claimed hex, orbital drop and breakthrough also raises Signature Output. Signature above the noise floor builds Detection, which sends Grid counterattacks at thin hexes and Harvester probes at the ship. Dampening pushes back.

## Core loop and how a session plays

The game runs in **real time with offline progress**, like Fallout Shelter: timers keep ticking while you are away, and you return to a report of what happened. The player is the colony's commander and plays four connected layers.

| Layer | Inspired by | What you do |
| --- | --- | --- |
| Colony and flagship management | Fallout Shelter | Assign survivors and specialists to rooms in the planetary hubs and aboard the *Meridian* to manage food, power, repairs and precursor research |
| Hex expansion and capture nodes | 4X hex maps | Claim hexes for fertile soil, mineral veins and precursor nodes (power relays, sensor dampeners, fabrication vaults); spread too thin and your garrisons cannot hold |
| Ground skirmishes | XCOM | Deploy 4 to 5 soldiers from a deeper roster to clear Grid sectors, capture nodes and sabotage automated factories |
| Orbital and probe defense | FTL-style ship combat | Manage power, shields, weapons and crew stations in real time with pause, and stop Harvester probes before they jump out with your coordinates |

**Micro loop (30 seconds to 3 minutes).** Open the game, read the colony report, collect finished production, tap idle colonists into jobs, answer one or two events, start new builds, glance at the Signature meter, close the game.

**Meso loop (daily).** Choose a research target, queue a mission squad, set production priorities, staff the ship's stations, rebalance dampening against growth, repair damage from the last raid.

**Macro loop (weekly).** Push a territory campaign: scout a hex, assault its Grid stronghold, capture its node, build an outpost or a dampener on the cleared land, then manage the Signature spike that follows.

1. **Produce.** Colonists work rooms, ship decks and captured nodes to generate food, power, alloys, salvage and data.
2. **Decide.** Spend resources on buildings, gear, research, squad deployments, dampening or ship upgrades.
3. **Send.** Squads leave on scouting, gathering, capture or assault missions that resolve over minutes to hours.
4. **Resolve.** Missions return with loot, casualties, intel and sometimes a story choice.
5. **Expand.** Captured hexes become building land and node yields, and raise Signature Output.
6. **Hide or fight.** Signature feeds Detection. The Grid counterattacks thinly held hexes, and Harvester probes come for the ship, forcing a defensive turn.

**Active play.** Big missions can be played by hand as XCOM-style turn-based fights or auto-resolved with worse results, and orbital encounters can be flown by hand or left to Wren. These are the skill ceiling and keep the player from being just a timer clicker.

## Perspective, camera and controls

The player is the colony's commander and never controls one character directly. The game uses four views, each built for one job, and every action works with one finger or a mouse.

| View | Used for | Camera |
| --- | --- | --- |
| Colony | Building rooms, assigning colonists, events, raids | Side-on cutaway of the canyon wall with a slight 3/4 tilt; drag to pan, 3 zoom levels |
| Hex map | Scouting, missions, territory, nodes, the Signal | Top-down hex map of Cinder shown as a holographic war table; zoom from sector to continent |
| Tactical battle | Hand-played fights | Isometric 3/4 view, 4 fixed rotation angles, 2 zoom levels |
| Orbit | Ship defense, ship upgrades | Side-on view of the *Meridian*, the moon, Grid satellites and incoming Harvester probes and ships; pausable real-time combat |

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

Five tabs hold the whole game: **Colony, Map, Squads, Research and Ship**. The Ship tab opens the *Meridian*'s decks, built and staffed like the colony. On phones they sit in a bottom tab bar; on desktop they become a left rail, and detail opens in side panels instead of full-screen sheets.

A top bar is always visible with resource counts, the Signature meter (with Detection under it), a notification bell and the store. A **Wren button** opens the advisor: hints, the Codex and the current objectives.

| Screen | What it shows | Reached from |
| --- | --- | --- |
| Colony | Cutaway, rooms, colonists, Build button, event bubbles | Colony tab (home) |
| Hex map | Hexes, nodes, garrisons, squads in transit, Signature overlay, mission launcher | Map tab |
| Mission briefing | Intel, modifiers, success odds bar, doctrine, support, Launch | Tap a sector |
| Squads | Roster, squad presets, readiness | Squads tab |
| Soldier sheet | Class tree, rank, gear, traits, bonds, history, appearance | Tap any soldier |
| Research | Four trees, queue, costs | Research tab |
| Ship | Deck cutaway, crew, systems, Charge, fuel, orbit position | Ship tab |
| Orbital encounter | Ship and enemy systems, power bars, crew stations, pause | A probe, satellite or ship arrives |
| Battle HUD | Grid, ability bar, hit %, turn counter, objective | Launching a manual mission |
| After-action report | Outcome, XP, loot, casualties, story beat | A mission returns |
| Colony report | What happened while you were away | Opening the game after 10 minutes or more |
| Memorial Wall | Every fallen colonist, with cause and date | Colony, Command Bunker |
| Codex | Lore, enemy files, Wren's logs | Wren button |
| Store | Cryo-stock, opt-in ad rewards, cosmetics | Top bar |

**Unit overlays in battle.** Keep them minimal so the board stays clean. Each unit has one compact health strip directly above its head: thin pips, blue for the squad, red for the Grid, with a small shield segment when shielded. Class letters and names appear only for the selected or hovered unit and in the bottom panel, not over every unit. Status icons (overwatch, hunker, bleeding) are small single glyphs beside the strip. Overlays never stack into a tower over a crowd: when units are adjacent, strips stay small and do not overlap.

**Onboarding: the first 30 minutes.** Each step teaches one thing, and nothing is locked behind reading text.

1. **Prologue, The Last Burn (5 min):** watch the descent and pick which module to save. Teaches tapping and choices.
2. **First room (3 min):** build hydroponics and drag in three colonists. Teaches building and assignment.
3. **Power (2 min):** the lights flicker; build a reactor. Teaches resources and upkeep.
4. **Night One (8 min):** a scripted three-soldier battle against drones. Teaches move, shoot, cover and overwatch.
5. **Eyes Out (5 min):** send a scout across the map, with the timer shortened to one minute. Teaches the map and timers.
6. **First research (2 min):** pick a Doctrine or Settlement node. Teaches research and choice.
7. **Free play:** Act I objectives appear in the Wren panel.

Later systems (the Signal, factions, ship defense) are taught by a short Wren prompt the first time each one matters. XCOM veterans can skip the battle tutorial, and every tutorial can be replayed from the Codex.

## Colony management systems

The colony is a cutaway side view of the landing site that grows outward and downward as you build, in the Fallout Shelter style, but with a surface layer exposed to attack.

**Resources**

| Resource | Source | Used for |
| --- | --- | --- |
| Rations | Hydroponics, farms | Colonist upkeep, morale |
| Power | Reactors, solar fields | Every room; shortages stop production |
| Alloys | Mines, salvage | Buildings, armor, weapons |
| Precursor salvage | Missions, fabrication vaults, wrecks | Precursor research, advanced gear |
| Data | Labs, scouting | Research points |
| Cryo-stock | The ship | New colonists, 5 per standard wake, plus larger story wakes |

**Colonists.** Each has a name, age, three traits (for example *Steady Hands*, *Haunted*, *Born Farmer*), a skill spread across Engineering, Combat, Medicine, Agriculture and Command, and a morale meter. Assign them to rooms or squads; the better the fit, the better the output. Colonists who survive missions gain ranks and scars. Dead soldiers are added to a Memorial Wall that has gameplay effects: morale bonuses for honoring them, grudges against commanders who waste lives.

**Buildings**

- **Habitat:** barracks, quarters, mess hall, medbay.
- **Industry:** reactors, foundry, hydroponics, fabricator.
- **Military:** armory, training range, drop-pad, command bunker.
- **Science:** lab, precursor vault, construct workshop.
- **Stealth:** dampener array, baffled vents, signal relay.
- **Defense:** walls, turrets, shield pylons, siege shelters.

**Production policy.** The player sets colony-wide priorities (Food, Industry, War, Science, Morale). Each priority shifts how colonists default their idle time, which makes the 'dictate what the colonies produce' request a real strategic dial rather than a menu.

**Planetary hubs and the flagship.** The main colony is the first planetary hub. The *Meridian*'s decks are managed the same way (see The flagship, the Signal and Detection), and colonists move between them by shuttle.

**Colonies, plural.** After the first outpost, each settlement has its own specialty and supply line. Linking them with roads or beacons lets them share resources, but long lines are loud and are targets for Grid raids.

## Base building and colonist control

The main colony is a grid carved into the wall of Ashfall Canyon: one **surface row** exposed to attack and up to six **underground layers**, each 10 cells wide.

**Placing rooms**

1. Tap **Build** and pick a room; valid cells glow.
2. Tap a cell to place it. Construction starts and needs at least one free colonist; Engineers build 50% faster.
3. Rooms are 1 to 3 cells wide. Placing the same room next to itself merges them, up to 3 cells, for a 10% output bonus per merged cell.
4. Tap a finished room to **Upgrade** it (3 tiers), **Move** it (only when empty) or **Demolish** it (50% refund).

**Digging deeper.** A new layer costs Alloys and an Excavation timer. Deeper layers are safer from raids but each room there draws 1 extra Power.

**Assigning colonists**

- Tap a colonist to see skills, traits, morale and job. Drag them to a room, or tap **Assign** for a list of rooms sorted by fit.
- **Auto-assign** fills every room by best skill match and skips anyone you have **locked** in place.
- Each room holds 2 to 6 workers. Output scales with the sum of the matching skill, so a Born Farmer in hydroponics is worth two average workers.
- Idle colonists follow the colony's production policy.

**Collecting and overclocking.** Finished output floats above a room as an icon; tap to collect. A room can be **Overclocked** to finish its cycle at once, with a chance of an incident (fire, power surge, injured worker) that you must answer within a minute.

**Colonist needs.** Each colonist eats 1 Ration per hour and needs a bed in Quarters. Morale comes from food, rest, victories and the Mess Hall. Below 40 morale a colonist works 25% slower; below 15 they may strike or desert to the Salvagers' camp.

**Speech bubbles.** Colonists raise small requests and problems (a feud, an idea, an injury) as bubbles. Tapping one opens a short event with a choice. These are the colony's everyday stories.

**Raids on the colony.** Raids hit the surface row first. Turrets and walls fight on their own, and colonists fight back with their Combat skill. You can drop a squad into the fight, or switch to a tactical defense battle. Damaged rooms stop working until repaired; fires spread one cell per minute until put out.

**Colony look and feel.** The base reads like a military dig site: XCOM's cutaway "ant farm" and command-centre clarity, the hard-surface weight of a Halo-era military installation (in our own designs), and Fallout Shelter's busy, tappable rooms. It is never a row of glued-together boxes.

- **Room spacing**
  - Every room is a prefab module set into its own bay cut in the rock.
  - Neighbouring rooms are separated by a band of reinforced rock with a steel bulkhead door, so each room reads as its own place. Merged cells of one room stay one continuous module.
  - Layers sit on thick decks: rock with a steel I-beam and cable trays, about a third of a room's height.
- **The lift**
  - A lift shaft runs down the left side of the colony, outside the 10-cell grid, from a surface head-frame to the deepest open layer.
  - Colonists ride the lift car between layers and walk through bulkhead doors along a layer. It is the colony's spine, like XCOM's central lift.
  - The lift is scenery only. It costs nothing and takes no cell.
- **Room shell**
  - An angular gunmetal and olive bulkhead frame with chamfered top corners, a stencilled sign plate (type code and number, for example HAB-02), and a thin muted light strip in the room's family colour.
  - Status lights: green when running, amber when idle or the tray is full, red when unpowered.
  - Habitat rooms have warm sodium ceiling lights; industry and science rooms have cold white work lights.
  - Tier 2 adds visible kit: more machines, armour plates, extra lights.
  - Fixtures are real military and industrial objects in a worn state: bunks and lockers, a serving counter, a fusion core in a cage, grow racks under lamps, a drill rig, a holo-table, crates on pallets.
- **Surface:** a fortified entrance with a blast door at the lift head, a comms mast, floodlights, sandbags and barriers, all set into the canyon rim.
- **Rock:** layered strata in a few variants, with rock bolts and mesh around the bays. It keeps the restrained palette.
- **Life and interactivity**
  - Colonists walk to their new room when assigned, through doors and by lift; the rules change their job at once, and the walk is only shown.
  - Idle colonists spread over Quarters and the Mess Hall instead of crowding one room.
  - Each room shows its staffing (one pip per workstation) on its sign plate, and a slim progress bar that fills towards a full tray.
  - Tapping a full tray pops a "+N" and flies the icon to its counter in the top bar.
  - Double-tapping a room zooms in on it; double-tapping again zooms out.
  - Reactor glow, lamps and machines animate cheaply.
  - Speech bubbles and incidents arrive with events in M3.

**Outposts.** Each claimed sector can hold an outpost: a small 4-cell base with one specialty (Mine, Farm, Relay, Fortress or Lab). Outposts are managed from the map in a simplified view, and they connect to the main colony by supply lines that raids can cut.

## Building catalog

The colony has 29 building types across six categories. Costs are in Alloys (A) and Precursor salvage (S); effects show tier 1 / 2 / 3.

| Building | Category | Cells | Unlock | Cost | Effect by tier |
| --- | --- | --- | --- | --- | --- |
| Quarters | Habitat | 1–3 | Start | 100 A | Beds 8 / 12 / 16 per cell |
| Mess Hall | Habitat | 2 | Start | 150 A | Colony morale +5 / +10 / +15 |
| Medbay | Habitat | 1–3 | Start | 200 A | Heals 1 / 2 / 3 wounded at once; speed +0 / 25 / 50% |
| Rec Deck | Habitat | 2 | Act II | 250 A | Morale +5 / 10 / 15; tier 3 clears one trauma per day |
| Reactor | Industry | 1–3 | Start | 120 A | Power +40 / 90 / 150 per hour |
| Solar Field | Industry, surface | 2 | Start | 80 A | Power +20 / 40 / 60 per hour; no workers; raid target |
| Hydroponics | Industry | 1–3 | Start | 100 A | Rations +60 / 140 / 240 per hour |
| Mine Shaft | Industry | 1–3 | Act I | 150 A | Alloys +40 / 100 / 180 per hour |
| Foundry | Industry | 2 | Act I | 250 A | Crafts armor; turns 1 S into 5 A |
| Fabricator | Industry | 2 | Act I | 300 A | Crafts weapons, gadgets, drones; 1 / 2 / 3 queues |
| Storage Depot | Industry | 1 | Start | 80 A | Resource caps +500 / 1,200 / 2,500 |
| Command Bunker | Military | 3 | Start, fixed | None | Squad slots 1 / 2 / 3; a Captain on staff adds a 4th |
| Barracks | Military | 2 | Start | 150 A | Fatigue recovery +25 / 50 / 100% |
| Armory | Military | 2 | Act I | 200 A | Attachment slots 1 / 2 / 3; Mk II and Mk III crafting |
| Training Range | Military | 2 | Act I | 200 A | 10 / 20 / 30 XP per hour to assigned soldiers, up to Sergeant |
| Garage | Military | 2 | Act II | 350 A | Holds 2 / 4 / 6 vehicles; repairs them |
| Drop-Pad | Military, surface | 2 | Act II | 400 A | Skyfall landing beacon; mission travel time −25% |
| Bastille Clinic | Military | 3 | Act III | 600 A + 100 S | Augments 1 / 2 / 3 Bastille Troopers at a time |
| Lab | Science | 1–3 | Start | 150 A | Data +20 / 45 / 80 per hour; tier 3 adds a second research queue |
| Construct Workshop | Science | 1 | Act I | 150 A | Teardowns of Grid wrecks unlock enemy files and +10% damage against that unit |
| Comms Relay | Science | 1 | Act I | 200 A | Mid-mission events arrive 5 min earlier; travel −10%; Signature +2 unless set to tight-beam (no travel bonus) |
| Precursor Vault | Science | 2 | Act II | 400 A + 50 S | Unlocks Precursor research; small chance of a reactivation event |
| Wall Segment | Defense, surface | 1 | Start | 60 A | Raid HP 100 / 250 / 500; cover for defenders |
| Sensor Mast | Defense, surface | 1 | Act I | 120 A | Raid warning +10 / 20 / 30 min; wider map vision |
| Turret Nest | Defense, surface | 1 | Act I | 150 A | Fires in raids for 4 / 7 / 11 damage per turn |
| Siege Shelter | Defense | 2 | Act II | 200 A | Shelters non-combat colonists; raid deaths −50% |
| Shield Pylon | Defense, surface | 1 | Act III | 300 A + 40 S | Absorbs the first 200 / 400 / 700 raid damage |
| Dampener Array | Stealth | 2 | Act I | 250 A | Signature −3 / −6 / −10 when staffed by Engineers; works at half with other colonists |
| Baffled Vents | Stealth | 1 | Act II | 120 A | Reactors in the same layer add no Signature; tier 2 and 3 also cover the layers above and below |

**Build and upgrade rules**

- Tier 1 takes 5 to 30 minutes, depending on size.
- Tier 2 costs 2.5 times the base cost and takes 2 hours.
- Tier 3 costs 6 times the base cost plus 20 S, takes 8 hours, and needs its research node.
- Every room cell draws 3 Power per hour; surface defenses draw 5. A power shortage shuts rooms down from the lowest priority up.

## Ground war, hex expansion and capture nodes

The planet is a **hex map**. Each hex is fogged, then scouted, then contested, then held. A held hex gives building land, a yield and a Signature cost, and it needs a garrison.

**Capture nodes.** Most hexes hold one node, and the node is why you want the hex.

| Node | Yield when held | Signature | Notes |
| --- | --- | --- | --- |
| Fertile soil | Rations +40 per hour; farm outposts | +1 | Common in Silverrun Basin |
| Mineral vein | Alloys +30 per hour; mine outposts | +2 | Common in Ashfall Canyon and the Shardspine |
| Power relay (precursor) | Power +60 per hour to every linked hex | +1 | Quieter than a reactor; must be hacked by an Engineer |
| Sensor dampener (precursor) | Signature −4 in this hex and its 6 neighbours | −4 | The core of a stealthy strategy; Grid patrols try to retake them |
| Fabrication vault (precursor) | Precursor salvage +10 per hour, blueprints on capture | +3 | Usually guarded by a Grid factory |
| Grid factory | None until destroyed; it builds a Grid unit every 6 hours | n/a | Sabotage it to stop reinforcements across the region |
| Ruin | One-time loot, a lore file | 0 | Good for silent scouting |

**Garrisons and stretching thin.** Every held hex has a garrison value from colonists stationed there, turrets, walls and nearby outposts. The Grid counterattacks hexes whose garrison is below their **pressure** (set by nearby Grid factories and Overseers). More hexes means more yield and more Signature, and a thinner line. A counterattack that is not answered in time turns the hex Contested again.

**Skyfall saves.** When an outer hex is attacked while the main squad is away, **Skyfall Troopers** can drop straight from the *Meridian* into any hex not covered by a Grid defense satellite. Overextension then becomes a dramatic save rather than a frustration. A drop is loud: it adds a Signature spike.

| Mission | Duration | Risk | Reward |
| --- | --- | --- | --- |
| Scout | 5 to 30 min | Low | Reveals a hex, its node and garrison; small data |
| Gather | 30 min to 4 h | Medium | Alloys, salvage, rations |
| Rescue | 1 to 2 h | Medium | Survivors from escape pods, or a hero unit |
| Capture | Tactical battle or 1 to 4 h auto | High | Takes a node intact; an Engineer must be in the squad for precursor nodes |
| Sabotage | Tactical battle or 1 to 3 h auto | High | Destroys a Grid factory or Overseer node |
| Assault | Tactical battle or 2 to 6 h auto | Very high | Clears a Grid stronghold and holds the hex |
| Defense | Triggered | Forced | Protects a hex or the colony during a Grid counterattack |

**Squads.** Four or five soldiers picked from the barracks roster, plus one vehicle or drone. The six classes and two elite trooper types are set out under Military structure, classes and customization. Classes level up on a branching tree, XCOM-style, and each mission has a permanent chance of injury, trauma or death. Injured soldiers heal slowly in the medbay.

**Tactical battle (optional, hand-played).** A large generated map (see Procedural battle maps), two actions per unit, cover and flanking, shield-break then damage. Mobile-friendly: tap a unit, tap a tile, tap an ability. Any mission can be auto-resolved from squad strength, scouting intel and chosen doctrine.

**Scouting matters.** Intel reveals the garrison, the node type, hidden objectives and reinforcement timers. A well-scouted assault is much safer than a blind one, which gives Scouts and drones a real job.

**Taking and holding land.** After an assault or capture the hex is *Contested* for a countdown. Station a garrison, build an outpost or a dampener, or the Grid retakes it.

## Military structure, classes and customization

The colony's army is the **Colonial Defense Corps (CDC)**, organized like a modern space-faring military and leveled like XCOM: pick a class, earn ranks, branch into specializations, and make each soldier your own.

**Chain of command.** Rank is earned by XP and unlocks both power and responsibility.

| Rank | Squad role | Unlocks |
| --- | --- | --- |
| Recruit | Trainee, one ability | Basic class choice after first mission |
| Private | Line soldier | Second ability, secondary weapon |
| Corporal | Fireteam lead | Squad aura (small team buff) |
| Sergeant | Squad lead | Specialization branch, leadership perk |
| Lieutenant | Platoon lead | Command ability usable by the whole team |
| Captain | Company lead | Can run a full operation from the command bunker |
| Major and above | Staff | Only through story or Legacy; shapes colony policy |

The Admiral and the three faction heads sit above this ladder. A promoted veteran can also be pulled from the field into a **staff post** (quartermaster, intel, training), which gives a permanent colony bonus but removes them from combat. That is the Fallout Shelter hook: everyone is useful somewhere.

**Base classes (six, XCOM-style)**

| Class | Role | Branches at Sergeant |
| --- | --- | --- |
| Rifleman | Frontline versatility, suppression | *Fireteam Lead* (support) or *Breacher* (close assault) |
| Marksman | Long-range precision, overwatch | *Sentinel* (defensive) or *Reaper* (assassin) |
| Heavy | Suppression and anti-armor | *Bulwark* (shielded tank) or *Demolisher* (explosives) |
| Engineer | Turrets, hacking Grid constructs, cover repair; staffs Dampener Arrays | *Fabricator* (gear) or *Saboteur* (traps, shield breaking) |
| Medic | Field triage, revive, buffs | *Field Surgeon* (sustain) or *Combat Chemist* (stim boosts) |
| Scout | Recon and flanking | *Pathfinder* (map intel) or *Ghost* (stealth strikes) |

Each class has a **skill tree of three tiers** with a choice at every rank, so two Marksmen rarely play alike. Respeccing costs Data and a rest cycle.

**Roster and squads.** The barracks holds a deeper roster than any one squad (12 soldiers after Act I, up to 40), and each deployment picks 4 or 5 of them. Fatigue, injury and specialization mean the whole roster gets used.

**Elite troopers.** Two special programs unlock through the story and research:

- **Skyfall Troopers:** rapid orbital-drop shock infantry launched in pods from the *Meridian*'s Drop Bay. They can drop into any hex not covered by a Grid defense satellite, for a flanking strike or an emergency hex defense, ignoring supply lines, but arrive with limited ammo and no extraction, and every drop adds a Signature spike. Unlocked in Act II.
- **Bastille Troopers:** late-game augmented super-soldiers, built in the Bastille Clinic with deep precursor tech at a morale cost. Only a few can exist at once. Each is a named hero with powered armor, a personal story and a real chance of breaking down. Unlocked in Act III.

**Customization**

- **Appearance:** body, face, hair, voice, callsign, and flags for squad colors.
- **Armor:** modular pieces (helmet, torso, arms, legs) with visual and stat effects; paint schemes and decals earned from missions.
- **Loadout:** primary weapon, sidearm, grenade or gadget and a utility slot, each with attachments.
- **Personality:** every soldier has two traits and a short backstory that affect morale, squad chemistry and mission dialogue.
- **Bonds:** pair two soldiers for shared abilities, at the risk of grief if one falls.

**Injury and trauma.** Wounds heal over real time in the medbay. A soldier who sees too many losses can gain a trauma trait (for example *Shaken* or *Reckless*), which can be treated or turned into a strength through certain upgrades.

## Squad deployment and mission resolution

Players run missions from the **Command Bunker**: pick a sector, pick a mission, build a squad, set orders, and launch. The squad then travels, fights and returns in real time.

**Squad setup**

- **Slots:** start with 1 active squad; unlock up to 4 through Command Bunker upgrades and Captain-rank leaders.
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

**Resolution.** Auto-resolve compares *squad power* (levels, gear, class synergy, morale) against *sector difficulty* (garrison, elites, terrain) modified by intel and doctrine, then rolls an outcome:

| Outcome | Result |
| --- | --- |
| Decisive success | Full rewards, no casualties, bonus XP |
| Success | Full rewards, minor injuries |
| Costly success | Objective met, casualties or lost gear |
| Retreat | Partial loot, squad returns wounded, sector unchanged |
| Rout | No rewards, heavy casualties, possible captured soldier |

Players can **take over any mission by hand** as a tactical battle, which usually beats the auto-resolve odds if they play well.

**Mid-mission events.** About one in three missions sends a decision to the player while the squad is out: an ambush on the road, a stranded civilian, an unexpected cache, or an Overseer waking. The player has a few minutes to respond, and if they do not, the squad uses its leader's judgment. These make the push notification worth opening.

**Support options**

- **Orbital strike:** the *Meridian* fires once, spending Charge and adding a Signature spike.
- **Skyfall reinforcements:** drop extra troops into a failing battle (not under an active Grid satellite).
- **Extraction:** pull out a doomed squad, abandoning loot.
- **Medevac:** recover wounded and stop a Rout.

**Mission modifiers.** Every mission rolls one or two of: *Night* (reduced vision, stealth bonus), *Storm* (no air support, slower travel), *Elite presence* (an Overseer buffs the garrison), *Timed* (a countdown for a bonus), *Hostages*, *Contested* (another squad's rival claim), *Ambush site*, or *Precursor relic* (extra salvage with a risk). This makes the same sector feel different on each visit.

**Signal link.** Every deployment adds a small Signature spike, scaled by size, doctrine and support used. Silent missions add none, so scouting, rescues and dampener captures can be done safely, while Overwhelming force plus orbital strikes and Skyfall drops should be saved for moments that matter.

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
3. **Enemy phase:** every Grid unit acts, and overwatch fires as they move.
4. **Environment phase:** fire spreads, reinforcements drop, timers tick.
5. Repeat until the objective is met, the last soldier evacuates, or everyone is down.

**Range.** Almost every attack is ranged and needs line of sight. Each weapon has an ideal band in tiles: short 1 to 4 (SMGs, shotguns, Motes), medium 2 to 7 (rifles, machine guns, Skitters, Wardens), medium-long 3 to 9, long 4 to 12 (DMR) and very long 5 to 14 (anti-materiel rifle). Inside the band there is no penalty; closer costs 4 aim per tile and farther costs 5. The only melee weapon is the late Bastille grav maul. Maps are sized so most fights open at 6 to 10 tiles.

**Hit chance.** Hit % = Aim + range modifier − target Defense − cover (half 20, full 40) + 10 for high ground, kept between 5% and 95%. Flanked targets lose cover and give +25% crit chance. Hit and crit chances always show before firing.

**Shot results.** Every shot rolls once and lands as one of four results, shown as floating text and in the combat log: **Hit** (full damage), **Crit** (1.5 times damage), **Graze** or **Miss**. A graze is a near miss: a roll that misses by 10 or less (so a 65% shot grazes on rolls 66 to 75) still deals half damage, rounded down with a minimum of 1, and can never crit. The shot preview shows Hit %, Graze % and Crit % before firing, with the breakdown of every modifier (aim, range, cover, high ground, flank, grit, hunker). A graze counts as a miss for Grit.

**Overwatch.** A soldier on overwatch fires once at the first enemy that moves or acts in their line of sight, at −15 aim and without crits. Enemies on overwatch follow the same rule. Overwatch is lost when the soldier is hit or the turn comes round again.

**Evac.** Every map marks an extraction zone on the landing zone, outlined from turn 1. A soldier standing in it can **Evac** (1 AP): they leave the battle safe and keep all their gear and experience. Downed soldiers cannot be evacuated (no carrying in M1), so a retreat leaves them behind. The battle ends when no soldier is left on the map. The result is a **Victory** if the objective is done (every enemy destroyed, or the relay hacked), otherwise an **Abort**, which counts as a defeat in which the evacuated soldiers survive. On Hack relay the squad wins by hacking the relay and then evacuating every soldier still standing.

**Grit.** Each miss on a shot of 60% or better gives that soldier +10 aim on their next shot, shown openly. This keeps the tension but cuts the run of frustrating misses.

**Damage**

- Weapons deal a range, such as 3–5. Crits deal 1.5 times damage.
- Armor subtracts its value from each hit, to a minimum of 1.
- Grid shields are a separate pool that takes damage first and recharges 3 per turn if the unit was not hit.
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
| Shield-broken | Grid shield stays down for 2 turns | It wears off |

**Will and panic.** When an ally dies or goes down, soldiers within 6 tiles roll Will; a failure means panic. A Sergeant or higher gives +10 Will to nearby soldiers. Bonded pairs give each other +15, or −30 if the partner falls.

**Command abilities.** A Lieutenant or higher brings one squad-wide ability per battle: **Rally** (clears panic, +1 AP to one soldier), **Coordinated Fire** (+15 aim for everyone for one turn) or **Fall Back** (everyone moves 3 tiles for free).

**Enemy behavior**

- Drones and Skitters swarm the weakest or most exposed soldier.
- Wardens advance in pairs between full cover and try to flank.
- Sentries hold high ground and overwatch lanes.
- Walkers push forward and destroy cover.
- Overseers stay back, buff constructs and call reinforcements every 3 turns.
- Higher difficulty makes enemies smarter, not just tougher.
- Enemies focus-fire the soldier who is wounded, out of cover or already hit this phase. They weigh incoming fire and walk around overwatch lanes when they can (that caution fades after turn 5). Motes are expendable and care least.

**Lethality and balance targets (tuned in M1).** Victories are hard fought: the player is expected to take losses for small gains. Soldiers are fragile (base HP 4 before armor: Rifleman 6, Marksman 6, Heavy 8, Medic 4) and accurate (Aim: Rifleman 82, Marksman 92, Heavy 77, Medic 72); Grid Aim is Mote 65, Skitter 75, Warden 80. Cover, flanking and overwatch decide fights. Automated bots check the targets: a careless squad wins under 10% of skirmishes, a competent one roughly 35–55%, and wins usually cost at least one downed or dead soldier. Maps may define reinforcement waves that drop in the environment phase.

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
2. **Parcels.** Each zone is filled with a parcel from a hand-authored library: a small ASCII stamp such as a shop, a warehouse, a clinic, a yard, a car park, a plaza, a ruin, a graveyard or a Grid pylon field. Parcels may be rotated and mirrored, and each comes in several variants. Each parcel declares its size, biomes, kind, which edges have entrances (they must meet a road or path) and its sockets.
3. **Sockets.** Sockets are named spots inside a parcel that later stages fill in:
   - `poi`: a point of interest, tagged by what can go there (terminal, cache, captive, pylon, vehicle, defend point, extraction).
   - `pod`: a defensible spot for an enemy group.
   - `lz`: a possible landing zone.
   - `scatter`: an area for loose cover.
4. **Mission layer.** The mission type chooses its points of interest from the sockets: what it needs, how many, and how far each must be from the landing zone. It places the objective there and records it on the map. A mission type that finds no fitting socket asks for a different parcel and the map is regenerated.
5. **Enemy groups.** A pod budget comes from difficulty and mission. Groups are drawn from the act's enemy roster, then placed on `pod` sockets. At least one group guards each objective. Others hold buildings dormant or patrol the roads between points of interest. No group may see the landing zone, groups sit 12 to 20 tiles apart, and the group nearest the landing zone is the weakest.
6. **Dressing.** Loose cover is scattered in `scatter` areas and along streets, surfaces are set (road, pavement, dust, turf), and lighting comes from the mission.
7. **Validation.** Every open tile is reachable from the landing zone. Every objective and extraction point is reachable. The landing zone is out of sight of every group. Group spacing and cover density per area are within their bands, and generation is fast enough (under 200 ms on a phone). A map that fails is retried with the next sub-seed, up to a few times. If that also fails, a hand-made fallback map for the biome is used. Generator tests run many seeds and must never fall back.

**Biomes.** Each biome belongs to a region of Cinder and has its own plots, parcels and art theme. Every biome uses the same terrain rules (open, half cover, full cover, high ground, hazard); only the art changes what a tile looks like. All biomes keep the restrained map palette.

| Biome | Region (act) | Plots | Parcels and landmarks | Art theme |
| --- | --- | --- | --- | --- |
| Colony outskirts | Ashfall Canyon edge (I) | City grid, main road | Shops, clinic, warehouses, yards, car parks, plazas, ruins, graveyard, water tower | Concrete, prefab huts, containers, asphalt |
| Ashfall Canyon | Ashfall Canyon (I) | Winding canyon floor with side pockets; a dry wash between two mesas | Rock outcrops, boulder fields, mesa shelves (high ground) with ramps, a wrecked lander (landmark), a miners' camp of tents and containers, a dry wash | Rust-brown rock, ash, scrub; full cover is rock and boulders, high ground is a rock shelf |
| Silverrun farmland | Silverrun Basin (II) | Country road with farmsteads; field grid with an irrigation channel | Farmhouse and barn (walk-in), silo (landmark), fields with crop rows, hedgerows, fences, hay bales, an orchard, a pump station | Muted olive fields and grey timber; full cover is hedges, stone walls, silos and machinery, half cover is fences and hay bales |
| Precursor site | The Glass Flats (II) | Concentric rings around a central node; a causeway between pylon fields | Pylon fields, monolith rows, energy pools (hazard), raised daises (high ground), a central node (landmark), human salvage camps at the edge | Black fused glass and grey stone; Grid structures keep their own violet and teal accents, which count as actor colour |

**Points of interest.** A map always has a few landmarks the player can navigate by, such as a tall building, a plaza, a crashed ship or a Grid pylon. The mission's objective always sits at one of them, and its parcel is built to be fought over: several approaches, cover on the way in, and a defensible spot.

**Mission types.** Each mission type is one definition that names its point-of-interest needs, pod rules, win and loss conditions and turn timer, if any. A new mission type is added by writing that definition, plus any new parcels or sockets it needs and the engine rule for its objective. Biomes, plots, parcels, pod templates and mission types are all registries, so content can grow without touching the generator.

| Mission type | Point of interest | Win | Notes |
| --- | --- | --- | --- |
| Eliminate | None (landmarks only) | Every Grid unit is destroyed | The current skirmish |
| Hack relay | A terminal at least 26 tiles' walk from the landing zone, guarded by two groups | A soldier spends 1 AP beside the terminal, then every standing soldier evacuates from the landing zone (the dropship is the extraction point), or the squad clears the map | First objective mission. Guards stay near the terminal until it is hacked. Downed soldiers not carried out are left behind |
| Recover | A supply cache | A soldier carries the cache to the extraction point | Carrying slows the carrier |
| Rescue | Captive colonists | The captives reach the extraction point alive | Captives follow the nearest soldier |
| Sabotage | A Grid pylon or factory core | It is destroyed (explosives or damage) | Destroying it wakes nearby groups |
| Capture node | A precursor node console | An Engineer hacks the console (2 turns of Interact) while the squad holds the area | The hack can be interrupted; holding wins the node intact |
| Defend | A defend point near the centre | Hold it for a set number of turns | Waves arrive from the edges |

The first build ships Eliminate and Hack relay. Capture node and Sabotage come with the hex map in M3; the others are added later on the same framework.

## Auto-resolve and manual play

Every mission can be fought by hand or auto-resolved. Auto-resolve is quick and fair, but a well-played manual battle always pays more.

**Choosing a mode.** At launch the player picks Manual or Auto. A manual squad travels the map in real time; on contact the player gets a "Squad in contact" notification. The battle waits up to 60 minutes, then auto-resolves on Cautious if nobody opens it. An auto mission can be taken over when a mid-mission event offers **Take Command**.

**The formula**

- **Soldier power** = 10 × rank level (Recruit 1 to Captain 6) + 8 × weapon tier + 8 × armor tier + 5 per bonded pair. Wounded soldiers count half.
- **Squad power (SP)** = total soldier power + support unit power, × class synergy (1.00 to 1.15) × morale (0.80 to 1.10).
- **Sector difficulty (SD)** = garrison power × modifiers (Night +10%, Storm +10%, Elite presence +25%, Hostages +15%) × intel (unscouted 1.0, scouted 0.9, deep-scouted 0.8).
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

The ground war has 9 Grid units, 4 Harvester units and 5 bosses. Stats are listed as health / shield / armor. The ships and satellites fought in orbit are in the ship defense section. In the code, Grid units keep the internal faction id `vael` from the first draft, so the art and data files do not need renaming.

**The Grid (precursor constructs)**

All Grid units are machines: smooth, elegant shells with glowing seams, built to last ten thousand years. They never panic, never retreat and never talk.

| Unit | Tier | First seen | HP / Sh / Ar | Attack | Behavior and counter |
| --- | --- | --- | --- | --- | --- |
| Mote | 1 | Act I | 3 / 0 / 0 | Arc zap 1–2 | Drone that swarms in threes and bursts for 1 on death. Overwatch and kinetic fire. |
| Skitter | 1 | Act I | 4 / 2 / 0 | Needle pistol 2–3 | Light crawler construct that falls back when its Warden dies. Kill the Warden first. |
| Warden | 2 | Act I | 8 / 6 / 0 | Arc rifle 3–5 | Shielded sentinel construct in pairs that flank and recharge. Strip and drop. |
| Sentry | 2 | Act I | 5 / 0 / 1 | Beam rifle 4–6 | Marksman construct with a frontal shield gauntlet; holds high ground. Flank it or use grenades. |
| Stalker | 2 | Act II | 7 / 4 / 0 | Energy blade 5–7 | Cloaked until within 3 tiles or scanned. Pulse sensors and Scouts. |
| Colossus pair | 3 | Act II | 20 / 0 / 3 each | Grav cannon 5–8, area | Always two; if one dies the other gains +1 AP. Its back takes double damage. Flank and explosives. |
| Breaker Walker | 3 | Act II | 40 / 10 / 4 | Mortar 4–6 in 3×3 | Siege construct that advances and destroys cover; legs can be disabled. Anti-armor and Engineers. |
| Skiff | 3 | Act II | 30 / 10 / 2 | Turret 3–4 | Dropship that lands 3 units every 3 turns until shot down, flown from the nearest Grid factory. Heavy weapons. |
| Overseer | 4 | Act III | 18 / 8 / 1 | Grav maul 6–9, knockback | Command node that gives constructs +15 aim and calls reinforcements every 3 turns. Mark it and focus fire, or hack it. |

**The Harvesters (Act V)**

The Harvesters' landing force is cold and industrial, built to extract, not to hold ground. Every unit drains something.

| Unit | HP / Sh / Ar | Attack | Behavior and counter |
| --- | --- | --- | --- |
| Leech | 5 / 0 / 0 | Siphon 2–3 | Fast drone that heals itself by the damage it deals. Overwatch, and kill it before it feeds. |
| Culler | 9 / 4 / 1 | Hook arm 4–6, pulls a soldier 2 tiles | Hunter that drags soldiers out of cover. Stay in pairs; shotguns and flashbangs. |
| Siphon Spike | 15 / 0 / 2 | None | Rooted extractor driven into the ground. Every turn it stands, soldiers within 4 tiles lose 1 HP and the map loses a cover tile. Explosives and focus fire. |
| Reclaimer | 16 / 8 / 2 | Extraction beam 5–7 in a line | Heavy that strips shields and armor from everything it hits. Break its shield with energy, then flank. |

**Escalation.** The Grid answers your Signature locally, and the Harvesters answer Detection across the system.

| Detection | Change to the enemy |
| --- | --- |
| 0–25 | Base Grid units only |
| 26–50 | Wardens gain +2 shield; Skiffs join counterattacks |
| 51–75 | Sentries start cloaked; a Stalker guards every stronghold |
| 76–90 | An Overseer commands every stronghold; Walkers join counterattacks |
| 91–100 | All Grid units +20% HP; Ascendant elite versions of every unit appear |

**Difficulty.** Recruit gives enemies 20% less HP. Veteran is standard. Legendary gives +25% HP, one extra enemy per pod and smarter target choice.

**Bosses**

| Boss | Act | Mechanic |
| --- | --- | --- |
| Kel-Vas, Warden Prime | I | An overshield that only energy or explosives break. At half health it cloaks and calls in 6 Motes. |
| The Plough, a Breaker Walker | II | Three legs and a core. Destroy two legs to bring the core down; it erases cover each turn. |
| The Triad, an Overseer cell | III | Three linked Overseers; each one destroyed makes the rest stronger. They counter your most-used tactic from earlier battles, such as smoke against heavy overwatch. |
| Vigil of Ash, a Grid defense platform | IV | An orbital duel while a ground squad destroys its anchor pylons. Each pylon destroyed drops its shields for 20 seconds of the orbital fight. |
| The Herald, a Harvester extraction engine | V | A colossal drill that lands on the battlefield and drains it: every turn, cover disappears and soldiers lose max HP. Cut its three siphon roots, then breach the core. |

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
| Beam Lance | Marksman, after Precursor research | 6–9 | Long | 2 | Energy | Pierces Sentry gauntlets |
| Grav Maul | Bastille | 7–10 | Melee | None | Energy | Knocks the target back 2 tiles |

Each weapon has three marks. Mk II and Mk III each add +1 damage and +5 aim, and need Ballistics I and II.

**Attachments** (Armory, 1 to 3 slots): Scope (+10 aim), Extended magazine (+1 ammo), Stock (+10 crit), Laser sight (+5 aim, +5 crit), Suppressor (halves Silent-mission detection chance, −1 damage).

**Armor**

| Armor | Classes | Armor | Mobility | HP | Notes |
| --- | --- | --- | --- | --- | --- |
| Light | Scout, Medic | 1 | +1 | +0 | Second utility slot |
| Medium | Rifleman, Marksman, Engineer | 2 | 0 | +2 | None |
| Heavy | Heavy | 3 | −1 | +4 | None |
| Skyfall drop armor | Skyfall Troopers | 2 | 0 | +3 | Survives orbital drops; +1 AP on the landing turn |
| Powered armor | Bastille | 4 | +1 | +6 | Personal shield of 4 that recharges |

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

## The flagship, the Signal and Detection

The *Meridian* sits in orbit and is the player's strategic engine and their biggest liability. It cannot flee at no cost, and it cannot be replaced.

**Flagship decks.** The ship is run like a second colony: a Fallout Shelter-style side cutaway of its decks, with the same build, staff and collect controls as the planetary hubs. Colonists move between ship and surface by shuttle (30 minutes). The crew assigned to a deck is also the crew that mans its station in orbital combat.

| Deck | Station in combat | What it does |
| --- | --- | --- |
| Bridge (fixed) | Helm | Evasion; enables jumps and hiding |
| Reactor Core | Power | Reactor points to share between systems |
| Shield Deck | Shields | Shield layers and recharge speed |
| Weapons Deck | Weapons | Rail cannon, volley pods and targeted subsystem shots |
| Sensor Suite | Sensors | Reveals enemy intent and subsystems; finds probes sooner |
| Cryo Bay | None | Cryo wakes: new colonists |
| Fabrication Deck | None | High-tier gear and buildings dropped to the surface |
| Drop Bay | None | Launches Skyfall Troopers into any open hex |
| Crew Quarters and Medbay | Repair crews | Beds for the crew; crews repair systems in combat |

Staffing works as it does on the ground: better skill, better output. An unstaffed station still works at half effect, so the ship never fully shuts down.

**What the ship provides on the ground**

- **Orbital support:** one-shot strikes that break a stronghold or save a failing squad. Limited by Charge.
- **Skyfall drops:** emergency troops into any hex not covered by a Grid defense satellite.
- **Cryo wakes:** new colonists in batches, spent from Cryo-stock.
- **Fabrication:** high-tier gear and buildings dropped to the surface.
- **Scanning:** wider map vision and Grid movement forecasts.

**Signature Output and Detection.** Two numbers replace the first draft's single Threat meter.

- **Signature Output** is how loud the colony is right now, recomputed whenever the colony changes. Held hexes, outposts, reactors, comms and active ship systems add to it. Dampening subtracts from it: sensor-dampener nodes, Dampener Arrays staffed by Engineers, relay nodes and running dark.
- **Detection** (0 to 100) is how close the Harvesters are to finding Cinder. Every hour, Detection rises by the Signature above the **noise floor** (the level the Harvesters' sweeps cannot pick out of the star's background). When Signature is below the floor, Detection falls slowly.
- **Spikes** add Detection at once: an orbital drop, an orbital strike, a research breakthrough, a fabrication drop, a big battle. A probe that escapes alive adds the most.

| Detection | What happens |
| --- | --- |
| 0 to 25 | Nothing from the Harvesters; the Grid is the only enemy |
| 26 to 50 | Harvester recon sweeps pass through Harrow; the Grid grows restless and counterattacks more often |
| 51 to 75 | A Harvester probe arrives every 24 hours; a probe that escapes locks your sector |
| 76 to 90 | Probes every 12 hours, plus Harvester scout ships; the Grid's satellites also turn on the ship |
| 91 to 100 | A harvest fleet is inbound with a countdown; the colony must hide, fight or flee |

Detection cannot pass the current act's cap until that act's finale (see Economy and balance), so the first probe arrives in Act III, as the story intends.

**Grid defense satellites.** Precursor platforms orbit over several regions. While a satellite is active, its region cannot receive Skyfall drops or orbital strikes, and the ship takes fire if it crosses that region. Destroying or hacking a satellite (an orbital encounter, plus a ground mission on its uplink) opens the region.

**Evasion.** The ship can burn to a different orbit, hide behind Cinder's moon or in Harrow's asteroid belt, or go silent. Each costs fuel, which is scarce and drives real choices about whether to push the war or sit tight and let Detection bleed off.

## Ship defense and ship upgrades

Orbital encounters are **real time with pause**: the player can pause at any moment to give orders, then let the fight run. An encounter lasts about 1 to 3 minutes. Ship systems are upgraded through Starcraft research and Alloys, and every upgrade also improves support on the ground. The design takes the genre's pause-and-plan feel; the ship, systems, enemies and layout are our own.

**When orbital encounters happen**

- A Harvester probe arrives (see Detection).
- The ship crosses an active Grid defense satellite's region, or the player attacks one.
- Harvester scout ships at Detection 76 and above, and the fleet countdown at 91 and above.
- Story: Act II chapter 7 (the first Grid satellite), Act III chapter 9 (the first probe) and the Act IV boss.

**How the fight plays**

1. **Power.** The Reactor Core gives 6 power bars (up to 10 with upgrades). Drag bars between Shields, Weapons, Engines and Sensors at any time; each system works at the level it is powered and staffed.
2. **Crew stations.** The crew of each deck mans its station. A wounded or missing crew member lowers that system; Repair crews can be sent to a damaged system or a hull breach.
3. **Weapons.** Each weapon charges over time. When ready, pick a target, and on a probe or ship pick a **subsystem**: Engines, Comms, Weapons or Shields. Hitting a subsystem damages it, and a destroyed subsystem stops working.
4. **Orders.** Evasive burn (1 fuel; doubles dodge for 10 seconds), Run dark (weapons and shields off; enemies must keep finding you with sensors), Emergency repair, Launch Skyfall (drops troops into a ground battle in that region).
5. **Pause** with the space bar or the pause button; orders given while paused happen the moment play resumes.

**Probe interception.** Harvester probes are **fast and evasive, not tanky**. A probe scans the colony for 40 to 60 seconds, then charges its jump drive. If it jumps out alive with its comms intact, it reports your coordinates: Detection +15 and a sector lock. The goal is not just to survive but to **disable its comms or engines before it jumps**. Destroying the comms stops the report; destroying the engines stops the jump; destroying the probe yields Harvester salvage.

**Win and loss.** Win by destroying or disabling every enemy, or by staying dark until they lose you. At 0 hull the ship must make an emergency burn (3 fuel) to escape. With no fuel left, the ship is lost and the campaign ends; outside Ironman the player can retry from the start of the act.

**Persistent damage.** A system hit to zero during a fight stays broken after it, and its ground support switches off (a broken strike array means no orbital strikes; a broken drop bay means no Skyfall drops) until it is repaired in drydock for Alloys and 2 to 8 hours.

**Ship systems**

| System | What it does | Level 1 to 5 |
| --- | --- | --- |
| Hull | Ship health | 100 / 140 / 180 / 240 / 300 |
| Shields | Layers that each block one hit, then recharge | 1 / 1 / 2 / 2 / 3 layers |
| Point defense | Shoots down missiles and fighters | 30 / 40 / 50 / 60 / 70% intercept |
| Spinal rail cannon | One huge shot after a long charge | 40 / 55 / 70 / 85 / 100 damage |
| Volley pods | Fast missile salvos; good against evasive probes | 6 / 8 / 10 / 12 / 15 damage |
| Engines | Dodge chance | 10 / 15 / 20 / 25 / 30% |
| Sensors | Shows enemy subsystems, intent and jump charge | Basic / subsystems / intent / jump timer / cloaked ships |
| Stealth array | Lowers the ship's share of Signature Output | −0 / 10 / 20 / 30 / 40% |
| Strike array | Orbital strikes on the ground | Charge 3 / 3 / 4 / 4 / 5; unlocks precision, line and carpet strikes |
| Drop bay | Skyfall drops | 1 / 1 / 2 / 2 / 3 drops a day |
| Cryo bay | Colonists per standard wake | 5 / 6 / 7 / 8 / 10 |
| Fabrication deck | High-tier drops to the surface | Unlocks Mk III drops and faster vehicle builds |

**Enemies in orbit**

| Enemy | Side | First seen | HP / Shield | Behavior |
| --- | --- | --- | --- | --- |
| Recon probe | Harvesters | Act III | 20 / 0 | Very fast and evasive; scans, then jumps. Disable comms or engines |
| Grid defense satellite | Grid | Act II | 80 / 2 layers | Stationary; fires a heavy beam on a timer; hackable from the ground |
| Scout cutter | Harvesters | Act IV | 60 / 1 layer | Hunts the ship and calls probes; flees at half health to report |
| Swarm tender | Harvesters | Act IV | 80 / 1 layer | Launches extraction drones every 10 seconds; point defense counters them |
| Boarding reaver | Harvesters | Act IV | 50 / 2 layers | Fast; boards the ship if shields are down |
| Vigil of Ash | Grid | Act IV boss | 400 / 4 layers | Defense platform with anchor pylons on the ground |

**Boarding actions.** When a reaver boards, the fight moves to a short tactical battle in the *Meridian*'s corridors with ship security and any soldiers aboard.

**Running dark.** A switch on the Ship tab. While dark, the ship's share of Signature drops to zero and Detection falls twice as fast, but ship-deck production stops and there are no orbital strikes, cryo wakes, drops or fabrication.

**Fuel and hiding.** The tank holds 10 fuel; a Fuel Refinery outpost adds 1 per day. Evasive burn costs 1. Hiding behind Cinder's moon costs 2 and halves new Detection for 24 hours. Hiding in Harrow's asteroid belt costs 4 and stops new Detection from the ship for 24 hours, but ground support arrives one turn late.

**Auto option.** Wren can command any orbital encounter at 80% efficiency, for players who prefer to stay on the ground. Wren always targets probe comms first.

## Campaign in five acts

The campaign is a **hidden-truth story told through play**: each act answers one question and raises a bigger one. Every act has four chapters, one set-piece mission, one irreversible choice, a boss and a cliffhanger. Roughly 6 to 10 hours of active play per act, spread over weeks.

**The central secret.** The pre-launch scans were not wrong. Command knew Cinder was guarded, and the *Meridian* was sent to take the precursors' technology, not to settle an empty world. The precursors were harvested too, long ago. Their Grid is not hostile to life: it is hostile to **noise**. For ten thousand years it has kept Cinder silent, destroying anything loud enough to be heard, and that is why Cinder is still alive. Humanity's landing is the loudest thing the planet has heard since the precursors died. Wren knows part of this from the start.

**Recurring cast**

- **Wren**, the ship AI: calm, evasive, slowly breaking her own orders.
- **Admiral Okafor-Reyes**: a hard realist who knew what was on Cinder and kept it quiet.
- **Sgt. Kestrel Hale**: the player's first veteran; her fate varies with your choices.
- **Dr. Imani Takeda**, **Dax Moreau**, **Chaplain Ilse Varga**: the three factions' voices.
- **The Archive**: not a character but a voice. Fragments of precursor records, recovered from vaults and read aloud by Wren, that tell the precursors' own story of the harvest.

**Prologue: The Last Burn (tutorial, 15 minutes).** Play the descent through a Grid defense satellite's fire. Choose which of three modules to save as the ship takes hits: farms, reactor or barracks. The loss sets your starting weakness for Act I and teaches that nothing is free.

**Act I: Touchdown (Detection cap 25).** Night one: a drone pack finds the seed module. Build, wake the first 50 colonists, hold the canyon.

- *Set-piece:* **Defend the Landing**, a timed tactical battle you can only win by sacrificing something.
- *Choice:* wake the 50 you need, or the 50 who volunteered. Quality or loyalty.
- *Boss:* Kel-Vas, the Warden Prime at the canyon mouth.
- *Cliffhanger:* a dying Warden broadcasts a precursor pulse, not to the Grid but on every band at once. Wren translates one word and hides the rest. The word is *quiet*.

**Act II: Roots (cap 50).** Claim the river basin, three outposts and the first sensor-dampener node. The factions begin to pull apart over how loud to be.

- *Set-piece:* **The Long Convoy**, escort supplies between outposts under Grid attack.
- *Choice:* in the Glass Flats lies a crashed Harvester probe from the harvest that killed the precursors. Strip it for its technology, at a Signature spike and a loss of The Quiet's loyalty, or bury it.
- *Boss:* the Plough, a Breaker Walker tearing up the basin.
- *Cliffhanger:* the first live Harvester recon sweep passes through Harrow. Every Grid construct on the planet goes still until it is gone.

**Act III: The Long Dark (cap 75).** Harvester probes enter the system and the ship must run dark. Mutiny risk rises.

- *Set-piece:* **Silent Running**, a survival chapter in which the ship hides while the ground colony fights unsupported.
- *Choice:* send scarce power to the Salvagers' black market or to the medbay during a plague.
- *Boss:* the Triad, an Overseer cell that has learned your tactics.
- *Cliffhanger:* Wren confesses that Command knew Cinder was guarded and sent them for the Vault. The Admiral confirms it.

**Act IV: Cinder Burns (cap 90).** The Grid's heart is the **Vault**, under the Spire. Humans race to reach it. The factions split over what to do with it.

- *Set-piece:* **The Vault Assault**, a multi-stage battle with persistent damage across several play sessions.
- *Choice:* side with the Admiral (take the precursor weapon), Varga (seal the Vault and stay silent) or Wren (take control of the Grid itself and turn its dampening and defenses to humanity's side).
- *Boss:* Vigil of Ash, the Grid's great orbital defense platform.
- *Cliffhanger:* a probe gets out, or the Vault's waking is heard. A harvest fleet turns toward Harrow.

**Act V: Last Horizon (cap 100).** The harvest arrives. Every system is a trade between saving the ship, the colony or the Vault. Your earlier choices decide who is still alive to fight beside you.

- *Set-piece:* **The Harvest**, a final multi-front battle across orbit and ground.
- *Ending:* see Endings.

**Between acts:** a short interlude from Wren's logs, an Archive fragment, a Memorial Wall tally, and a faction verdict screen showing who is loyal, restless or lost.

**Consequences that carry forward.** Every major choice sets a flag: who lives, which faction rules the colony council, how loud the colony has been. Act V checks about 20 of these, so two campaigns rarely end the same way.

## Campaign chapters and the map of Cinder

The full campaign is a prologue plus 20 chapters, four per act, played across 90 sectors in eight regions. Each chapter is one story mission, 2 to 4 colony goals and 1 to 3 side missions, about 2 hours of play over a day or two.

**Regions of Cinder**

| Region | Act | Sectors | Terrain | Focus |
| --- | --- | --- | --- | --- |
| Ashfall Canyon | I | 12 | Red canyons and wrecked landers | Alloys, salvage |
| Silverrun Basin | II | 14 | River flats and farmland | Rations |
| The Glass Flats | II | 10 | Desert of fused glass, frequent storms | Data from ancient sites |
| Thornwood | III | 14 | Alien forest, short sight lines | Rations, Stalker ambushes |
| Shardspine Mountains | III | 12 | Peaks, passes, high ground | Alloys, the Triad's command node |
| The Drowned Coast | IV | 12 | Flooded ruins and tides | Salvage |
| The Spire and the Vault | IV–V | 6 | The precursor structure | Relics |
| Pale Reach | Optional | 10 | Polar ice | Challenge sectors and unique gear |

**Act I: Touchdown (Ashfall Canyon)**

| # | Chapter | Story mission | Colony goal | Unlocks |
| --- | --- | --- | --- | --- |
| 1 | First Night | Survive the Night One drone raid | Build hydroponics, a reactor and quarters | Colony basics |
| 2 | Eyes Out | Scout the canyon and rescue a downed escape pod | Fill every room | Missions, the map, Sgt. Kestrel Hale |
| 3 | Scrap and Steel | Raid a wrecked lander under Grid guard | Build a Mine Shaft and a Lab | Research, the faction council |
| 4 | The Canyon Mouth | Push to the Warden line | Story wake of 50: the ones you need or the volunteers | Defense buildings |

Act finale: **Defend the Landing**, then **Kel-Vas**.

**Act II: Roots (Silverrun Basin, the Glass Flats)**

| # | Chapter | Story mission | Colony goal | Unlocks |
| --- | --- | --- | --- | --- |
| 5 | Across the River | Bridge assault to take the first outpost site | Build an outpost and a supply line | Outposts, supply lines |
| 6 | The Wreck | Reach a crashed Harvester probe before a Grid Skiff does | Strip it or bury it | Precursor Vault and Harvester salvage, if stripped |
| 7 | Skyfall | Knock out a Grid defense satellite, then make the first orbital drop behind Grid lines | Build a Drop-Pad | Skyfall Troopers, orbital encounters |
| 8 | Council of Three | Escort the faction leaders to a summit in the Glass Flats | Vote on the colony charter | Faction policies |

Act finale: **The Long Convoy**, then **The Plough**.

**Act III: The Long Dark (Thornwood, Shardspine Mountains)**

| # | Chapter | Story mission | Colony goal | Unlocks |
| --- | --- | --- | --- | --- |
| 9 | Contact Above | Intercept the first Harvester probe before it jumps | Build a Dampener Array; run dark for 12 hours | Probe interception, running dark |
| 10 | The Listening Post | Find a precursor listening station in Thornwood | Turn it into a dampener, or strip it for tech | Archive fragments |
| 11 | Fever | Cross Stalker-held forest to reach a cure plant | Plague: power to the medbay or the black market | Bastille Program |
| 12 | Mutiny | Put down or negotiate with the least loyal faction | Restore order and morale | Faction leader replacement |

Act finale: **Silent Running**, then **the Triad**.

**Act IV: Cinder Burns (the Drowned Coast, the Spire)**

| # | Chapter | Story mission | Colony goal | Unlocks |
| --- | --- | --- | --- | --- |
| 13 | The Truth | Recover the Admiral's sealed orders from a drowned relay | Tell the colony the truth, half of it, or a lie | Morale and loyalty shift |
| 14 | The Spire | Break the Grid's siege lines around the Spire | Build forward outposts on the coast | The Vault map |
| 15 | Hunters | Hold the coast while Harvester reavers board the *Meridian* | Repair and upgrade the ship | Boarding actions, the Ironclad tank |
| 16 | Three Keys | Three squads take three Vault keys at the same time | Run three missions in parallel | The Vault |

Act finale: **The Vault Assault**, then **Vigil of Ash**, the Grid's orbital platform.

**Act V: Last Horizon (all regions)**

| # | Chapter | Story mission | Colony goal | Unlocks |
| --- | --- | --- | --- | --- |
| 17 | Landfall | The first Harvester extraction engines land | Build dampener rings and evacuate the farms | Harvester enemies |
| 18 | The Grid Turns | The Grid fights beside you, or against both sides | Depends on the Act IV choice | Grid allies, if you took control of the Grid |
| 19 | Everything Burns | Evacuate outposts under Harvester attack | Choose which outposts and people to save | Final loadout |
| 20 | The Harvest | The final battle across orbit, colony and Vault | Survive the fleet countdown | The ending |

Final boss: **the Herald**, a Harvester extraction engine.

**Hero arcs.** Five characters each have a three-mission personal story that unlocks a unique ability or Relic:

- **Kestrel Hale:** find out what happened to her lost squad.
- **Dax Moreau:** a heist on a Grid fabrication vault.
- **Dr. Imani Takeda:** keep the first child born on Cinder alive through a raid.
- **Chaplain Varga:** a pilgrimage to a precursor shrine in the Glass Flats.
- **Wren:** piece together the Archive and learn how the precursors were harvested.

**After the campaign**

- **Endless Front:** keep the colony after the ending. Every two weeks a new Grid or Harvester offensive arrives with its own modifiers.
- **Pale Reach:** ten optional challenge sectors with unique gear.
- **New Game+:** start again with Legacy-marked heroes, unlocked commanders, and randomized sector layouts and garrisons.

## Engagement systems

These are layered on top of the core loop to give players reasons to come back, without gating the story behind payment.

| Hook | How it works | Why it pulls |
| --- | --- | --- |
| Daily Dispatch | One short event with a choice, refreshed daily | Habit in under a minute |
| Squad bonds | Colonists who survive together unlock paired abilities | Attachment to specific people |
| Hero cards | Named veterans with personal missions and rival bonds | Stories you build yourself |
| Weekly Operation | A themed multi-part sector push with a ranked score against ghost data | A goal beyond the campaign |
| Memorial Wall | Fallen soldiers leave buffs and grudges | Loss matters |
| Surprise events | Supply drops, distress signals, defectors | Variable reward on every visit |
| Challenge sectors | Hard optional battles with unique gear | Skill ceiling for tactical players |
| Codex and logs | Unlock Archive fragments, Grid files and Wren's logs by scouting | Mystery and collection |

**F2P rules.** Premium Cryo-stock buys more colonists faster, and ads can grant bonus Cryo-stock or speed up a timer. To keep the game fair, the story, all acts and all endings stay reachable without paying, and ads are always opt-in. Never sell ground-war power directly.

## Progression, research and endings

**Research** has four trees, each with branching choices that lock out alternatives:

- **Doctrine (Command):** weapons, armor, tactics, squad size.
- **Settlement (Founders):** food, medicine, housing, morale, dampening.
- **Precursor (Salvagers):** reverse-engineered Grid tech: shield-breakers, drones, grav tools, Bastille augments.
- **Starcraft (ship):** shields, sensors, stealth, fuel, point defense.

Research costs Data and time. Precursor nodes need salvage from missions, and each breakthrough adds a Signature spike and costs The Quiet's loyalty. That tension is the central trade-off of the mid-game.

**Meta progression.** Veterans can be *Legacy-marked* so that a fallen hero's trait carries to a descendant or trainee. Between campaigns, the player unlocks new commanders, each with a starting doctrine (for example *Engineer-General*: stronger builds, weaker squads; *Ghost Commander*: −20% Signature, slower growth).

**Failure is soft.** Losing a hex or an outpost does not end the run. Losing the *Meridian* does. This gives the player room to take risks on the ground while the ship stays the real stakes.

**Endings**

| Ending | How it is earned | Outcome |
| --- | --- | --- |
| Foothold | Hold Cinder, survive the harvest, keep the ship | Humanity has a permanent second world, at war |
| Wake the Vault | Take the precursor weapon and fire it | The harvest fleet burns, but Cinder is loud forever and the war comes to it |
| Exodus | Abandon Cinder, run the ship deeper | Colonists survive in cold sleep, the settlement does not |
| Last Stand | Sacrifice the ship to draw the fleet away | The colony lives on without a way home |
| Silence (hidden) | Take control of the Grid in Act IV, keep The Quiet loyal and Detection under 50 through Act V | The harvest fleet passes Harrow and never finds Cinder; humanity and the Grid keep the world quiet together |

## Research tree

The four trees hold 47 nodes, counting both sides of each exclusive choice. Each tree has one exclusive choice at tier 2: picking one side locks out the other for that campaign.

**Costs.** Tier 1: 50 Data and 30 minutes. Tier 2: 200 Data and 3 hours. Tier 3: 600 Data, 100 Precursor salvage and 10 hours. There is one research queue; a tier 3 Lab adds a second. Every Precursor node is a breakthrough: it adds 2 Detection and costs 5 loyalty with The Quiet.

**Doctrine (Command)**

| Node | Tier | Effect |
| --- | --- | --- |
| Fireteam Doctrine | 1 | Squad size 4 to 5 |
| Ballistics I | 1 | Mk II weapons |
| Body Armor I | 1 | Mk II armor |
| Combat Medicine | 1 | Revived soldiers return at half health; medkits heal +2 |
| Ballistics II | 2 | Mk III weapons |
| Body Armor II | 2 | Mk III armor |
| Officer School | 2 | Command abilities usable twice; +2 roster cap per Captain |
| Skyfall Program | 2 | Skyfall Troopers and drop armor (after chapter 7) |
| Shock Doctrine or Attrition Doctrine | 2, exclusive | Shock: +1 AP on every battle's first turn. Attrition: +2 armor in full cover |
| Combined Arms | 3 | Vehicles add 10% squad power; second gadget slot |
| Powered Armor | 3 | Powered armor for Bastille Troopers |

**Settlement (Founders)**

| Node | Tier | Effect |
| --- | --- | --- |
| Hydroponics II | 1 | Rations +10% colony-wide |
| Field Hospital | 1 | Healing 25% faster |
| Deep Excavation | 1 | Underground layers 4 to 6 |
| Morale Programs | 1 | Mess Hall and Rec Deck effects +50% |
| Emission Discipline | 1 | Dampener Array tier 2; colony base Signature halved |
| Outpost Charter | 2 | Outposts grow from 4 to 6 cells |
| Family Units | 2 | +1 colonist per day while morale is 70 or more |
| Fortress Colony or Open Frontier | 2, exclusive | Fortress: walls and turrets +50% HP. Frontier: outposts build 50% faster |
| Terraforming Seeds | 3 | Every claimed sector yields +20 Rations per hour |
| Gene Bank | 3 | Pick one trait for every cryo wake |
| Civic Council | 3 | Faction loyalty falls half as fast |

**Precursor (Salvagers)**

| Node | Tier | Effect |
| --- | --- | --- |
| Shield Theory | 1 | EMP grenades |
| Arc Caster | 1 | Arc Caster weapon |
| Pulse Sensors | 1 | Pulse sensor gadget; Stalkers appear on scans |
| Node Hacking | 1 | Engineers capture precursor nodes in 1 turn instead of 2; power relays link 1 hex farther |
| Precursor Alloys | 2 | All armor +1 |
| Beam Lance | 2 | Beam Lance weapon |
| Grav Tools | 2 | Grapple line and Repulsor; Engineers can move cover |
| Drone Hijack or Drone Purge | 2, exclusive | Hijack: Engineers take control of Motes. Purge: any EMP destroys Motes, and drones stop raiding supply lines |
| Satellite Override | 2 | Hacking a Grid satellite's uplink turns it to your side instead of shutting it down |
| Shield Harness | 3 | A personal 3-point shield for every soldier |
| Bastille Program | 3 | Bastille Troopers and the Bastille Clinic (after chapter 11) |
| Precursor Studies | 3 | Reveals the Vault; required for Act IV |

**Starcraft (the ship)**

| Node | Tier | Effect |
| --- | --- | --- |
| Hull Plating I | 1 | Hull levels 2 and 3 |
| Shield Capacitors I | 1 | Shield levels 2 and 3 |
| Point Defense Grid | 1 | Point defense levels 2 to 5 |
| Stealth Array | 1 | Stealth levels 2 to 5 |
| Sensor Suite | 1 | Sensor levels 2 to 5; probes show their jump timer |
| Cryo Efficiency | 1 | Cryo bay levels 2 to 5 |
| Hull Plating II | 2 | Hull levels 4 and 5 |
| Shield Capacitors II | 2 | Shield levels 4 and 5 |
| Rail Capacitors | 2 | Rail cannon levels 2 to 5 |
| Strike Doctrine | 2 | Precision, line and carpet strikes; +1 Charge |
| Gunship Refit or Ghost Refit | 2, exclusive | Gunship: volley damage +50% and weapons charge 25% faster. Ghost: running dark keeps 85% of production and the noise floor rises by 2 |
| Fuel Refinery | 3 | Fuel Refinery outpost type |
| Reactor Overhaul | 3 | Orbital encounters start with 8 power bars (10 with the Reactor Core at tier 3) |

Research only unlocks a ship level; each level is then bought with Alloys on the Ship tab.

## Economy and balance

These are first-pass numbers for playtesting. The aim is a campaign of 6 to 8 weeks at three short sessions a day, with Act I done in the first week.

**Starting state after the prologue.** 20 colonists, 500 Alloys, 300 Rations, 100 Data, 0 Precursor salvage, 25 Cryo-stock, 3 Charge, 6 fuel, 0 Detection and a noise floor of 8. The colony has a Command Bunker, one Quarters and whatever survived the prologue.

**Resources**

| Resource | Main source | Typical Act I income | Main sinks | Base cap |
| --- | --- | --- | --- | --- |
| Rations | Hydroponics | 120 per hour | 1 per colonist per hour | 1,000 |
| Power | Reactors, solar | 100 per hour | 3 per room cell per hour | None; must balance |
| Alloys | Mine Shafts, missions | 80 per hour | Buildings, gear | 1,000 |
| Data | Labs, scouting | 40 per hour | Research | 1,000 |
| Precursor salvage | Raids, fabrication vaults, wrecks, relic missions | 15–60 per mission | Precursor tech, tier 3 builds | 300 |
| Cryo-stock | 5 free per day, Rescue missions, store, ads | About 5 per day | 25 per standard wake of 5; speed-ups | 500 |
| Charge | The ship, 1 per 6 hours | 4 per day | Orbital strikes | 3 to 5 |
| Fuel | Fuel Refinery, 1 per day | 0 in Act I | Burns and hiding | 10 |

**Population.** The main colony holds up to 200 colonists and each outpost up to 12, for about 300 by the end of the campaign.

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

Mission XP: Scout 20, Gather 25, Rescue 40, Defense 50, Raid 60, Assault 100, plus 10 per kill. Manual battles give 1.25 times XP and auto battles 0.8 times.

**Signature Output (per hour, recomputed on every change)**

| Source | Signature |
| --- | --- |
| Colony base | +1 per 20 colonists |
| Held hex | +1, plus its node's value (see Ground war) |
| Outpost | +2 |
| Reactor cell | +1 (precursor power relays are quieter) |
| Comms Relay | +2, or 0 on tight-beam |
| The *Meridian* in orbit | +3, less its Stealth array; 0 while dark |
| Sensor-dampener node | −4 in its hex and the 6 around it |
| Dampener Array | −3 / −6 / −10 by tier, when staffed by Engineers |
| Baffled Vents | Reactors in range add nothing |

**Noise floor and Detection.** The noise floor starts at 8. Every hour, Detection rises by 0.1 for each point of Signature above the floor, and falls by 0.25 while Signature is at or below it (twice as fast while the ship runs dark). A colony at 12 against a floor of 8 gains about 10 Detection a day; a quiet colony loses about 6 a day.

**Spikes (added to Detection at once)**

| Action | Detection |
| --- | --- |
| Assault mission | +3 |
| Capture or Sabotage mission | +2 |
| Raid or Gather mission | +1 |
| Scout, Rescue or any Silent mission | 0 |
| Overwhelming force | 3 times the mission's spike |
| Orbital strike | +4 |
| Skyfall drop | +3 |
| Fabrication drop | +1 |
| Precursor research breakthrough | +2 |
| A Harvester probe escapes with its comms intact | +15 and a sector lock |
| A probe destroyed or silenced | 0 |

**Act caps and Pressure.** Detection cannot pass the current act's cap until that act's finale. Detection earned above the cap becomes **Pressure**: every 5 points triggers an extra Grid counterattack. Players can push hard, but they cannot skip the story's pacing.

**Counterattack cadence.** One small Grid counterattack a day at Detection 0–25, two a day at 26–50 and three a day from 51. Each one hits the held hex whose garrison is weakest against its pressure, or the colony itself when no hex is weaker. Harvester probes follow the Detection table in The flagship, the Signal and Detection.

**Offline protection.** Raids only start while the player is online or within 30 minutes of their last session. Otherwise at most one raid waits for their return, so nobody loses colonists overnight without a chance to respond.

**Timers.** Missions take 5 minutes to 6 hours, builds 5 minutes to 8 hours, research 30 minutes to 10 hours, and healing 30 minutes to 24 hours.

**Free-to-play economy**

- Cryo-stock is the only premium currency. It buys colonists and speed-ups; prices are set during soft launch.
- Rewarded ads: up to 5 a day, each giving 5 Cryo-stock or cutting one timer by 30 minutes (never more than half of it).
- Options to test: a one-time starter pack and a monthly supply pass that gives Cryo-stock daily.
- No paid weapons, soldiers or stats. The whole campaign can be finished without paying.

## Web and mobile design notes, MVP scope

**Platform.** A single responsive web app (HTML5 canvas or WebGL for the colony cutaway; DOM for menus), touch-first with mouse and keyboard parity. Save state to the cloud, with a server-side clock for offline progress so timers cannot be cheated by changing the device time.

**UI rules**

- Every core action reachable in two taps from the colony view.
- Portrait layout on phones, wide layout on desktop; the same screens, rearranged.
- Tactical battles use large tap targets and a confirm step, never drag-only.
- Notifications for mission returns, counterattacks, probe arrivals and Detection thresholds, opt-in only.

**Art and audio direction.** Human military sci-fi at the look and quality bar of XCOM 2 and Halo: Reach / Infinite, on an XCOM-style tactical board (detailed in Art direction, audio and accessibility), with a cold blue palette for the ship and rust orange for the planet. Precursor structures and Grid constructs glow teal; the Harvesters bring a cold sodium-amber. Sparse, low synth score with long silences; a distinct sting for Grid presence and a lower, colder one for the Harvesters.

**MVP (first playable, milestone M3)**

1. Colony cutaway with 8 building types and 5 resources.
2. 20 colonists with traits, jobs and morale.
3. Hex map with 15 hexes and their capture nodes, scouting, gathering, capture and auto-resolved assaults.
4. Signature Output with dampening, Detection, and Grid counterattacks on thin hexes.
5. Act I story: 12 events, one boss, one ending screen.

**Next after MVP:** tactical battles, ship defense phases, factions and research trees, then Acts II to V.

**Open questions for you**

- [ ] Free-to-play with timers, or a premium one-time purchase with no monetization pressure? Free to play. Players can purchase more cryo stock or watch ads to gain more.
- [ ] Persistent single-player only, or a shared planet with other players' colonies? Persistent single player only
- [ ] Is the Halo and XCOM influence a tone reference only, or should unit and enemy design stay clearly original? (This draft keeps everything original.) Unit and enemy design as well as campaign story are based on those games
- [ ] Preferred art style: pixel, low-poly isometric or painterly 2D? Which fits Halo and Xcom styles best? Pixel/low poly isometric? Sci fi theme

## Art direction, audio and accessibility

*Last Horizon* aims for the look and quality bar of **XCOM 2** (the tactical board, chunky readable units, saturated-but-grounded colour, strong sun and shadow) and **Halo: Reach / Infinite** (heavy layered armour, reflective visors, elegant glowing alien technology, cinematic dusk key art). The squad is human and military: plated body armour over fatigues, helmets and headsets, pouches and straps, rifles and machine guns with real-world silhouettes. The colony is built from familiar objects: prefab buildings, trucks, fences, crates, barriers and street lamps. The Grid's constructs are smooth, pearlescent, digitigrade shells with teal emissive seams and hexagonal energy shields. The Harvesters are their opposite: cold, industrial and functional. It must never look generic, procedural or "AI-made": every shape and colour has a design reason. Unit and enemy design is openly inspired by Halo, XCOM and Fallout Shelter, but every character, emblem and screen layout is our own: no exact copies of other games' named characters, armour sets, species, insignia, logos or fonts.

**Rendering approach**

- Cover, props, rooms and maps are detailed 3D models built in code (or later glTF), with physically based materials. They are made from designed 2D profiles that are extruded with multi-segment bevels, high-segment lathes and vertex deformation, and given procedural albedo, roughness and normal maps (panel lines, edge wear, fabric weave). Human gear is matte and worn; energy effects have sheen. (Units are 2D figures: see the next point.)
- **Characters are 2D; the world is 3D.** The character style is an original fusion of Fallout Shelter's cartoon people and Halo's armoured soldiers: inspired by both, a copy of neither.
  - Colonists, soldiers and Grid constructs are 2D cartoon figures drawn in code (src/game/art2d/chibi), in Fallout Shelter proportions: a big oval head about three eighths of the height, a real torso with a waist, long legs and slim arms (the next point has the detail). Clean dark outlines and a soft toon shading ramp, lit from the upper left like the world.
  - **Faces look at the camera.** Bodies turn to walk, work and aim, but the head stays turned at most a quarter towards the side, so both eyes, the brows and the mouth are always visible (the Fallout Shelter convention). Pure side-profile heads are never used.
  - Faces are simple and expressive: black dot eyes, short bold brows, a rounded nose and a wide mouth that changes with mood. Ears and hair frame the face. Soldiers show no face at all: a helmet and a glowing visor (or goggle lenses) in its place.
  - They are built from layered parts (head, face, hair or helmet, torso, arms, legs, outfit layers, gear), so every colonist and soldier is a combination and nothing is hand-drawn per character.
  - Rooms, maps, cover and props stay 3D-baked. The 2D figures sit in them with a soft contact shadow, and their outlines and saturated accents keep them popping off the restrained world.
  - Original means: our own outfits, colours, emblems and helmet shapes. No exact copies of a named character, a numbered vault suit, a mascot face, or a specific armour set or logo from either game.
- **Drawn anatomy, never balloons.** Bodies follow Fallout Shelter's proportions and finish, not a toy's: the head is about three eighths of the height, then a real torso with a waist, long legs, and long slim arms whose small hands (fingers together, thumb apart) hang at the top of the thigh; limbs swell and taper (shoulder, narrow elbow, forearm, wrist; full trousers falling straight to a hem) and small boots with a sole. Shading is a soft toon ramp (the shade builds up towards the lower right edge of each form, a lighter highlight upper left) under a dark outline, with thin lines for seams, folds and strands. Hard edges are kept for the things that are hard: boots' soles, belts, buckles, collars, hard hats and the soldiers' armour. Faces stay simple but finished, on a broad head (wide through the cheeks and jaw, on a short neck shadowed by the jaw) with prominent ears: black dot eyes, brows, a rounded nose with a shadow under it, a wide grin showing the upper teeth (a closed smile under a moustache or beard), dimpled corners, smile creases and a lower-lip line, a warm flush on the cheeks (fainter on darker skin). Hair has glossy streaks of light beside its strand lines; clothes crease at the elbows and knees; at rest the arms hang a little away from the body with soft elbows. Soft, inflated, toy-like forms belong to the Vael alone.
- **Colonists (base):** cartoon civilians in the Fallout Shelter spirit (a big tall oval head about three eighths of the height, a torso with a waist, long legs, slim arms with small hands, small boots; hair sculpted as volume with its own silhouette, never a coat of paint on the skull: the front mass rises well above the crown and overhangs the forehead, the temples puff out wider than the head, bobs flare out at the ends into a bell; pompadours and swept tops rolling up over the forehead, sideburns, swept fringes, fuller at the back, with a few strand lines showing which way it is combed, ending in soft points: a pointed nape, fringe locks, curls and a ponytail that tapers to a tip; hats are the exception, not the rule (hard hats for the engineers and miners, wide brims and tall domes); a simple face that always turns out towards the camera: black dot eyes, short brows, a rounded nose and a grin, as set out above): outfits are built from distinct, layered garments with clear construction, as in Fallout Shelter: collared shirts with rolled sleeves, tees, denim overalls with straps and brass buttons, knitted sweater vests, aprons tied at the back, lab coats with lapels and pockets, open jackets with buttons, bomber jackets with ribbed hems, belts with buckles and turned-up trouser hems. The colony's utility jumpsuit (slate blue-grey with a rust-orange collar, cuffs and belt, and the colony's own *Meridian* chevron patch, never a number) is the work wear of the engineers, miners and technicians; the other roles wear their own clothes. Varied skin tones, hair and builds. They idle, walk, work at stations and ride the lift; tired, happy and striking poses show morale at a glance.
- **Soldiers (missions):** a taller, heavier-set body than the colonists (a longer torso and sturdier limbs under the plates, the same family) in powered combat armour inspired by Halo's ODSTs and Spartans and Fallout's desert rangers, our own designs, rugged and battle-worn, never cute. The shared kit: a compact, faceted helmet (flat faces and hard edges, never a ball or an egg; small against the armoured body, so the soldier reads as a heavy trooper, not a big head) with a visor glowing in the class accent and no face (a soldier reads as a threat, not a person), audio modules and a flared neck guard, so the helmet breaks the head's outline; a raised gorget; a broad chest plate over segmented ab plates; big faceted pauldrons with an accent rim, a stencilled squad number on one and the CDC patch (a setting sun over the horizon on a navy shield) on the other; hexagonal elbow cops, armoured forearms, thick thigh plates, knee pads, shin guards and heavy boots over a dark under-suit; coyote-tan webbing, belt pouches and packs; worn paint with chips and scratches; a class weapon (bullpup rifle, scoped long rifle, belt-fed heavy gun, compact SMG, pump shotgun, carbine). Colour comes from the class palette and from secondary details: accent stripes along the helmet sides and glowing status lights on the upper chest. Soldiers are painted under a coloured battlefield light (`SOLDIER_LIGHT`: shadows lean to a cool dusk blue, highlights to a warm low sun, and a teal sky rim catches the shadow-side edge of the big plates, never the small parts). Every class has its own plate colour, helmet, visor and chest layout, so a silhouette or a helmet alone tells them apart:
  - **Rifleman** (power-armour green, gold): the standard faceted helmet with a scowling brow ridge over a wide wrap-around visor, a vented breather and a low strip along the crown; a V-hem chest plate with a centre ridge, pectoral seams and accent stripes.
  - **Scout** (drop-trooper charcoal, the Rifleman's gold): the smallest helmet, tall and narrow, with an angular chevron blade visor; a slim plate carrier with a row of magazine pouches.
  - **Heavy** (gunmetal olive, red): a broad boxy bucket helmet with a T-slit visor; a flat slab chest plate with horizontal armour bands; huge pauldrons and chest; the big machine gun and an ammo pack.
  - **Marksman** (dark plates, ranger brown, cyan): a round combat helmet with a brim, twin goggle lenses and a respirator with a filter canister; a leather bandolier with brass rounds; a long duster that hangs open past the knees with a back vent and half belt; the long rifle.
  - **Medic** (field white, green): a smooth dome with a big rounded faceplate in a raised rim and no scowl; a green cross on the shoulder and helmet and a medical pack (never a red cross).
  - **Engineer** (khaki, orange): a utility helmet with a narrow band visor, a mono lens and a headlamp; load-bearing suspenders with buckles; a tool rig and backpack.
  Accents come from `classAccent` in src/game/ui/theme.ts. Battle sheets have 8 facings with idle and aim poses, plus downed.
- **Grid constructs (enemies, internal id `vael`):** the same cartoon clarity, but always alien and elegant machines built by the precursors: smooth pearl and violet shells with no hard edges, teal glowing seams and eyes, and a hexagonal energy shield that shows when it is up. Warden (tall, a shield gauntlet and a long head crest), Mote (a floating drone, a single eye in a ring), Skitter (low, six legs, a tail spine).
- **Gritty, not shiny.** Nothing human looks new or clean. The colony is a resistance fighting with what it brought and what it scavenged.
- Each map has one strong key light (an XCOM-style sun, a sodium floodlight or a burning wreck), a cool fill and a rim light, with soft shadows, ambient occlusion and a shared colour grade so that units and ground sit in one world. The title screen uses cinematic dusk key art.
- Models are pre-rendered to sprite sheets at the four camera angles (see Technical architecture). Small post effects are baked into the sprites or done cheaply: bloom on emissives, light atmospheric haze, film grain.
- Pixel art is no longer the fallback; the low-res fallback is the same renders at a lower resolution.

**Colour hierarchy (map recedes, actors and UI pop)**

- **Map and buildings use a restrained palette.** They stick to three hue families: concrete and asphalt greys, weathered rust and earth browns, and a muted olive or sage for vegetation and painted metal. There is at most one muted accent (for example faded hazard ochre) used sparingly, at low saturation and mid values. There are no bright reds, teals, blues or greens on terrain, buildings, props or decals. Variety comes from value, material and shape, not hue.
- **Actors stand out.** Squad units, enemies and ships carry the saturated colour and the strongest value contrast on screen. That means squad class accents and lenses, Grid teal emissives and violet shells, Harvester amber lights, and ship running lights. Units get a subtle rim or outline so their silhouettes separate from the ground at every zoom level.
- **UI stands out.** Health strips, selection rings, movement and target overlays and HUD panels use clean, high-contrast colours that are not found on the map. They stay within the game's theme: muted dark slate panels, amber for primary actions, and blue and red for the two sides.
- **Unit separation is baked in.** Every unit frame gets a soft dark outline plus a faint blue (squad) or red (enemy) halo and a small saturation and shadow lift (src/game/art3d/outline.ts); ground and cover bakes never get them. Energy shields stay translucent so the unit shows through.
- **Nothing clashes.** Accent colours come from one shared palette (src/game/ui/theme.ts) that both art and UI use, and the map's muted tones are chosen to sit under those accents.

**Battlefield presentation (XCOM-style, kept simple)**

The battle board borrows the genre's readability tools, at the low detail level of our toy-block kit. It never tries to match XCOM's realism.

- **Walk-in buildings.** Some buildings have interiors the squad and the Grid can fight through. Exterior walls are full-cover tiles. Doorways are open tiles. Windows are half-cover tiles that a unit can shoot through. Interiors are bare: a floor, a few crates or tables as cover, and nothing finer.
- **Roof cutaway.** A walk-in building's roof is drawn on its own layer. It fades to a faint outline when a squad unit is inside or the cursor or selected tile is inside, so the player can always see in. Walls stay up, but their tops are cut low so units behind them remain visible. Solid buildings without interiors keep their roofs.
- **Cover shields.** Hovering or previewing a tile shows a shield icon on each tile edge that gives cover: a solid shield for full cover and a half-filled one for half cover. The icons are large enough to read on a phone.
- **Lighting moods.** Each mission has a lighting mood: day (overcast), dusk or night. Night darkens the board and sky and keeps the restrained map palette, while unit lenses, Grid emissives, fire and the UI keep their brightness, so actors stand out even more. Moods are baked with the rest of the board; there are no real-time shadows.
- **World scale.** One tile is about 2 m. A soldier stands about one tile tall (roughly 0.95 tile), Grid Wardens about 1.2 tiles, Motes and Skitters under one tile. One building storey is about 1.6 tiles high. Walk-in buildings are at least 8 by 8 tiles, usually 10 by 12 to 16 by 20 (shops, warehouses, a clinic, a depot) with three to six rooms, corridors, inner walls and several doorways. Streets are 3 to 5 tiles wide with sidewalks, there are plazas, car parks and yards, and open ground between building blocks gives 8 to 16 tiles of firing lanes, so medium and long weapons have room to matter.
- **Not included yet.** Destructible buildings and action cameras are later work. Destructible cover already follows the tactical battle rules.

**Reference pillars**

| Pillar | Taken from the tradition of | What it means on screen |
| --- | --- | --- |
| Battle-worn troopers, not shiny super-soldiers | Halo's ODSTs and Spartans, Fallout's desert rangers, XCOM 2 soldiers | Cartoon-proportioned troopers in heavy plate over a dark under-suit, with fabric and scavenged pieces on top (a duster, webbing, pouches, packs, a bandolier); helmets with visors, goggles and respirators; chipped, scratched paint; a soldier looks capable and dangerous, never cute |
| A world already lost | XCOM 2, Star Wars | Natural overcast or low-sun skies (no neon or synthwave gradients), smoke columns, rust and ash; colour mostly desaturated earth tones, with saturated light reserved for fire, warning lights and alien tech |
| Elegant, hostile machines | The alien contrast in XCOM and classic sci-fi | The Grid's constructs are smooth, curved and beautiful, with glowing seams and energy shields that flare and shimmer when hit; always alien machines, never armored humans |
| Tactical clarity | XCOM, XCOM 2 | Blue move range and yellow dash range, cover shields on tile edges, big hit-percentage readouts, red target outlines, cinematic action cameras that cut back to the board |
| Practical command UI | XCOM, XCOM 2, Star Wars cockpit and briefing displays | Clean, flat, dark panels with crisp edges; a plain condensed sans-serif and a simple monospace for data; a little cyan for selection and amber for warnings; no glows, scanlines or neon outlines |

**Visual language**

| Element | Look |
| --- | --- |
| Colonial Defense Corps | Powered plate in solid class colours (green, charcoal, gunmetal, khaki, field white, dark plates under a ranger brown duster) rather than noisy camo; coyote-tan webbing, plate carriers with magazine pouches, field radios with whip antennas; rifles with real-world silhouettes; white stencilled squad numbers and the CDC's setting-sun patch; class-accent visors, helmet stripes and status lights; wear at knees, elbows, boots and edges; matte plates, gloss only on the glass |
| The *Meridian* | Cold blue interiors, a long brutalist hull, warning-orange accents |
| Cinder | Rust-orange rock and ash dunes, black volcanic glass, pale alien plants; a human colony built from familiar things: prefab huts, tents, shipping containers, utility poles and cables, fuel drums, generators, flatbed trucks and jeeps, concrete barriers, chain-link fences, sandbag emplacements, crates and pallets |
| The Grid | Smooth pearlescent purple and silver shells with teal light seams; no hard edges; energy shields that ripple hexagonally and flash when broken |
| The Harvesters | Gunmetal-black ribbed plating, drill and siphon limbs, cold sodium-amber extraction lights; nothing elegant, everything functional. New art, drawn with the same kit when Act V is built |
| Drained land | Where the Harvesters have fed: grey, cracked, colourless ground that the restrained map palette pushes further towards grey |
| Interface | Flat, practical tactical HUD in the XCOM tradition; condensed sans-serif headings, monospace data, amber alerts |

**Silhouettes.** Each class reads at a glance: the Heavy is wide with a bucket helmet and a large weapon, the Marksman has a brimmed helmet, goggles, a long rifle and a duster coat, the Scout is a small charcoal drop trooper with a chevron visor, the Engineer wears a headlamp and a tool rig, and the Medic is white with a domed faceplate, a green-banded shoulder and a medic pack. (A red cross emblem is avoided, as its use is legally restricted.)

**Portraits and animation.** Soldier sheets and dialogue use painted 2D bust portraits built from each soldier's customization parts. Animation favors strong poses and snappy movement, with a short slow-motion camera on kill shots that can be turned off.

**Audio**

- **Music:** adaptive. A calm ambient score in the colony, percussion layers when a raid starts, full battle stems in tactical play, and a solemn original choral theme for the *Meridian* and story moments.
- **Voice:** soldiers speak over the radio in personality voice packs (calm, cocky, rattled, veteran). Wren is fully voiced in story scenes.
- **Sound cues:** every key event has its own sound (counterattack siren, mission-return chime, Grid sting, probe ping, Harvester drone), so players know what happened without looking.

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
- Placeholder names (*Last Horizon*, the Grid, *Meridian*, Cinder) live in the string table, so renaming any of them is one edit.

## Redesign: from Last Light to Last Horizon

On Dec 14, 2026 the game was redesigned around the *Last Horizon* proposal. The art, the battle engine, the map generator and the colony simulation carry over unchanged; the story, the enemies' roles and the strategic layer changed. This table is the map from the first draft.

| First draft | Now | Art and code |
| --- | --- | --- |
| *Last Light* | *Last Horizon* (or *Outpost Zero*) | One string (`name.game`) |
| The Vael, alien wardens with politics | **The Grid**: automated precursor constructs, no politics | Same art. Internal id stays `vael`; the shown name comes from `name.vael` |
| Harvester Walker, Hierarch | Breaker Walker, Overseer | Strings only; the name "Harvester" now belongs to the apex threat |
| The Hollow (Act V) | **The Harvesters**, who strip worlds of bioavailability: probes in orbit, a landing force in Act V | New art when Act V is built |
| The Lantern and the Wardens' Pact ending | Removed; the Archive (precursor records) and the hidden Silence ending | Story only |
| Threat meter | **Signature Output** (how loud you are) and **Detection** (how close the Harvesters are), with dampening | Not yet in code (M3) |
| Sector map | Hex map with **capture nodes** (fertile soil, mineral veins, power relays, sensor dampeners, fabrication vaults) and garrisons | Not yet in code (M3) |
| Squads of 2 to 6 | 4 to 5 picked from a deeper barracks roster | Battle code already takes any squad size |
| Vanguard Program | **Bastille Troopers** | Not yet in code |
| Skyfall Troopers | Skyfall Troopers, now also the emergency drop into a threatened hex | Not yet in code |
| Turn-based orbital rounds | Real-time-with-pause encounters: power, shields, weapons, crew stations, subsystem targeting; stop probes before they jump | Not yet in code (M4) |
| The ship as a menu | The *Meridian*'s decks, built and staffed like the colony | Reuses the colony cutaway |

## Production plan

The game is built solo with Claude, so the plan is a ladder of milestones with no dates. Each milestone ends at a gate, and the next one starts only when the gate is passed.

| # | Milestone | Scope | Gate: done when |
| --- | --- | --- | --- |
| M0 | Foundations | Phaser and TypeScript project, Supabase project, string-key setup, first data files (soldiers, weapons, enemies), automatic web deploys | The game boots on phone and desktop in every supported browser, and every word on screen comes from a string key |
| M1 | Battle prototype | XCOM-style turn-based skirmishes on seeded procedural maps (about 56×56) in four biomes (colony outskirts, Ashfall Canyon, Silverrun farmland, precursor site), with two mission types (Eliminate, Hack relay) and five difficulties. Fog of war, line of sight, half and full cover with flanking, high ground, hazards and destructible cover. Hidden dormant, patrolling and guarding pods with the pod reveal. Shot preview with hit, graze and crit chances. Overwatch, hunker, reload, medkit, revive and evac. Rifleman, Marksman, Heavy and Medic against Motes, Skitters and Wardens, with strip and drop. Walk-in buildings with roof cutaway, cover shields and day, dusk and night moods in the simple 3D-baked art. Saved every player turn | Every listed rule works end to end in the browser and is covered by tests; bots stay in their balance bands; a skirmish is tense and fun in 4 of 5 playtests, played one-handed on a phone |
| M2 | Colony prototype | Cutaway with 8 rooms, 20 colonists, 5 resources, assigning, collecting, server timers, offline progress | Returning after 8 hours shows a correct colony report, and changing the device clock changes nothing |
| M3 | First playable | The MVP list above: hex map with capture nodes and garrisons, scouting, gathering, capture and auto-resolved assaults, Signature Output with dampening and Detection, Grid counterattacks, Act I with 12 events and one boss | A new player finishes Act I without help and wants to come back the next day |
| M4 | Core complete | All classes and ranks, the barracks roster, research trees, the *Meridian*'s decks, real-time-with-pause orbital encounters with probe interception and Grid satellites, Skyfall drops, outposts, store and rewarded ads, accessibility options | Every system in this document works end to end through Acts I and II |
| M5 | Soft launch | Acts III and IV, analytics, balance pass, public web release to a small audience | 35% day 1 retention, 12% day 7 retention, stable economy |
| M6 | Launch | Act V, all endings, final names after a trademark check, polish | Over 99.5% of sessions crash-free |
| M7 | Live and app stores | Weekly Operations, Endless Front, Capacitor builds for the App Store and Google Play | New content ships without breaking anyone's save |

### M2 plan: colony prototype

M2 turns the colony into a playable idle loop: build rooms in the canyon cutaway, put colonists to work, collect what they make, and come back hours later to an honest report. It has no raids, events, missions or research. Those arrive in M3 on top of these rules. The skirmish from M1 stays reachable from the title screen.

**Scope**

- **Grid:** a cutaway of the canyon wall, 10 cells wide, with the surface row and 2 underground layers open at the start. Digging opens up to 6 layers.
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

1. Endless Front and New Game+ (moved to after launch).
2. The Walker suit and Ironclad tank.
3. Boarding actions.
4. Outpost cells (outposts become map icons with a single specialty).
5. The Harvesters' ground force (the finale becomes orbital only, with the Grid as the ground enemy).

Never cut: tactical battles, named colonists, the Signal (Signature and Detection) and the ship.

**Open questions**

- [ ] Team and budget: solo, a small team, or a studio? Solo, Claude. Milestones and roadmaps are not time based
- [ ] Platforms: web only, or also wrapped for the App Store and Google Play later? We b primarily. Wrapped in the future
- [ ] Launch languages beyond English? English for now. Design languages inputs to be dynamically changed and translated later for easy and reliable switching
- [ ] Keep *Last Light* as the title? Now *Last Horizon* (or *Outpost Zero*), from the redesign. Last Horizon, the Grid, Meridian and Cinder are placeholder names
