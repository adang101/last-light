# The Last Burn: script of the opening

The words for the five steps in part 3 of "M4k" in the [design bible](design-bible.md), written to be turned into string keys. How the story is told is in [voice.md](voice.md).

**How to read it.**

- **PAGES** stop the game: a picture, a place, a few paragraphs, a button. `---` starts a new page. Next, tap or Enter turns the page; Skip leaves the scene.
- **CAPTION** is one or two sentences of narration or speech in a strip over the running game. It never blocks a control, and it goes after a few seconds or on a tap.
- **RADIO** is the same strip with a small portrait or mark and a name, for words spoken by one person.
- **HINT** is a plain instruction and stays until it is done.
- **BARK** is one line picked from a pool during a fight.
- _Slanted text_ is what is on screen. Numbers in braces are variables. At most two captions queue, and older ones drop.

**People heard only here.** RASK, foreman of slip nine. SLIP CONTROL, a traffic controller called Ines, who is never seen. Neither gets a portrait: use the yard's hazard stripe and the Cradle's radio mark.

**What the player knows at the end:** the Pale came to Steadfast; every other ship stayed; the _Ember_ was ordered to Eden; the Aegis was waiting there. **What nobody says:** what the orders are for.

**Clock.** Ship time, 24 hours. The watch begins at 1310, the first report is missed at 1321 and the fifth at 1329, the Pale are seen at 1341, the ship leaves the dock at 1352 and jumps at 1412, and comes out over Eden at 1540. The two o'clock whistle blows on the way out. The sums are in [story-facts.md](story-facts.md).

---

## Step 1. The slip

_The Ember in cutaway, side on, in the Cradle. A third of the hull plates are missing and stars show through the ribs. Sparks from welders. Steadfast turns below, gray-brown with town lights. Hammering, a radio playing somewhere._

**PAGES. The Last Burn.** _Kicker: Slip nine, the Cradle, Steadfast. 1310. Eyes: Okafor-Reyes._

> Steadfast was the last fortress world that humanity had. Above it hung the Cradle, a ring of orbital docks where the warships of the United Terra Space Corps were built and mended. The newest of them, the _Ember in the Dark_, lay in slip nine with a third of her hull plating still stacked on the dock beside her. She was a week from her trials.
>
> \---
>
> She was being built to carry people away. An enemy called the Pale was taking humanity's worlds one after another. Their ships came without lights and without a word, drew out of a planet everything that could live on it, and left gray ash behind. So far as the crew had been told, they had never found a distant world called Harrow IV, and the _Ember_ was to start a colony there.
>
> \---
>
> Forty thousand colonists were already asleep in her holds, in cold storage. They had been loaded before the yard fell behind, and moving them twice was a risk. A small crew was awake to watch over them. That morning you had been given command of her.
>
> \---
>
> Commander Okafor-Reyes, the executive officer, had been aboard for five months. She was waiting at the top of the gangway with the yard report under one arm.
>
> “Good afternoon, Commander. The pumps are running and the lamps are lit in Hydroponics, but I have nobody on the trays, and everything we eat comes out of them. If you'll take the watch, I'd start there.”

_Button: **Take the watch**_

### 1a. Hydroponics (drag)

**HINT (goal):** Crew Hydroponics
**HINT:** Drag people into Hydroponics until every place is filled. _Progress: {n} of {max} at their posts_

| When | Kind | Words |
| --- | --- | --- |
| Start | CAPTION | On the deck above, Dax Moreau, the chief engineer, was borrowing a wrench. Rask, who had run slip nine for eleven years, told him to bring it back this time. |
| First person dropped | RADIO, Rask | Mind the ladder on two, Commander. It's bolted at the top and nowhere else. |
| Room half full | CAPTION | The doors, the pumps and the lamps were all worked by Wren, the ship's AI. She had no face, and a speaker in every room. |
| Room full | RADIO, Wren | Hydroponics is staffed and the pumps are balanced. Thank you, Commander. |
| 25 s with nothing done | RADIO, Wren | Hold a finger on one of the crew and draw them across to Hydroponics. They will walk the rest of the way. _(Mouse: “Drag one of the crew across to Hydroponics.”)_ |

