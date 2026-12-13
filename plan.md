# Spy around the world: plan

Goal: make the game more fun, and give people a reason to come back tomorrow.

**Done:** steps 1 to 7. **Next:** nothing is chosen yet, see "To decide". Step 0 is partly done.

Steps 1 and 2 made every city different and gave the detective something to do all the time. Step 4 brings new players.
Step 5 gives people something to collect. Steps 3 and 6 bring players back.

| Step | What | Why | Size | Status |
|---|---|---|---|---|
| 0 | Go online and watch people play | Learn what really bores or confuses them | small | 🔶 online, the rest is open |
| 1 | City surprises | Every city feels new | large | ✅ done: every city after Rome |
| 2 | Clues, and losing points | No more dull waiting, and something at stake | medium | ✅ done. Silly tourists are left for later |
| 3 | Mission of the day | A reason to come back every day | large | ✅ done |
| 4 | Challenge a friend | New players for free | medium | ✅ done |
| 5 | Souvenir album | Something to collect | medium | ✅ done |
| 6 | Don Mustachio comes alive | More laughs | small | ✅ done |
| 6b | Rooms with friends, and a plain invitation | Friends bring friends | medium | ✅ done |
| 7 | Istanbul, Cairo, Petra | More to discover | large | ✅ done |

After each step: test, push to `main` (GitHub puts it online), and play it for a few days before starting the next step.

## Always true

- Nothing from Among Us: no hidden traitor between players, no discussion, no voting.
- Made for phones first, easy to understand at 13 and at 99. Macedonian first, with English.
- No numbers above people's heads.
- The message about what the spy did stays on the screen until his next action.
- The server decides everything that gives points. The phone never knows who the spy is.
- Surprises may make a round harder, never unfair: a good detective can always win.

## Step 0: go online and watch

- [x] Put the game online. `check.php` is not on the website any more
- [x] New versions go online by themselves after every push
- [ ] Force HTTPS in cPanel: the address still opens without https too (checked 13 December 2026)
- [ ] Switch on email for forgotten passwords: `site_url` and `mail_from` in `config.server.php` on the hosting. They are still empty or missing
- [ ] Play on a real Android phone and a real iPhone: sound, sharing, login, forgotten password
- [ ] Let 3 to 5 people of different ages play while you watch and do not help. Write down where they stop, ask or yawn
- [ ] Add a short privacy page, because the game stores names and emails
- [ ] Count rounds per day and per city, without names, so we can see what people play

## Step 1: city surprises (done, 13 December 2026)

Once in every round something happens that belongs to the city. It lasts a few seconds. Rome has none, because people
learn the game there.

| City | Surprise | What it does |
|---|---|---|
| Rome | none | The place to learn |
| Venice | Fog drifts in from the sea | Covers part of the square |
| Paris | The lights go out | Only people near the lamps can be seen |
| London | Rain, and umbrellas open | Umbrellas hide the faces |
| Amsterdam | Bicycles ride through | People jump aside to another spot |
| Berlin | The World Clock goes wrong | Everybody walks backwards, the way they came |
| Prague | The Golem goes for a walk | He stands right in front of the crowd |
| Vienna | A waltz starts | Pairs dance and swap places |
| Athens | It gets very hot | Everybody puts on the same sun hat |
| Istanbul | Half-price carpets | Everybody runs to the carpets and mixes there |
| Cairo | Mummies | Everybody is wrapped in bandages, only the eyes can be seen |
| Petra | A camel caravan | Two rows of camels walk by in front of the crowd |

Rules for every surprise:

- The spy does no secret job during a surprise, so nobody can miss one.
- A short message tells what is going on, as a speech bubble or banner. It does not replace the spy's message.
- Shorter on Easy, longer on Hard.
- No quick flashing. With "reduce motion" switched on, the surprise appears without movement.
- Playing as the spy has the same surprises, and they help the spy hide.

The surprise begins right after an alarm, while the player wants to ask people.

## Step 2: clues, and something at stake (done, 13 December 2026)

More tourists only made people wait, and asking witnesses (where the spy lied) was a puzzle nobody understood. Now:

- [x] Every alarm brings one clue: hat, bag or sunglasses. Somebody in the crowd says it in a bubble that comes and goes.
- [x] Sometimes a tourist lies. A lie is said once and the truth at least twice: "what you hear twice is true". More lies on harder levels.
- [x] Tapping people marks them. That gives the player something to do between two alarms.
- [x] About 10 seconds between alarms instead of 25.
- [x] The first three rounds explain themselves with one short hint at a time.
- [x] A lost round, or one left in the middle, takes points away. Never below 0.
- [x] A bigger map: the row of clues under it is gone, and everything around the map is smaller during a round.

