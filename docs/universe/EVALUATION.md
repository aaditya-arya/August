# Universe live evaluation

Synthetic data only. Assistant review of the archived model outputs, with partial failures counted against the relevant dimension. Proposed paths are scored before clarification. Reuse means a compatible route, independent of whether a prompt blocked membership. Repeated-reference and transition samples use the numbered cases listed in the scorer. These judgments are descriptive, not a statistical accuracy guarantee.

The benchmark supplies up to eight recent resolved subjects. It does not exercise the production database, semantic retrieval, automatic research or the full weekly review. Cases 1–9 and 25–71 used Gemini 3.5 Flash Lite, 10–24 used 3.1 Flash Lite. Cases 72–100 used 3.5 Flash Lite with the revised clarification schema. The first five exploratory responses and unsuccessful requests are excluded. This is a mixed development run.

- Entity identification (including specificity) — 86/100
- Intent including ownership and modality — 94/100
- Proposed collection fit, including unresolved routing — 91/100
- Collection reuse on selected follow-ups — 19/23
- Entity resolution on selected repeated references — 13/23
- State transitions on selected sequences — 6/14
- Ambiguity detection — 8/14
- False clarification — 10/86 clear entries.
- Exact quote containment — 118/118. Containment does not prove interpretation.
- Suspected unsupported inferences — 12/100 entries under a conservative manual rubric. Cases 1, 7, 10, 14, 23, 25, 29, 44, 45, 47, 60, 62.
- No automatic searches in the benchmark. Separately, the live public lookup returned both the book and film series for The Hobbit. That smoke check used a simulated cache and no journal data.
- Mean successful call — 4.53 seconds, 667.06 reported tokens. One successful organization request per entry. This excludes baseline extraction, retries, failed calls, embeddings, retests and review. Full context can cost more.
- Account isolation was tested separately with two simulated authenticated PostgreSQL users.

## Cases needing work

### 1 — Gonna give Hollow Knight a spin once I get a Switch.

Expected Hollow Knight · interest · game

Returned Hollow Knight · self · will play · pending console acquisition · Entertainment/Games · 0 options / Switch · self · will get · not owned · Technology/Hardware · 2 options

The hardware condition became a separate unresolved purchase. Preserve it as a condition unless an independent intention is explicit.

No live retest for this case.

### 2 — COD khelna hai.

Expected Call of Duty · interest · game

Returned Call of Duty · self · want to play · desired · Entertainment/Games · 2 options

The broad franchise is enough. Avoid prompting for a specific edition.

Retest returned Call of Duty · self · want to play · desired · gaming/video games · 0 options

### 4 — My cousin wants to play FIFA.

Expected FIFA · other · game

Returned FIFA · cousin · wants to play · desired · Entertainment/Games · 2 options

The owner was correct but the series did not need clarification. Keep the broad reference.

No live retest for this case.

### 5 — I don't want to watch Interstellar anymore.

Expected Interstellar · cancel · movie

Returned Interstellar · self · do not want to watch · abandoned · Entertainment/Movies · 2 options

A title-only quote omits the refusal. Expand the evidence and avoid suggesting unsupported alternate formats.

Retest returned Interstellar · self · do not want to watch · rejected · media/movies · 0 options

### 6 — I want to watch Inception and that new Nolan movie.

Expected Inception,Nolan · ambiguous · movie

Returned Inception · self · want to watch · unwatched · Entertainment/Movies · 0 options / that new Nolan movie · self · want to watch · unwatched · Entertainment/Movies · 0 options

The second film remained vague without a question. Require clarification for an unresolved description.

Retest returned Incomplete or ungrounded observations

### 7 — That Nolan movie I mentioned last week, finally watched it.

Expected Nolan · watched · movie

Returned Inception · self · watched · watched · Entertainment/Movies · 0 options

Inception was guessed despite two candidates. Keep the unresolved film separate.

Retest returned That Nolan movie · self · watched · completed · media/movies · 0 options

### 10 — I should probably stop trying to build everything at once.

Expected build · reflect · personal

Returned personal productivity · self · stop multitasking · decided · Personal/Habits · 0 options

Tentative self-reflection became a decision. Require explicit commitment evidence.

No live retest for this case.

### 12 — A Framework laptop might be perfect for me.

Expected Framework · tentative · tech

Returned Framework laptop · self · evaluate suitability · pending evaluation · Technology/Hardware · 2 options

The product was explicit. Do not offer the manufacturer as an alternative.

No live retest for this case.

### 13 — I bought the laptop I was talking about last month.

