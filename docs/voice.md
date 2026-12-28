# The voice

How _Ashes of Eden_ is told. This carries out part 4 of "M4k" in the [design bible](design-bible.md), the second direction; where the two disagree, the bible wins. The new opening is written out in [prologue-script.md](prologue-script.md). The rules a machine can check are in `tests/story/voice.test.ts`.

The story is told as narrated military science fiction: a clear voice that stays close to one person at a time, says where they are and what has just changed, and follows them while they deal with it. The measure is the scene in the bible, on the _Ember_'s Bridge, when the outer stations stop answering. We take a manner of telling from the novels we admire. We take no names, places, machines, events or sentences from them.

The first rewrite gave everybody something to say and left out the telling. Lines stood alone, each was a little joke or a little shock, and nothing carried the reader from one to the next. Most of what follows is the cure for that.

## Before writing a passage

1. **Whose eyes?** Choose one person who is in the room. Write only what they could see, hear, measure or already know.
2. **What are they doing when it starts?** Reading a report, sealing a cradle, counting rounds. Start there.
3. **What has just changed, and what will happen if nobody acts?** Say how long is left if anyone knows.
4. **What does the player do next?** The last paragraph should leave them facing it. The goal line under it says it plainly, so the prose need not.
5. **What did the player see before this?** Read the text that comes before and the button they pressed. Join on to it.

## Narration

- Past tense, close third person. Full sentences, each growing out of the last. A short sentence is for the moment that needs one, and there is seldom more than one such moment on a page.
- Vary how sentences open. Three in a row that start with a name or a pronoun read like a list.
- Dialogue sits inside the narration, in “ ” and ’, and it is clear who is speaking. “Said” is nearly always the right verb.
- Exact and physical: times on the twenty-four hour clock, headings, numbers of people, what a tool weighs, what a hull sounds like. Do not state a distance in kilometres between places on the map, because the map is different in every campaign.
- The commander is “you” in narration, once or twice in a scene and often not at all. In speech it is “Commander”. Okafor-Reyes is always her surname, so that two commanders are never confused.
- Fear shows in what people do with their hands. The narrator does not explain feelings and does not say what an event means.
- Loss is reported simply, by name and number, and people go on with the job.
- Humour is dry and rare: about once in a chapter, and mostly Moreau's or Hale's. Nobody is funny in a disaster.
- End on something done, seen or said that leads on. If the last line would look good on a poster, cut it and see whether the one before it was the end.

## The reader knows nothing

Write for somebody who opened the game a minute ago.

- The first time a place, a person, a machine, a rank or a word of ours matters, say in plain words what it is and why it matters to the people in the scene. A clause is usually enough: “Moreau, the chief engineer”, “a Skiff, one of the flying transports of the Aegis”.
- Whatever a screen shows, say what it stands for.
- When a plan, a deadline or a mood changes, the reason is on the page: what somebody saw, what they made of it, and what happens if they are wrong.
- Texts that can come in any order (events, calls, logs, the Codex) carry their own reminder. Chapter cards may lean on the chapter before.
- No lecture. Context comes through what somebody in the scene notices, needs or fears, and never twice in neighbouring texts.
- At the end ask of every scene: who are these people, where are they, what is that thing, why now, and why does it matter?

**It has to be true in its own world.** Every distance, time, number and inference follows [story-facts.md](story-facts.md), where the sums are. Ask of each claim: could that happen in that time, at that distance? How do they know, and how long did the signal take? Why did nobody see it or stop it? Is the cause big enough? Change the event before adding an excuse. Keep the sums off the page unless somebody in the scene would do them.

## Viewpoint, by kind of text

