# Spy around the world: plan

Goal: make the game more fun, and give people a reason to come back tomorrow.

Today every city plays the same way, and there are about 25 seconds between the spy's actions with little to do.
Steps 1 and 2 fix that. Steps 3 to 6 bring players back and bring new ones.

| Step | What | Why | Size | Status |
|---|---|---|---|---|
| 0 | Go online and watch people play | Learn what really bores or confuses them | small | upload is automatic once the hosting secrets are set |
| 1 | City surprises | Every city feels new | large | Venice, London and Vienna are ready. Five cities to go |
| 2 | Silly tourists and a speed bonus | No more dull waiting | medium | |
| 3 | Mission of the day | A reason to come back every day | large | |
| 4 | Challenge a friend | New players for free | medium | |
| 5 | Souvenir album | Something to collect | medium | |
| 6 | Don Mustachio comes alive | More laughs | small | |
| 7 | Istanbul, Cairo, Petra | More to discover | large | |

After each step: test, make a new ZIP, put it online, and play it for a few days before starting the next step.

## Always true

- Nothing from Among Us: no hidden traitor between players, no discussion, no voting.
- Made for phones first, easy to understand at 13 and at 99. Macedonian first, with English.
- No numbers above people's heads.
- The message about what the spy did stays on the screen until his next action.
- The server decides everything that gives points. The phone never knows who the spy is.
- Surprises may make a round harder, never unfair: a good detective can always win.

## Step 0: go online and watch

- [ ] Upload `spy-game.zip`, open `check.php`, then delete it
- [ ] Play on a real Android phone and a real iPhone: sound, sharing, login, forgotten password
- [ ] Let 3 to 5 people of different ages play while you watch and do not help. Write down where they stop, ask or yawn
- [ ] Add a short privacy page, because the game stores names and emails
- [ ] Count rounds per day and per city, without names, so we can see what people play

## Step 1: city surprises

Once in every round something happens that belongs to the city. It lasts a few seconds. Rome has none, because people
learn the game there.

| City | Surprise | What it does |
|---|---|---|
| Rome | none | The place to learn |
| Venice | Fog drifts in from the sea | Covers part of the square |
| Paris | The lights go out | Only people near the lamps can be seen |
| London | Rain, and umbrellas open | Umbrellas hide the faces |
| Amsterdam | Bicycles ride through | People jump aside to another spot |
| Berlin | The World Clock goes wrong | Everybody walks three steps backwards |
| Prague | The Golem goes for a walk | He blocks the way and people walk around him |
| Vienna | A waltz starts | Pairs dance and swap places |
| Athens | It gets very hot | Everybody puts on the same sun hat |

Rules for every surprise:

- The spy does no secret job during a surprise, so nobody can miss one.
- A short message tells what is going on, as a speech bubble or banner. It does not replace the spy's message.
- Shorter on Easy, longer on Hard.
- No quick flashing. With "reduce motion" switched on, the surprise appears without movement.
- Playing as the spy has the same surprises, and they help the spy hide.

Work:

- [ ] `app/Crowd.php`: plan when the surprise starts and ends, and move the people in Amsterdam, Berlin, Prague and Vienna
- [ ] `assets/game.js`, `assets/stages.js`, `style.css`: draw the nine cities' surprises
- [ ] `assets/words.js`: one funny sentence for each, in both languages
- [ ] The mission screen hints at it: "Careful, fog is coming!"
- [ ] `tests/crowd.php`: no job during a surprise, nobody shares a spot, a perfect detective can still win

**Done when** all fairness checks pass, and somebody who plays Venice after Rome says "oh, this one is different".

Venice, London and Vienna came first (13 December 2026), with a foghorn, louder rain and The Blue Danube. If they are fun, the other five follow.

## Step 2: silly tourists and a speed bonus

**Silly tourists.** Between two jobs an innocent tourist does something funny: chases a pigeon, drops an ice cream, takes
40 photos of a shoe, waves at a statue.