### 1b. The dock's power (build)

**PAGES. Outer Four.** _Kicker: The Bridge. 1321. Eyes: Okafor-Reyes._

> Five listening stations stood in a ring round Steadfast, eighteen million kilometers out, a full day's flight from the Cradle. The crews called them the Outers. They were there to see the Pale coming in time for the fleet to meet them, and they reported in turn, one every two minutes. On the plot, the lit table where the _Ember_ drew the space around her, they showed as five green markers.
>
> \---
>
> Okafor-Reyes had stopped noticing them months ago. She was reading the yard report.
>
> “Outer Four has missed its check-in,” said Wren, the ship's AI, from the speaker over the console.
>
> Stations missed check-ins. Somebody slept through a watch. “Instrument fault?”
>
> “That was my first assumption. Outer Five was due two minutes later, and it has missed its own.”
>
> \---
>
> She watched the clock run to the next report, and Outer One went dark as well.
>
> The stations were more than a day's flight apart. No ship could have gone from one to the next, so there was an enemy beside each of them, and nobody had seen it come. Only the Pale could drift in like that, without lights or engines, and if they had reached the stations unseen they could be past them already. At Calder, the last colony to fall, they had been overhead within the hour.
>
> \---
>
> The _Ember_ could neither fight nor leave. Her reactor had never been lit. She drew her power from the dock, and the Cradle would soon want it for its guns. After that the sleepers had batteries for an hour.
>
> “How long until our own reactor can carry us?”
>
> “Mr. Moreau's estimate was six days, with the full safety checks.”
>
> “We may not have an hour. Tell him to leave out the checks and light it.”

_Button: **Carry on**_

_The lamps in the slip go out in a row, from the far end toward the ship. The Ember's rooms drop to amber. The radio stops. The hammering goes on for a few seconds, and then that stops too._

| When | Kind | Words |
| --- | --- | --- |
| Lamps out | RADIO, Moreau | Bridge, Engineering. We've lost dock power. The Cradle's taken it for the guns. |
| +3 s | RADIO, Okafor-Reyes | Then light our own reactor, Mr. Moreau. |
| +3 s | CAPTION | A reactor lit inside a slip could burn the whole dock, and yard rules forbade it. Rask read the rule out over the open channel, for the record, and sent six of his people to help. |

**HINT (goal):** Build a Reactor
**HINT:** Tap Build, pick Reactor and place it on a lit spot. It is ready at once.

| When | Kind | Words |
| --- | --- | --- |
| Reactor placed | RADIO, Moreau | She's critical and steady. Give her a minute before you lean on her. |
| Power back | RADIO, Wren | We have power, Commander. The rest of the Cradle has not. |

### 1c. The weld line (the fire)

**CAPTION:** The new current reached a welding set that somebody had left switched on when the lamps went out. Its gas line burst on the deck outside Quarters.

_A gas line whips loose, spitting. Fire takes Quarters._

| When | Kind | Words |
| --- | --- | --- |
| Fire starts | RADIO, Wren | Fire in Quarters. The compartment is occupied. |

**HINT (goal):** Put out the fire in Quarters
**HINT:** Drag people into Quarters. The more there are, the faster it goes out.

| When | Kind | Words |
| --- | --- | --- |
| First responder in | CAPTION | The first person through the hatch was Hale, a sergeant of the Marines, the ship's infantry, with her sleeves rolled up and a hose over her shoulder. She pointed people to the corners and they went. |
| Fire half out | RADIO, Hale | It's holding on the port side. Two more would finish it. |
| Fire out | RADIO, Hale | Bridge, Hale. Fire's out. Four with burned hands, and none of them bad. |
| 30 s with nobody sent | RADIO, Hale | Bridge, Hale. I can keep it off the corridor but I can't put it out by myself. Send me people. |