| Text | How it is told |
| --- | --- |
| Act and chapter openings, set pieces, endings | A scene, with one person's eyes. Usually Okafor-Reyes on the Bridge; Takeda, Moreau or Hale when the work is theirs |
| Event and its result (a portrait beside it) | A scene with that person in it, by name. The result carries straight on from the choice |
| Mission brief | The duty officer's brief: present tense, what is there, what holds it, what the squad is to do. No portrait and no “I” |
| Won mission | The squad's side of it, past tense, narrated. Read in the after-action report and again in the Codex |
| Call from Eden | Whoever has the news: Wren reporting, the caller over a bad line, a scout, a sentry, the shuttle pilot, the officer of the watch, one of the officers. Present tense, and the speaker is named or plain from the words. Each archetype has three, from three different people. Say what is wanted and why now; the card gives the place. A trap may be waiting at any call, so a voice may be frightened but never promises that the way is clear |
| Wren's log | Wren, first person, written as a log entry at the end of a watch. Only the lander, the word, the wreck and the sweep end on something held back; the rest end on a fact, a mistake of hers, a question, or stop |
| Codex: people | A UTSC service record, third person, with one line somebody ought not to have typed in it |
| Codex: places | A survey note |
| Archive fragment | The record itself, then what Wren makes of it |
| Research advice | One spoken sentence from the officer, with their name in front of it |
| Fight barks, radio | Spoken, short, clear to a stranger who has just switched the radio on |
| Goals, hints, costs, buttons, errors, reports, tooltips | Plain instructions. No voice at all |

**Wren's thoughts are closed.** No scene is told from inside Wren except her own logs, and there she writes what is true and leaves things out. When the sealed orders are in the room, nobody's thoughts about them are given: Okafor-Reyes is then seen from outside, through what she does. That keeps every hint fair on a second reading.

**The speaker's name over a card.** A card with narration on it shows the place instead of a name (`place` in the card's data). A name goes over the words only when that person is speaking all of them.

## The people

Professional first, personality second. On duty they report, ask, decide and acknowledge, in that order, and they use ranks and surnames. What makes them themselves is what they notice and what they do afterwards.

**Wren**, the ship's AI, reports exactly: the reading, how sure she is, and what she recommends. She says “Dr. Takeda”, “Mr. Moreau”, “Sergeant Hale” and “Commander Okafor-Reyes”. She never lies. When she is hiding the sealed orders she says something true and stops, and the person listening may or may not notice. She counts things when she is worried.

- “Outer Five was due two minutes later, and it has missed its own.”
- “I have the name, Commander. I have very little else.”

**Okafor-Reyes**, executive officer, gives orders in whole sentences and never raises her voice. She has already thought about the worst case and has it written down. She does not joke. She corrects herself in front of the crew if she was wrong. When she is hiding something she becomes courteous. To her, Wren is “the AI”.

- “Four minutes and ten seconds. We will do it again on Thursday.”
- “It's a header and nothing more, Commander. There's no need for a copy.”

**Takeda**, chief of life sciences, is careful with evidence and careless about everything else: meals, rank, the time. She says what she has measured before what she thinks. When she is excited she forgets to say “Commander”; when she is frightened she repeats the test.

- “I ran it three times. It gives the same answer.”

**Moreau**, chief engineer, talks to machinery and to officers in the same tone. He gives an honest estimate and then asks for an hour more. His jokes come after the repair, and he has none when people are hurt.

- “She'll take the load, Commander. I wouldn't ask her twice.”

**Hale**, sergeant of Marines, looks after people without discussing it: who has eaten, who is limping, whose hands are shaking. On the radio she gives her callsign, her position and her numbers. She changes the subject when it is about her.

- “K-03, Hale. Everybody who can walk is carrying somebody who can't.”

**Rask**, foreman of slip nine, and **Slip Control** (Ines) are heard only in the opening. Both are good at their jobs and go on doing them.

**The Archive** and **Kel-Vas** come to us through Wren's translation: farm words and counting words, in plain sentences with gaps where she is unsure. No menace, no wisdom.

**The Pale** say nothing, ever, and nobody claims to know what they want.

## Threads

Small things that come back. Build on them before inventing new ones. Those marked * are ours and not in the bible.