Rule for everything new: somebody who has never played must know what to do without reading the rules.

Left for later, if quiet moments remain:

- [ ] **Silly tourists**: an innocent tourist chases a pigeon or takes 40 photos of a shoe, as a small bubble above the person, never in red.
      `app/Crowd.php` plans it, and the spy can be silly too, so it gives nothing away

## Step 3: mission of the day (done, 13 December 2026)

Everybody gets the same round, once a day. It changes at midnight in Skopje.

- A big button on the first page and on the map: "Mission of the day".
- One try. It can be in a city the player has not opened yet, as a taste of what is coming.
- Its own list for the day: more stars win, and with the same stars the faster one, the same rule as for challenges.
- Days in a row: 🔥 5. Missing one day a week is forgiven.
- The result can be shared without telling who the spy was.

Playing it needs an account. A guest could otherwise look at the answer first and then log in. Guests can play yesterday's
mission instead. To make telling a friend the answer harder, every player gets the same round with the people dressed
differently and the square mirrored.

- [x] New tables `spy_daily` (the round of each day) and `spy_daily_results` (one row for each player and day)
- [x] A new action `daily` in `api.php`, and the day's board
- [x] First page, map button, result screen, and a message with a link to share
- [x] Tests: only one try, same round for everyone, guests get the one of yesterday, days in a row
- [ ] Look at it after a real midnight. The tests do not wait for one

**Done when** two people can compare their result of the same day.

## Step 4: challenge a friend (done, 13 December 2026)

"I caught him after 2 jobs. Can you?" The link opens exactly the same round, also without an account.

- The end shows both results side by side, and a button to send a challenge back.
- It gives no points, because friends can tell each other the answer.
- A challenge works for 30 days.

- [x] New table `spy_dares`, new actions `dare` and `dared`, and the link through `share.php` with its own card
- [x] A "Challenge a friend" button next to Share
- [x] Tests: same round for both, old links explain themselves, no points

## Step 5: souvenir album (done, 13 December 2026)

Catching the spy gives a sticker for every place where he did a job in that round, with its true story. There are 68 places
in the twelve cities.

- An album page for each city. Missing stickers are grey shadows.
- A full city gives a gold frame next to the player's name on the scoreboard.
- Guests see the album, and need an account to keep it.

- [x] New table `spy_stickers`, filled by the server after each catch
- [x] Album page, opened from the map and the account page
- [x] Use the stories that are already in `assets/words.js`

## Step 6: Don Mustachio comes alive (done, 13 December 2026)

- [x] He laughs when he escapes and grumbles when he is caught. The sounds are made by the phone, like the music
- [x] A small sound when he does a secret job
- [x] When he escapes he sends a cheeky postcard: "Greetings from Paris. You are too slow!" It can be shared
- [x] He remembers: "You again?!" after three catches in one city

All sounds follow the music button.

## Step 6b: rooms with friends (done, 13 December 2026)

Asked for along the way: friends in one room see who wins the most points. `README.md` tells the rules.

- [x] Making a room, coming in by link or by number, the podium when the time is over, and starting again
- [x] The place in the room on the result screen after every round
- [x] "Invite a friend", a plain invitation to the game
- [ ] Try a room with real friends for a few days, and see if they come back for it

## Step 7: three more cities (done, 13 December 2026)

Istanbul, Cairo and Petra, each with six places, a mission and its own surprise. `README.md` lists the steps for the next ones.

- **Istanbul:** Don Mustachio wants the Galata Tower as a pepper mill. He escapes with wings, like in the old story of Hezarfen.
- **Cairo:** he turns the Great Pyramid into an ice cream cone and escapes in a sailing boat on the Nile.
- **Petra:** he puts the whole city in a bottle and escapes on a camel.
- **Twice as many stars** open the next city now: 18, 24, 30, then 36. Cities that were already open stay open.

## To decide

The game was built with these answers. Say so if you want something else.

| Question | Built as |
|---|---|
| Does the mission of the day give points? | Yes, the same as a normal round, once a day |
| Must people have an account for the mission of the day? | Yes |
| Does a lost round of the mission of the day take points? | No, there is only one try |

## How we know it works

- More than half of new players finish the first round.
- People play at least three rounds in one visit.
- One player in four comes back within a week.

These are first guesses. We change them when we have real numbers from step 0.