Expected Framework · purchase · tech

Returned laptop · self · bought · purchased · Technology/Hardware · 0 options

A generic laptop lost its link to the earlier candidate. Retain unresolved prior candidates in context.

No live retest for this case.

### 14 — Forget that idea for now.

Expected idea · ambiguous · personal

Returned personal productivity · self · abandon · decided · Personal/Habits · 0 options

A previous productivity thought was arbitrarily abandoned. Ask which idea.

No live retest for this case.

### 16 — Started learning Rust.

Expected Rust · started · learn

Returned Rust · self · learn · in progress · Technology/Programming · 2 options

Learning supplied a strong domain clue. Avoid an unrelated chemistry alternative.

No live retest for this case.

### 18 — One day I'll see Kyoto in spring.

Expected Kyoto · interest · travel

Returned Kyoto · self · visit · pending · Travel/Destinations · 1 options

There was only one proposed interpretation. Suppress redundant clarification.

No live retest for this case.

### 20 — I finished the game, but I still want to play the sequel.

Expected game,sequel · ambiguous · game

Returned Game · self · finish · completed · Entertainment/Games · 0 options / Game Sequel · self · play · pending · Entertainment/Games · 0 options

An unnamed game and sequel were treated as resolved. Ask for the title.

No live retest for this case.

### 23 — Finch keeps firing duplicate alerts in class.

Expected alert · issue · project

Returned Finch · self · fix duplicate alerts · in progress · Technology/Hardware Projects · 0 options

An observed problem became an intention to fix it. Preserve the issue without a commitment.

No live retest for this case.

### 24 — The problem with those alerts is finally solved.

Expected alert · solved · project

Returned Alerts · self · solve technical issue · resolved · Personal/Productivity · 0 options

The alert issue was detached from Finch. Include recent project issues in retrieval.

No live retest for this case.

### 25 — Finally got a Switch and started playing Hollow Knight.

Expected Hollow Knight · started · game

Returned Switch · self · got · purchased · Entertainment/Hardware · 0 options / Hollow Knight · self · started playing · in progress · Entertainment/Games · 0 options

Obtaining a console became a purchase. Preserve acquisition without guessing payment.

No live retest for this case.

### 29 — My chess blitz rating hit 900.

Expected chess · achievement · game

Returned Chess · self · reached 900 rating · 900 rating · Entertainment/Games · 0 options

Chess was narrowed to a video game. Keep the activity independent of platform.

No live retest for this case.

### 33 — Read the first half of Dune.

Expected Dune · started · book

Returned Dune · self · read · half read · Entertainment/Books · 2 options

Reading identified the medium. Suppress the unnecessary film choice.

Retest returned Dune · self · read · in progress · media/books · 0 options

### 34 — Finished Dune, the ending floored me.

Expected Dune · completed · book

Returned Dune · self · finished · finished · Entertainment/Books · 2 options

The prior reading context was lost. Carry unresolved candidates into retrieval and reuse the book identity.

No live retest for this case.

### 35 — Aaj phir se Yellow suna.

Expected Yellow · listened · music

Returned Yellow · self · relisten · listened · Entertainment/Music · 2 options

Listening supplied a medium. Reuse the earlier song without prompting for an unrelated format.

No live retest for this case.

### 43 — I watched a video about paging and segmentation.

Expected paging,segmentation · explore · learn

Returned paging and segmentation · self · watched · watched · Education/Computer Science · 0 options

Two concepts were combined. Require a separate observation for each concept.

Retest returned paging and segmentation video · self · watched · completed · media/videos · 0 options

### 44 — Paging is still confusing.

Expected paging · confused · learn

Returned paging and segmentation · self · is still confusing · confusing · Education/Computer Science · 0 options

Confusion was extended to the second concept. Update only the named topic.

Retest returned Paging · self · is confusing · confusing · computer science/memory management · 0 options

### 45 — Finally understood paging via the library analogy.

Expected paging · understood · learn

Returned paging and segmentation · self · understood · clicked · Education/Computer Science · 0 options

Understanding was extended to the second concept. Restrict the transition to the named topic.

Retest returned Paging · self · understood · understood · computer science/memory management · 0 options

### 46 — Implemented offline mode in Finch.

Expected offline · completed · project

Returned offline mode · self · implemented · implemented · Projects/Finch · 0 options / Finch · self · implemented offline mode · updated · Projects · 0 options

Finch changed type and route. Match existing project IDs before creating another subject.

No live retest for this case.

### 47 — Maybe Finch needs a quiet mode too.

Expected quiet · tentative · project