- **Rask's wrench.\*** Rask lends Moreau a wrench and stays on the dock to cut the last clamp. Moreau goes on using it and still means to give it back. (Prologue; the Mote; the dampener.)
- **Okafor-Reyes's mug.\*** It breaks when the ship tears loose. Moreau mends it. (Prologue; first orbit; the first harvest.)
- **Three names.\*** Dace, Imrie and Tomlin, on the chain with Hale's own tags: the OAST squad she lost. She paints three extra pods. She does not know what K-16 was carrying and neither does the player until Act III.
- **The letter.\*** One of the unsent letters from Steadfast is Okafor-Reyes's. She has not read it out, whatever you chose. It is kept for her own story.
- **Nine seconds.\*** Kel-Vas's pulse lasted nine seconds and Wren gave one word of it. Moreau timed it. He has asked her about it more than once. What it was is for Act III, and is in [story-facts.md](story-facts.md).
- **Wren and the orders.** The order came in two parts. She knew the word Aegis when nobody else did; the lander was not on the list she gave; its log is damaged, and some of it is; the courier case was addressed to this ship before the launch. Each is true, and each looks different after Act III. Neither she nor Okafor-Reyes ever says what the orders are.
- **Takeda and the ash.** The grains are too even; then the grey patch on a settler's arm; then she knows. She must not know before the end of Act II.
- **Takeda and Moreau** argue about whether to open things. They are friends, and eat together.
- **The tug and the town lights.\*** What the crew remember of Steadfast: a harbour tug that pushed them out unasked, and the towns putting out their lights so as not to be seen.
- **Pots and kettles.\*** The first thing Wren finds working is a kettle; the convoy argues over a cooking pot.

## Where each thing is explained

The opening is not in the game yet, so Act I explains again, in a clause, what a player of the finished game will already know.

| Name or thing | In the opening | In the campaign |
| --- | --- | --- |
| Steadfast, the Cradle, the Corps (UTSC) | The Last Burn | Chapter 1's card (Steadfast only); Codex, the Ember |
| The Pale | The Last Burn | Chapter 1's card; Act II's opening says how they search |
| The sleepers, or colonists | The Last Burn | Chapter 1's card |
| Harrow IV, called Eden | The Last Burn; Harrow | Chapter 1's card |
| Okafor-Reyes, executive officer | The Last Burn | Chapter 1's card |
| Wren, the ship's AI | Outer Four | Chapter 1's card; “A pulse in the canyon” |
| Moreau, chief engineer | 1a, first caption | Chapter 1's card; “Moreau's still” |
| Hale, sergeant of Marines | 1c, the fire | “The wreck of K-03”; Hale's card |
| Takeda, chief of life sciences | Harrow | “Ash samples”; chapter 4's card |
| The plot, the Outers, Calder | Outer Four | Act II opens on the same map table, not called the plot |
| High Command | The Pale | “A tone on the old band”; Codex, Okafor-Reyes |
| The jump | The Pale; The jump | Not needed later |
| The Vigil | Step 3, lesson 1 | Chapter 1's card, page 1; chapter 2's card; “The canyon Uplink” |
| The Dawnbreaker | Step 3, lesson 4 | Not named in Acts I and II; until the new opening is in the game, the fleet exercise says what it is |
| The Kindlings and their numbers | The wing goes | Chapter 2's card, page 1; chapter 5's card |
| The Aegis |  | Chapter 1's card, page 3 |
| Ashfall Canyon, the Landfall Base |  | Chapter 1's card |
| Motes, Pickets |  | Brief: the wreck of K-03; “A downed Mote”; the first log at the base |
| Cold sleep, Cryo | The Last Burn | “A cradle alarm”; chapter 4's card |
| Alloys |  | Chapter 1's card, in a clause; chapter 3's card |
| Marines | 1c, the fire | Won mission: the wreck of K-03; “Hale's tags” |
| Salvage Bay, Lab, Mine |  | Chapter 3's card says what each is for |
| A lander |  | Chapter 3's card |
| Sentinels, Lancers |  | Brief: the wrecked lander; again in the Sentinel line |
| Kel-Vas |  | The canyon mouth's card |
| A sweep, the Signature |  | Act II's opening; again in “An echo of the sweep” and the sweep's card |
| Silverrun Basin, the Precursors, the dampener |  | Chapter 5's card; again in its brief |
| Stalker |  | Brief: the basin dampener; again in each later brief |
| The Glass Flats, a whisper probe, a Skiff |  | Chapter 6's card |
| A Foundry, the Uplink, Cinders, the Drop Bay |  | Chapter 7's card; again in its briefs |
| The Precursor record |  | Chapter 9's card; Archive fragment 1 |
| The Plough, a Breaker |  | The Plough's card; again in its brief |