_Hale is in the ship's cutaway like anyone else. This is the first time the player sees her. The burned hands are not injuries in the rules._

### 1d. The news

_Smoke thinning. People aboard have stopped where they stand and are looking up. Beyond the ring there is nothing lit._

**CAPTION:** Okafor-Reyes called Cradle Command, which ran the ring and spoke for the fleet.

**RADIO sequence (no card, no music; about 20 s; a tap skips to the next):**

| Who | Words |
| --- | --- |
| Okafor-Reyes | Cradle Command, this is _Ember_. Request status of the outer stations. |
| Okafor-Reyes | Cradle Command, _Ember_. Please respond. |
| Slip Control | _Ember_, Slip Control. Command isn't answering us either. Stand by, please. |
| Wren | All five stations are silent. Outer Three was the last to be missed, at thirteen twenty-nine. None of them sent a distress call. |

**PAGES. The Pale.** _Kicker: The Bridge. 1341. Picture: Steadfast, the stars going out along one edge. Eyes: Okafor-Reyes._

> Wren had power for the telescope now, and she put its picture on the main screen. At first it showed only stars. Then a patch of them went out, and came back, and the patch beside it went out.
>
> Something was crossing in front of them. It gave off no heat, and radar did not come back from it. Wren measured it by its edges. It was twelve times the length of the _Ember_, and there were others behind it.
>
> \---
>
> Everyone there had seen the recordings from Calder. Okafor-Reyes said it aloud anyway, for the log. “It's the Pale.”
>
> “They are eighteen thousand kilometers out,” said Wren. “They will be at the Cradle in half an hour.”
>
> \---
>
> Sixty-one warships were already turning outward to meet them. At 1344 High Command, which ran the war from the planet below, sent the _Ember_ an order of her own. Okafor-Reyes read it to the end before she read any of it out.
>
> “We are to jump to Harrow at once, in our present condition,” she said. “We don't engage, and we don't wait for the yard crew.”
>
> \---
>
> She had forty thousand people in her holds and half of her guns. Nobody asked why the _Ember_ should be the one ship told to go.
>
> “The fleet will hold them for as long as it can,” Okafor-Reyes said. “The jump drive needs half an hour to charge, and it would tear the dock apart if we used it in here. I want us clear in ten minutes, Commander.”
>
> Behind her the status board showed two whole decks in red, open to the slip.

_Button: **We don't have half a hull**_

_(It leads straight on. Three RADIO lines over the start of the next scene:)_

| Who | Words |
| --- | --- |
| Okafor-Reyes | Then we leave with half. |
| Wren | The order has a second part, Commander. |
| Okafor-Reyes | The commander has heard the part that matters today. Stand by to cast off. |

> _For whoever builds it: this is the fair clue. Every word is true. Okafor-Reyes has read the second part and so has Wren, and neither goes on. Nobody remarks on it. All three lines must play, in this order, even if the player taps through._

---

## Step 2. Get us off this dock (ship battle one)

_The Ember's cutaway below, stars and slip above. Work lights swing. The clamps along her flank let go one at a time. The sixth does not._

**PAGES. Clamp six.** _Kicker: Engineering, port side. 1350. Eyes: Moreau._

> Eight steel clamps held the _Ember_ to the dock along her port side. They should have opened at a word from the yard, but the yard had no power now, and Moreau's people had been round with hand cranks. Seven had let go. Moreau stood in the open airlock with Rask's wrench in his hand and looked across four meters of vacuum at the last one. Its crank was on the far side.
>
> \---
>
> “I've got a torch here,” Rask said on the yard channel. “It'll take me two minutes. Tell your bridge to be ready.”
>
> “Cut it and jump across,” Moreau told him. “I'll keep the lock open.”
>
> “It wants cutting from behind.” On the dock a suited figure was already climbing down out of sight, to where there would be no way across once the ship had moved. A white light started up there. “Close your door, Dax. And look after that wrench.”

_Button: **Cast off**_

