# The voice

How the people of _Ashes of Eden_ talk, and how the game tells what happens to them. It carries out part 4 of "M4k" in the [design bible](design-bible.md); where the two disagree, the bible wins. The new opening is written out in [prologue-script.md](prologue-script.md).

The owner's sample, which everything is measured against:

> The dockhands were still welding when the outer stations stopped answering. Okafor-Reyes tried the fleet channel twice. "Commander, get us off this dock." "We don't have half a hull." "Then we leave with half."

Three questions for any new line. Who is talking, and to whom? What are they in the middle of doing? What are they leaving out?

## Who speaks where

- A portrait on a card, an event or a log means **that person is saying the words**, to the commander. First person, no quotation marks, never their own name.
- An event's result belongs to the same person as the event, even when the choice went against them.
- Mission briefs are Wren's, though she is not drawn. So are the opening lines of calls from Eden.
- "Won" lines are read in the after-action report and later in the Codex. A plain narrator tells them. The two that are also Hale's cards (`campaign.site.pod.win`, `campaign.site.cinderfall.win`) are her words, in quotation marks.
- `campaign.hold.won` is said by both Okafor-Reyes and Wren. Keep it something either could say.
- Goals, costs, buttons, errors, report rows: plain instructions. No voice.

## The people

**Wren** is exact and dry. She answers the question that was asked, and you may notice the one that wasn't. She counts things when she is worried. She never lies: when she is hiding the sealed orders she says something true and stops. She says "Dr. Takeda", "Sergeant Hale" and "Okafor-Reyes".

- "It isn't on the list I gave you."
- "She doesn't like the food or the bunk, and she says I talk like a parking meter. I've looked up parking meters."
- "That's the word I've translated."

**Okafor-Reyes** gives short orders and offers no comfort. She is tired. She does not joke, though she can be funny by accident. Wren is "your AI" to her, and she keeps an eye on what the AI says. When she is hiding something she becomes polite.

- "Four minutes ten. Too slow."
- "It's a header, that's all. You don't need a copy."
- "They slept. I'll ask again next week."

**Takeda** talks fast, corrects herself halfway, and remembers "Commander" at the end or not at all. She gets excited about dirt. When she is frightened she says she has checked.

- "It's too fine. I mean, for ash. It's much too fine."
- "It's only mould. I checked. I checked twice."
- "Some of that ground would hold water! Sorry. Commander."

**Moreau** jokes when he is worried, calls machines "she" and swears mildly. He asks permission after he has started. If he is ever serious for a whole line, something is badly wrong.

- "It's only the spare coolant loop, Commander."
- "No screws in it. None!"
- "Takeda says I shot a birdwatcher."

**Hale** uses few words. She teases people she likes, asks after food, and changes the subject when it is about her. If she says she is fine, she is hurt.

- "You took your time."
- "That's all you get today."
- "Thanks. Pass the salt."

**Kel-Vas, the Archive and the old machines** are translated badly by Wren. Short clauses, farm words and counting words, no menace and no wisdom.

- "Quiet."
- "Row eleven, no, frost."
- "Put the rest where it is quiet."

**The Pale** say nothing, ever, and nobody quotes them.

**The narrator** (won lines, endings, places) is a plain voice standing in the room. It reports what people did and does not say what it meant.

## Threads

Small things that come back. Build on them before inventing new ones. Those marked * are new here; the bible does not have them.

- **Rask's wrench.\*** Rask, the yard foreman, lends Moreau a wrench and stays on the dock to cut the last clamp. Moreau keeps using it and still means to give it back. (Prologue; the Mote; the dampener.)
- **Okafor-Reyes's mug.\*** It breaks when the ship tears loose. Moreau mends it. Nobody is allowed to mention it. (Prologue; the first harvest.)
- **Three names.\*** Dace, Imrie and Tomlin, on the chain with Hale's own tags: the OAST squad she lost. She paints three extra pods. She does not know what K-16 was carrying and neither does the player until Act III.
- **The letter.\*** One of the unsent letters from Steadfast is Okafor-Reyes's. She has not read it out, whatever you chose. It is kept for her own story.
- **Nine seconds.\*** Kel-Vas's pulse lasted nine seconds and Wren gave one word of it. Moreau timed it. He has asked her about it more than once.
- **Wren and the orders.** She tells the commander that the lander is not on the list, that its log is damaged (some of it is), that she cannot open the courier case (she has not said whether she tried). Okafor-Reyes knows that Wren knows. Each of these is true, and each looks different after Act III. Never let either of them say what the orders are.
- **Takeda and the ash.** It is too fine; then the grey patch on a settler's arm; then she knows. She must not know before the end of Act II.
- **Takeda and Moreau** fight about whether to open things. They are friends. Each reports what the other said.
- **Hale and Wren.** Hale asks if Wren blinks. Wren is delighted to be teased and records it as a complaint.
- **Pots and kettles.** The first thing Wren finds working is a kettle; the convoy argues about a pot.

## Banned habits

| Habit | Before | After |
| --- | --- | --- |
| The tidy last sentence | She nods once. It is enough. | Thanks. Pass the salt. |
| Something is out there | The canyon is quiet, and it will not stay that way. | The base is up. Somebody has hung washing on it. |
| "Not X but Y" | It passed through Harrow, not beyond it. | It came through Harrow this time. |
| Lists of three | Calm, precise and loyal. | One of them, or none. |
| The colon before a reveal | I have the exact figure: too high. | I've got the exact cost written down. |
| Abstract nouns at work | Trust grows. Morale lifts. | They sang. God, they were awful. |
| Explaining the feeling | It is oddly peaceful. | I stood there an hour. I had work to do. |
| A speaker in the third person (beside Wren's picture) | Wren files it and says nothing more. | Filed. Thank you for not asking me to guess. |
| Everybody witty | Four jokes on one screen. | Let one person be funny and one be flat. |
| Everybody in fragments | Ash. Silence. Then the guns. | A whole sentence with a verb in it. |

Also: no dashes as drama, no "somehow", no rhetorical questions from the narrator, no speeches. Contractions are normal in speech. If a line would look good on a poster, cut it.

Read each act aloud in the order a player meets it. If two lines in a row have the same shape, change one. A flat sentence is a good sentence.

## Size

Cards are small, and most people read them on a phone. A line replaces a line of the same length. A chapter card holds the last chapter's outro and this one's intro in about 300 characters together; an event about 110; a result about 80. Use “ ” and ’ in story text. A literal `'{` breaks the message format.