## Before and after

**An event.** Before, a line and a joke:

> The burnt sugar smell? That'd be the still. It's only the spare coolant loop, Commander.

After, a scene with him in it:

> The smell of burnt sugar led to a locked pump room on deck five. Moreau opened it before anyone could knock. Behind him, a length of spare coolant pipe had been bent into a very tidy still. “It isn't on the maintenance schedule,” he admitted. “I was going to mention it.”

**A brief.** Before: “Sentinels and Lancers, right across the throat of the canyon.”

After:

> The canyon narrows to four hundred metres here, and a line of Sentinels stands across it with Lancers on the ledges behind. They have not moved in two days. Nothing larger than a drone gets past them, so the squad will have to go through.

**A result.** Before: “They slept. I'll ask again next week.”

After:

> She put the stopwatch back in her pocket. “Next week, then,” she said, and she wrote the new date on the duty board before she went off watch.

**A bark.** Before: “Flak's gone. We're in our underwear up here.”

After: “Flak is down. Rebuilding.”

## Cut on sight

| Habit | Why |
| --- | --- |
| A tidy closing maxim | The reader has already understood |
| “Not X but Y” | Say what it is |
| Lists of three | Two things, or the one that matters |
| A colon before a reveal | Use a sentence |
| Strings of fragments, or four short sentences in a row | Join them with what caused what |
| A dash for drama; dots for suspense | A full stop does it |
| “Somehow”, “something out there”, “it was as if” | Say what was seen |
| Everybody witty | One dry line a chapter |
| Abstract nouns at work (“hope rose”) | Say what somebody did |
| A speaker naming themselves | Rewrite as narration, or as speech |

Contractions are normal in speech and rare in narration. A plain sentence is a good sentence.

**Across a set.** Events, results, calls and logs are read one after another, so read them that way. If three in a row have the same shape (a problem, a dry line, somebody quietly doing something with an object), change one: begin in the middle of the trouble, let it go badly, say the result bluntly.

**Spelling is American** in everything the player reads, narration included: gray, color, armor, meter, mold, toward. `tests/story/spelling.test.ts` holds the list. A British turn of phrase in somebody's mouth is fine. The Plough is a name and keeps its spelling.

## Size

In words. A blank line in the text (`\n\n`) starts a paragraph and `\n---\n` starts a new page. A page is about 75 words and never more than 90, so that it fits a phone; the card cuts a longer one by itself, but it cuts better where the writer chose.

| Text | Words | Pages |
| --- | --- | --- |
| Act opening, chapter opening (the last chapter's end and the new one together), set piece, ending | 120 to 260 | up to 4 |
| A moment's card (Hale aboard, the boarders, the probe, the sweep, the Plough) | 60 to 150 | up to 3 |
| Mission brief, won mission | 40 to 90 | 1 |
| Event | 40 to 80 | 1 |
| Event result | 20 to 50 | 1 |
| Wren's log | 50 to 110 | 1 |
| Codex person or place | 35 to 85 | 1 |
| Call from Eden | 20 to 40 | 1 |
| Caption over a running game | up to 40 | |
| Bark | up to 14 | |

Keep every `{placeholder}`. A literal `'{` breaks the message format, so use ’ for an apostrophe in story text. If a mission has rules to explain, they go in a note of their own (`campaign.convoy.rules`), never inside the scene.