_The clamp parts. The ship tears free and everybody aboard staggers. In the Bridge a mug slides off a console._

| When | Kind | Words |
| --- | --- | --- |
| Ship free | RADIO, Slip Control | _Ember_, Slip Control. You are clear of nine. You're number one for departure, and there is nobody behind you. |
| +3 s | CAPTION | Okafor-Reyes's mug went off the edge of the console and broke in two on the deck. She moved the halves aside with her foot and did not look down again. |
| The cutter turns | RADIO, Wren | One contact has left the formation and is turning toward us. It's small. I make it twice our length. |

**CAPTION**, as it comes on: The jump drive was still charging. Until it was ready the _Ember_ could only take what the cutter gave her, and stay in one piece.

_One Pale cutter comes on. It makes no sound and has no lights. Its shots cannot be seen until they are close._

**HINT (goal):** Hold until the jump drive is ready
**HINT:** You do not have to destroy it.

### Lessons, in order

| Trigger | HINT | RADIO |
| --- | --- | --- |
| Start | Space pauses. You can give every order while paused. _(Phone: Tap Pause.)_ | Okafor-Reyes: It will reach us before the drive is ready. All hands to stations. |
| First enemy shot seen | The marked room will be hit. Move people out, or put Power into Flak to stop the shot. | Wren: Incoming. It will strike {room}. |
| Power panel | Tap a system to give it Power. Tap again to take it back. | Moreau: I can't feed every system at once, Commander. Tell me which. |
| Flak up | Flak stops one shot for each layer, then rebuilds. | |
| Deck guns ready | Pick a weapon, then an enemy room. It keeps firing until told otherwise. | Hale: Deck guns are manned and loaded. Give us a target. |
| First fire | Drag people into the burning room. | Wren: Fire in {room}. |
| Drive at a half | People on the Bridge speed the drive and help us dodge. | Okafor-Reyes: Keep the Bridge manned. The drive is steered from here. |

### What is seen and heard as it goes on

These run on the drive's progress, one at a time, and give way to barks.

| Drive | On screen | Kind | Words |
| --- | --- | --- | --- |
| 10% | _A tug pushes at the Ember's stern._ | CAPTION | A harbor tug had put its nose against the _Ember_'s stern and was pushing. Nobody had asked it to. |
| 25% | _The fleet passes overhead, outward, lights on._ | RADIO, Slip Control | Slip Control to all ships. Every lane is open. Go when you're ready. |
| 40% | _The slip lamps come back for a moment, then go out for good. The shift whistle blows._ | CAPTION | At 1400 the yard whistle blew for the change of shift. They heard it over Slip Control's open channel. Nobody had thought to turn it off. |
| 55% | _Far off, the lights of the fleet are fewer._ | RADIO, Wren | Sixty-one ships were answering on the fleet channel. I now have thirty-eight. |
| 70% | _The tug lets go and turns back._ | CAPTION | The tug pushed until it was down to the fuel it needed to get home. Then it flashed its lamps twice, dropped astern and turned back. |
| 85% | _The town lights on Steadfast go out from the coast inward._ | CAPTION | Below them it was evening on the southern continent. The towns were putting out their lights so as not to be seen, one after another, from the coast inward. |
| 90% | | RADIO, Slip Control | _Ember_, you're crossing my outer line. I should hand you over to Command here. I'll stay on with you instead. |
| 100% | _Everything holds still for a breath._ | RADIO, Okafor-Reyes | Drive is ready. Jump. |

_If the hull runs out before the drive is ready, the battle does not end. The cutter's last shot takes the lamps, and the drive catches._ **RADIO, Moreau:** Drive's caught, Commander! It won't hold. Go now!

_The jump: a hard white line, then nothing, with no sound at all for two seconds. Then breathing, and the pumps._

**PAGES. The jump.** _Kicker: Between stars. 1412. Picture: the dark, the ship's own lamps. Eyes: Okafor-Reyes._