- Shown as a small bubble above the person, never in red, so it is not mistaken for a secret job.
- Two or three for each city, about one every 10 seconds.
- On Hard some tourists only *look* guilty: they run away from a place or hide behind a newspaper.

**Speed bonus.** Being quick already gives an extra star. This adds a point for the scoreboard: right with the first arrest, and after no more than two secret jobs: **+1 point** and "Lightning detective!".
Only from the second job on, because before that it would be pure guessing.

- [ ] `app/Crowd.php` plans who is silly and when. The spy can be silly too, so it gives nothing away
- [ ] `app/Server.php` counts the bonus, and the rules and scoreboard text explain it
- [ ] Texts in both languages
- [ ] `tests/crowd.php` and `tests/accounts.js`: the bonus is counted once and cannot be cheated

**Done when** there is something to smile at in every quiet moment.

## Step 3: mission of the day

Everybody gets the same round, once a day. It changes at midnight in Skopje.

- A big button on the first page and on the map: "Mission of the day".
- One try. It can be in a city the player has not opened yet, as a taste of what is coming.
- Its own scoreboard for the day: caught with the first arrest, then fewest secret jobs, then fastest.
- Days in a row: 🔥 5. Missing one day a week is forgiven.
- The result can be shared without telling who the spy was.

Playing it needs an account. A guest could otherwise look at the answer first and then log in. Guests can play yesterday's
mission instead. To make telling a friend the answer harder, every player gets the same round with the people dressed
differently and the square mirrored.

- [ ] New tables `spy_daily` (the round of each day) and `spy_daily_results` (one row for each player and day)
- [ ] Two new actions in `api.php`, and the day's board
- [ ] First page, map button, result screen, share picture
- [ ] `tests/accounts.js`: only one try, same round for everyone, guests kept out, the midnight change, days in a row

**Done when** two people can compare their result of the same day.

## Step 4: challenge a friend

"I caught him after 2 jobs. Can you?" The link opens exactly the same round, also without an account.

- The end shows both results side by side, and a button to send a challenge back.
- It gives no points, because friends can tell each other the answer.
- A challenge works for 30 days.

- [ ] New table `spy_challenges`, one new action, and the link through `share.php` with its own card
- [ ] A "Challenge a friend" button next to Share
- [ ] Tests: same round for both, old links explain themselves, no points

## Step 5: souvenir album

Catching the spy gives a sticker for every place where he did a job in that round, with its true story. There are 50 places
in the nine cities.

- An album page for each city. Missing stickers are grey shadows.
- A full city gives a gold frame next to the player's name on the scoreboard.
- Guests see the album, and need an account to keep it.

- [ ] New table `spy_stickers`, filled by the server after each catch
- [ ] Album page, opened from the map and the account page
- [ ] Use the stories that are already in `assets/words.js`

## Step 6: Don Mustachio comes alive

- [ ] He laughs when he escapes and grumbles when he is caught. The sounds are made by the phone, like the music
- [ ] A small sound when he does a secret job
- [ ] When he escapes he sends a cheeky postcard: "Greetings from Paris. You are too slow!" It can be shared
- [ ] He remembers: "You again?!" after three catches in one city

All sounds follow the music button.

## Step 7: three more cities

Istanbul, Cairo and Petra, each with six places, a mission and its own surprise. `README.md` lists the steps.

## To decide

We continue with the suggestion unless you choose something else.

| Question | Suggestion |
|---|---|
| Does the speed bonus change the main scoreboard? | Yes, +1 point |
| Does the mission of the day give points? | Yes, the same as a normal round, once a day |
| Must people have an account for the mission of the day? | Yes |
| Start the scoreboard from zero when the bonus comes? | No |

## How we know it works

- More than half of new players finish the first round.
- People play at least three rounds in one visit.
- One player in four comes back within a week.

These are first guesses. We change them when we have real numbers from step 0.