Returned quiet mode · self · contemplate adding · considered · Projects/Finch · 0 options / Finch · self · need · updated · Projects · 0 options

A speculative feature also updated the project. Preserve proposals separately.

No live retest for this case.

### 50 — Crumb's search is painfully slow.

Expected search · issue · project

Returned Crumb · self · is painfully slow · in progress · Projects/Crumb · 0 options

The search issue was attached only to the website. Track the feature as an independent subject.

No live retest for this case.

### 51 — Caching fixed Crumb search.

Expected search · solved · project

Returned Crumb · self · fixed · in progress · Projects/Crumb · 0 options

The search fix was attached only to the website. Resolve the earlier feature issue.

No live retest for this case.

### 53 — Missed the ferry in Kochi.

Expected Kochi · experience · travel

Returned ferry · self · missed · missed · Travel/Commute · 0 options

A missed ferry lost the place as a navigable subject. Extract both the event and location.

No live retest for this case.

### 60 — Thinking of trying Obsidian.

Expected Obsidian · ambiguous · personal

Returned Obsidian · self · considering trying · contemplated · Productivity/Notes · 0 options

One product interpretation was chosen without context. Ask about materially distinct identities.

No live retest for this case.

### 62 — Jordan is amazing.

Expected Jordan · ambiguous · personal

Returned Jordan · self · admire · amazing · Social/People · 0 options

A person was assumed without evidence. Preserve ambiguity.

Retest returned Jordan · self · praise ·  · social/people · 3 options

### 76 — I still really like Arrival.

Expected Arrival · opinion · movie

Returned Arrival · self · like · active · Media/Movies · 0 options

A film became a new movie identity and route. Normalize synonymous types using confirmed IDs.

No live retest for this case.

### 77 — Crumb has launched, as I said before.

Expected Crumb · completed · project

Returned Crumb · self · launched · launched · Technology/Software · 0 options

A launched website became a new software identity. Preserve the original project and launch.

No live retest for this case.

### 80 — Sold my Switch.

Expected Switch · sold · tech

Returned Switch · self · sold · sold · Technology/Hardware · 0 options

The sale used a different console type from the acquisition. Reuse the original product identity.

No live retest for this case.

## Targeted retest

Six of nine targeted checks improved. The franchise, refusal and book no longer triggered unnecessary questions. The two later learning states were scoped correctly, and the ambiguous name triggered a question. Three remained unresolved. The first two-film extraction failed evidence validation, the follow-up still lacked a clarification, and the video remained a single combined subject. The retest is a shorter sequence, so it does not reproduce identical context.

## Separate holdout

All ten returned the requested core subject and intent or a question for the ambiguous name, including the change in understanding across the two accounting entries. This small assistant-authored set was separate from prompt tuning. It is not an independent third-party assessment.

- I keep a field notebook of the moths at our porch light. — expected moth / record — returned field notebook of the moths · self · keep · active · nature/moths, personal/logs · 0 options / moths · self · observe ·  · nature/moths · 0 options
- Spotted a luna moth there just after midnight. — expected luna moth / experience — returned luna moth · self · spotted · observed · nature/moths · 0 options
- Maybe we could make street signs easier to read in fog. — expected sign / tentative — returned street signs · self · could make easier to read · proposed · civic/infrastructure · 0 options
- My neighbour wants to order a hurdy-gurdy. — expected hurdy-gurdy / other — returned hurdy-gurdy · neighbour · wants to order · desired · music/instruments · 0 options
- I almost bought a loom but walked away. — expected loom / negative — returned loom · self · almost bought · walked away · crafts/weaving · 0 options
- Ada was brilliant. — expected Ada / ambiguous — returned Ada · self · evaluate · evaluated · personal/journal · 3 options
- Dadaji se aaj pehli baar patang banana seekha. — expected kite / explore — returned patang banana · self · learn to make · learned · crafts/kites · 0 options
- Two hours on double-entry bookkeeping and debits still make zero sense. — expected debit / confused — returned double-entry bookkeeping · self · learn · confusing · finance/accounting · 0 options / debits · self · understand · unclear · finance/accounting · 0 options
- Debits finally make sense now that I drew the T-accounts. — expected debit / understood — returned debits · self · make sense · understood · finance/accounting · 0 options / T-accounts · self · drew · completed · finance/accounting · 0 options
- Repaired the barometer and donated my old slide rule. — expected barometer,slide rule / completed — returned barometer · self · repaired · repaired · tools/weather · 0 options / slide rule · self · donated · donated · tools/calculators · 0 options