> A jump drive took a ship from one star to the next through a dark with nothing in it. The stars went out of the forward screens, and the noise of the fight stopped with them. For a while there was only the sound of the pumps. Okafor-Reyes asked for damage reports, and they came in one deck at a time in very steady voices.
>
> “Nothing has followed us,” Wren said when the last was in.
>
> The crew spent the rest of the jump patching what they could reach.
>
> \---
>
> “I kept the channel to Slip Control open as long as I could, Commander. She was still talking when we jumped. She wanted to know whether we had got clear.”
>
> Okafor-Reyes picked up the two halves of her mug and stood holding them. “Did you tell her?”
>
> “I did. I don't believe we were still in range.”

_Button: **Carry on**_

---

## Step 3. Over Eden (ship battle two)

_The Ember opens this fight at 24 of 34 hull: what the crew could not patch in the jump._

**PAGES. Harrow.** _Kicker: Harrow IV, high approach. Picture: Eden, blue and green and enormous, with a gray scar down one side. Eyes: Takeda._

> Dr. Imani Takeda, who was chief of life sciences, had studied Harrow IV for six years, from the pictures that a few old probes had brought home. Most of them were blurred. When the _Ember_ came out of the jump, it filled the forward screens from edge to edge, blue and white and very green, with weather moving over it.
>
> She had meant to take readings. Instead she counted the rivers, and somewhere after thirty she found that half the Bridge was counting with her.
>
> \---
>
> People had begun to call it Eden before the ship was even finished. Down one side of it ran a long gray scar where nothing grew, and Takeda was reaching for the magnifier to look at that when a ring of light opened between the ship and the planet. It was as wide as a town, and it was turning to face them.
>
> \---
>
> There had never been a colony here, or a ship. Nobody was supposed to have built anything.
>
> “That's a machine,” said Moreau. “Who's been making machines out here?”
>
> “Battle stations,” said Okafor-Reyes. She had given the order before he finished asking.

_Button: **Battle stations**_

_Okafor-Reyes is not surprised. Takeda sees only that she was quick. Leave it at that._

**HINT (goal):** Break through the Vigil

### Lessons, in order

| Trigger | HINT | RADIO |
| --- | --- | --- |
| Lab staffed, or 10 s in | Tap an enemy room to see what it does. | Wren: It is an Aegis Vigil, a gun platform set to guard the planet. I have the name, Commander, and very little else. |
| Vigil's lance charging | Knock out a room and what it does stops. Aim at the lance. | Okafor-Reyes: That bright section is its lance. Put it out of action before it fires. |
| Swarm launched | The Kindlings keep the enemy's guns busy. Tap Launch. | Okafor-Reyes: It's launching small craft. Send the Kindlings, all sixteen. |
| Dawnbreaker lit | The Dawnbreaker goes through everything in a line. It needs a long charge, so feed it Power. | Moreau: That's the big gun, the Dawnbreaker, the whole length of the keel. She's never been fired, so keep people out of the prow. |

> _How Wren has the name: it is in the sealed orders. Moreau or Takeda may ask in a later act. Here nobody has time._

### The wing goes

_The hangar galleries, both flanks. Sixteen small ships in their cradles, numbers painted large on the nose._

**CAPTION 1:** The _Ember_ had been built as a flagship, and she carried her own escort so that nobody could catch her alone. It was sixteen small frigates, called Kindlings and known by their numbers. Their crews, three hundred to a ship, were some of the forty thousand. They had slept at their stations and been woken when the Pale were sighted.

**CAPTION 2:** K-03 was short of a turret gunner. Hale had come down to the hangar to post her Marines, and when she heard that she handed her clipboard to a corporal and went aboard.

**CAPTION 3:** “You're infantry,” Moreau said from the deck. “Then I'll sit still and shoot,” said Hale. He told her there was a bottle in it if she brought the ship back in one piece.

**RADIO, Hale:** K-03, clear and running.

_They leave in pairs. The numbers can be read as they go._

### The wing breaks

_This happens when the Dawnbreaker has fired, or when the Vigil is half beaten, or at three minutes, whichever is first. The Vigil's ring turns over and a swarm comes out of it. The fight's speed drops to half and the player keeps control._

| Beat | Who | RADIO |
| --- | --- | --- |
| Swarm out | Wren | New contacts from the Vigil. Nine hundred, and it is still launching. |
| First two hit | K-09 | K-09, we're hit. We still have the port engine. We can |
| | Wren | K-09 is off the air. |
| Falling, one after another | Wren | K-14 is going down. K-05. K-11. |
| | Okafor-Reyes | Recall them. |
| | Wren | I have, Commander. They're between us and the swarm. They say they are staying there. |
| K-03 hit | Hale | K-03, we've lost an engine. We're going to try for the gray ground, it looks flat. Tell Moreau he can keep the bottle. |
| Last | Wren | K-01 and K-02 are back aboard. The other fourteen are down. |

_Each number falls toward the planet as a spark and stays on the plot, dimmed, where it came down. The numbers read out are only names on the way down: the seed decides where each one lies, so no place is named except K-03's._

---

## Step 4. The hangar deck (ground battle)

**PAGES. The hangar.** _Kicker: Hangar deck, port gallery. Picture: K-01 and K-02 burned across the deck; a circle of light being cut in the outer door. Eyes: the corporal, Marine 1._

> Sixteen Kindlings had gone out and two had come back. K-01 and K-02 had been too badly hit to use their cradles and lay across the hangar deck where they had stopped, still smoking, with medics working between them. Three Marines were helping to lift a stretcher when the outer door began to glow.
>
> The glow became a line. It moved round in a circle about as wide as a truck.
>
> \---
>
> “Bridge, hangar,” said {marine1}. “Something's cutting through the outer door. I've got three rifles, and wounded who can't be moved.”
>
> Past the hangar there was nothing to stop a boarding party before the holds, and the sleepers. “Hold them at the door,” Okafor-Reyes answered. “The commander will direct you.”
>
> {marine1} still had Sergeant Hale's clipboard under one arm. {marine1} put it down on a crate, out of the way, and picked up a rifle.

_Buttons: **Fight it** · **Leave it to them** · **Skip**_

Marines: two riflemen and a heavy, with the names the game gives them. Enemies: Motes and Pickets. The names stand in for pronouns, so nobody's sex has to be known.

| Trigger | HINT | RADIO |
| --- | --- | --- |
| Start | Tap a soldier, then a tile. A soldier can move and shoot each turn. | Marine 1: In position, Commander. Ready when you are. |
| First move | Stop beside crates. The shield mark shows how much they cover. | |
| Enemy in view | Tap Shoot, then a marked enemy. The number is your chance to hit. | Marine 2: Contact, at the door. Small ones. |
| Second turn | Nobody to shoot? Overwatch fires at the first enemy that moves. | Marine 1: Covering the door. |
| Enemy behind cover | Go round the side. Cover only helps from the front. | |

**BARKS, the hangar**

| Trigger | Variants |
| --- | --- |
| Soldier hits | Target down. / Hit. / That's one. |
| Soldier misses | Missed. / No hit. / It moved on me. |
| Soldier hit | I'm hit. Still up. / Hit in the arm. I can shoot. |
| Soldier down | Man down by the crates! / I need a medic at the loader. |
| Mote bursts | They burst when they drop. Keep back from them. |
| Overwatch fires | Got it, coming through the door. / Movement. Firing. |
| One enemy left | One left, behind the loader. |

| Ending | Who | RADIO |
| --- | --- | --- |
| Won | Marine 1 | Bridge, hangar. Deck is clear. We're back on the stretchers. |
| Won, with injuries | Marine 1 | Bridge, hangar. Deck is clear. I have wounded of my own now. |
| All three down | Okafor-Reyes | Damage control to the hangar. Get those three out first. _(The crew push the boarders back out. The story goes on.)_ |
| Left to them | Okafor-Reyes | The hangar is clear, Commander. They held it. |

---

## Step 5. Three lances

_Back in the cutaway. Through the hull breach on the top deck you can see the Vigil's ring, close. Three red marks appear at the same moment on Hydroponics, the Reactor and Quarters._

**PAGES. Three lances.** _Kicker: The Bridge. Eyes: Okafor-Reyes._

> The way down to a safe orbit led past the Vigil, and the Vigil had finished turning. Three points along its ring were brighter than the rest. Those were its lances, beams that had already shown they could burn through a deck, and Wren drew a line from each of them to the ship.
>
> \---
>
> “It is on Hydroponics, the Reactor and Quarters, all three together,” she said. That was the ship's food, her power, and the only place where people could sleep. “It is only finding the range. It will be at full power in about a minute. The damage parties can seal one of those rooms before then. They can't reach two.”
>
> Nobody on the Bridge spoke. Okafor-Reyes had her hand on the intercom, and she was looking at you.

_Button: **Choose**_

**HINT (goal):** Save one room
**HINT:** Drag people into Hydroponics, the Reactor or Quarters. The other two will burn out.
_Second button after 10 s:_ **Let the Bridge choose**

| When | Who | RADIO |
| --- | --- | --- |
| 5 s without a choice | Okafor-Reyes | They need a room, Commander. |
| Chosen: Hydroponics | Takeda | Hydroponics, sealing now. Lift the lower trays first, they're the seedlings. |
| Chosen: Reactor | Moreau | We're in. Shutting the outer valves by hand. |
| Chosen: Quarters | Wren | They are waking the night shift. Everyone will be out in time. |
| Bridge chose | Okafor-Reyes | All parties to {room}. |

_The lances land. White, then the sound. Two rooms go dark._

---

## The first minutes in orbit

_The clock starts here. The ship climbs, listing. Eden fills the lower half of the screen, its night side: the canyon and the Vigil are behind the planet by now. The five lights are on the plot, not on the ground below._

**PAGES. First orbit.** _Kicker: High orbit over Eden. Eyes: Moreau. Before chapter one's card; skippable._

> They ran on past the Vigil and round the planet, until the curve of Eden stood between them and its light was gone. Wren had dropped a string of radio buoys behind the ship, so that she could still hear the side they had left. The deck had a list to it, four degrees, and Moreau left the straightening of it for tomorrow. He went up to the Bridge to report in person, because the intercom on his deck had melted.
>
> \---
>
> On the plot, five lights were blinking in one long canyon on that far side. They were distress beacons. “They have only just come down,” Wren was saying. “Those are five of our Kindlings, and one of them is K-03. The other nine I can't hear.”
>
> Takeda had come up behind him with soot to the elbows. “People are asking when we go back for the others,” she said. “At home, I mean. What should I tell them?”
>
> \---
>
> Okafor-Reyes took a moment over it. There was nothing to go back in, and by now there might be nothing to go back to. “Tell them we have fourteen ships' crews down there, Doctor,” she said, “and that we'll start with those.”
>
> The two halves of a mug were lying on her console. When Moreau went below again they were in his pocket, beside a wrench with RASK stamped in the handle.

_Button: **Begin**_

**Chapter 1, First Light** follows, in the words of `campaign.prologue.done` and `campaign.chapter.1.intro`.

---

## Barks for both ship battles

One at a time, at least four seconds apart, never the same one twice running, and never over a caption. They are calls on a working ship: what has happened, where, and what is needed. {room} is a room aboard, {name} a colonist, {target} an enemy room.

| Trigger | Who | Variants |
| --- | --- | --- |
| Casting off _(battle one)_ | Okafor-Reyes | All clamps clear. Take us out, dead slow. / Helm, bring us round. |
| Coming out of the jump _(battle two)_ | Wren | Jump complete. We are over Harrow IV. |
| Our shot hits | Hale _(battle one)_ | Hit on the {target}. / Good hit. Reloading. |
| | Okafor-Reyes | Hit. Keep firing. / Hit on the {target}. Again. |
| | Wren | Their {target} has stopped working. |
| Our shot misses | Hale _(battle one)_ | Missed. Correcting. / Wide. Coming back on. |
| | Okafor-Reyes | No hit. Fire again. |
| Enemy shot stopped by Flak | Wren | Flak stopped it. / Shot intercepted. |
| | Moreau | Flak held. Rebuilding the layer. |
| Hull hit | Wren | Hull hit at {room}. / {room} has been hit. |
| | Moreau | That one came through the plating at {room}. |
| | Okafor-Reyes | Damage report. / Seal it and carry on. |
| Fire | Wren | Fire in {room}. / Fire in {room}. There is nobody in there. _(only if empty)_ |
| | Hale _(battle one)_ | Fire party to {room}. |
| | Moreau | {room} is burning. I need hands. |
| Fire out | Wren | The fire in {room} is out. |
| | Hale _(battle one)_ | {room}, fire out. |
| Breach | Wren | {room} is open to space. Clear the compartment. |
| | Moreau | Breach in {room}. Send me a patching crew. |
| Someone down | Takeda | {name} is hurt. Bring them to the Medbay. |
| | Hale _(battle one)_ | {name} is down. I'm bringing them up. |
| | Wren | {name} is injured and conscious. |
| Flak gone | Moreau | Flak is down. Rebuilding. |
| | Wren | Flak is down. The next shot will reach us. |
| | Okafor-Reyes | Flak is down. All hands, brace. |
| Flak back | Moreau | Flak is up again. |
| Room wrecked | Wren | {room} is out of action. |
| | Moreau | {room} is out. I'll need people in there to mend it. |
| Power short | Moreau | No Power to spare, Commander. Take it from something else. |
| Drive spooling _(battle one)_ | Wren | Jump drive at {percent}. |
| | Moreau | Drive's at {percent} and steady. |
| Drive nearly ready _(battle one)_ | Okafor-Reyes | Nearly there. All hands, hold on to something. |
| Drive slowed _(battle one)_ | Wren | The drive has slowed. The Bridge is short of people. |
| Dawnbreaker charged _(battle two)_ | Moreau | Dawnbreaker is charged. |
| | Wren | The Dawnbreaker is ready to fire. |
| Dawnbreaker fired _(battle two)_ | Okafor-Reyes | Hit. Charge it again. |
| | Moreau | She held together. I'll need a while before she does it twice. |
| Kindlings out _(battle two)_ | Wren | All sixteen are away. |
| Winning | Okafor-Reyes | It's losing way. Keep at it. |
| | Wren | Its fire is slowing. |
| Losing | Okafor-Reyes | We can't take many more of those. |
| | Moreau | I'm running out of plating, Commander. |
| | Wren | Hull is at {percent}. I advise moving people to the middle decks. |
| Paused for a while | none | _Silence. A paused game does not talk._ |

Hale does not speak in battle two until she is in K-03: she is on her way down to the hangar.

## Endings of battle one, by how it went

One RADIO line over the jump, before the pages.

| How | Who | Words |
| --- | --- | --- |
| The cutter was destroyed | Hale | It's breaking up. It never once called for help. |
| Barely scratched | Moreau | No new damage, Commander. The old damage is all still here. |
| Badly hurt | Moreau | She'll jump. I can't promise the lights. |

## Notes for whoever builds it

- Hydroponics, the Reactor and Quarters exist by the end of step 1, so step 5 can always strike all three.
- The town lights, the tug, the whistle and Ines carry the fall of Steadfast. Please do not add an explosion or a caption that says what it means.
- A line left open (“We can”) is cut off by the next speaker. Show it without a full stop or dots.
- The PAGES are the story and the RADIO is the work. If something has to go for time, drop captions and barks before pages.
- Every scene can be skipped, and the HINTs alone teach the game.
- The fires in step 1 hurt nobody. The next two battles can injure and never kill.
- Steadfast had other people's names in it. If more voices are needed, use berth numbers and surnames, and let them talk about work.
