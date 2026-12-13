# Шпион низ светот (Spy around the world)

A game for phones. Watch the crowd in twelve cities from Rome to Petra, work out who the spy is, and arrest them before they escape.
Players can log in and compete on a scoreboard. Macedonian first, with an English switch.

## Try it on your computer

1. Start WampServer and wait for the green icon.
2. Double-click `start-local.bat`. The game opens in your browser.
3. To play on a phone, connect it to the same Wi-Fi and open the address shown in the black window.

The database and its tables are created automatically.

## Put it on cPanel

1. Double-click `make-zip.bat`. It makes `spy-game.zip`.
2. **MySQL Databases**: create a database and a user, and add the user to the database with *All Privileges*.
3. **MultiPHP Manager** (or Select PHP Version): PHP 8.0 or newer, with `pdo_mysql` and `mbstring` switched on.
4. **File Manager**: open the folder for the game, *Upload* `spy-game.zip`, then right-click it and choose *Extract*.
   Use a subfolder such as `public_html/spy` if there is already a website in `public_html`, because the game has its own `index.html`.
5. In *Settings* tick *Show Hidden Files*. In the `app` folder edit `config.server.sample.php`, write your values and rename it to
   `config.server.php`. Both database names start with your cPanel name and `_`.
6. Open `https://your-address/check.php`. It tells what is still missing. When nothing is red, delete `check.php` and `spy-game.zip`.
7. For "forgotten password" letters: **Email Accounts**, create an address and write it in `mail_from`. Then open
   **Email Deliverability** and repair anything marked as a problem, otherwise the letters may land in spam. Test it with your own account.

### New versions by themselves

After this first installation GitHub can do the rest. Every push to `main` checks the game and, when all checks pass, uploads it.

1. cPanel > **FTP Accounts**: make an account only for this. Set its *Directory* to the folder of the game, for example `public_html/spy`.
2. GitHub > the repository > **Settings > Secrets and variables > Actions > New repository secret**. Add these five:

| Secret | Value |
|---|---|
| `FTP_HOST` | The server from *Configure FTP Client* in cPanel. It must fit the server's certificate, so use the server's own name if your domain does not work |
| `FTP_USER` | The whole name of the account, for example `deploy@example.com` |
| `FTP_PASSWORD` | Its password |
| `FTP_FOLDER` | `/` when the account opens directly in the folder of the game. Otherwise the way to it, for example `public_html/spy` |
| `SITE_URL` | The address of the game, for example `https://example.com/spy/` |

3. **Actions > Check and deploy > Run workflow**. Green means the new version is on the website and reaches its database.

Until the secrets are there, GitHub only checks the game and uploads nothing. `config.server.php` is never in git and never touched.
Nothing is deleted on the hosting. The workflow is `.github/workflows/deploy.yml`.

To upload by hand instead, make the ZIP again, upload it and extract it over the old files. If you changed anything in `assets`,
first raise the number in every `?v=` in `index.html`, so phones load the new files. GitHub does that by itself.

If the game says the server has a problem, the reason is in cPanel under **Errors**, or in an `error_log`
file next to `api.php`.

## Points

| | Relaxed | Normal | Expert |
|---|---|---|---|
| 1 Rome | 1 | 2 | 3 |
| 2 Venice | 2 | 3 | 4 |
| 3 Paris | 3 | 4 | 5 |
| 4 London | 4 | 5 | 6 |
| 5 Amsterdam | 5 | 6 | 7 |
| 6 Berlin | 6 | 7 | 8 |
| 7 Prague | 7 | 8 | 9 |
| 8 Vienna | 8 | 9 | 10 |
| 9 Athens | 9 | 10 | 11 |
| 10 Istanbul | 10 | 11 | 12 |
| 11 Cairo | 11 | 12 | 13 |
| 12 Petra | 12 | 13 | 14 |

- Catching the spy with the **first** arrest doubles the points. The second arrest gives the points in the table.
- A lost round (the spy escapes, or two wrong arrests) takes away the points in the table. Nobody goes below 0, and stars and
  open cities are never lost. Leaving a round after the first alarm counts as lost, and the game warns before that.
- With equal points, the player with fewer rounds is higher.
- The scoreboard shows the best three, and under them **all** players. It opens at the player's own place. Players without points are at the end.
- Playing as the spy is just for fun and gives no points.
- The server makes the rounds and counts the points, so changing things on the phone does not help anyone cheat.

## Catching the spy

- After every secret job the place flashes red. The spy was right next to it.
- Every alarm also brings one **clue**: whether the spy has a hat, a bag or sunglasses. Somebody in the crowd says it in a bubble that goes away again.
  Between two alarms people repeat the clues, so a missed one comes back.
- **Sometimes somebody lies.** A lie is said only once and the truth at least twice, so what you hear twice is true. This is `lies` in `LEVELS` in
  `app/Crowd.php`: how many of 100 clues come with a lie, 50 on Easy, 70 on Normal and 90 on Expert. In the very first round nobody lies.
  Everybody is silent while the player points at somebody. The bubble avoids hiding suspects (`speaker` in `assets/game.js`).
  The first clue tells the least and the next ones the most, so most rounds can be solved after two alarms. After three alarms there are no new clues.
- Tapping people marks them in yellow, to remember who may be the spy. Taps never cost anything, only arrests do.
- The game never shows who stands next to the place of a job. Players look for themselves and tap whoever may be the spy. On Expert the alarm comes 2 steps after the job, so the player has to remember who was there.
- The first three rounds on a phone show one short hint at a time, as yellow bubbles (`coach` in `assets/words.js`).
- About 10 to 12 seconds pass between two alarms. In the code this is `PATIENCE` in `app/Crowd.php`.

## Missions, cities and stars

- Every city starts with a mission: what Don Mustachio (Дон Мустаќо) is planning, and what the player has to do.
  The end of the round tells whether the city was saved. The texts are `missions` in `spy-site/assets/words.js`.
- The next city opens when enough **stars** are collected in the one before it: 18 in Rome, 24 in Venice, 30 in Paris and 36 in
  every city after that. A catch gives one star, one more for the first arrest, and one more after 2 secret jobs at most.
  All of them count double on Normal and three times on Expert, so one catch gives 1 to 9 stars.
- To change how many stars are needed, edit `needs` in both `app/Crowd.php` and `assets/game.js`. The server checks it for logged-in players.
- Until 13 December 2026 half as many stars were enough. Cities that were open then stay open: the column `opened` in `spy_stars`.
- The scoreboard counts points, not stars.
- The detective sees a question mark for every secret job that has not happened yet.
- Guests always start at Rome without stars. What they win counts only until they close the page, unless they log in or
  make an account before that.
- **Surprises**: once in every round, right after an alarm, something happens that belongs to the city: fog in Venice, the lights go out
  in Paris, umbrellas in London, bicycles in Amsterdam, time runs backwards in Berlin, the Golem stands in the way in Prague, a waltz
  in Vienna, the same hat for everybody in Athens, a carpet sale in Istanbul where everybody runs, mummies in Cairo, and a camel caravan
  in Petra. Rome has none. The spy does no job while it lasts. How many steps it lasts is `surprise` in `LEVELS`, and which city has which
  is `surprise` in `STAGES`, both in `app/Crowd.php` and the `assets`. The texts are `surprises` in `assets/words.js`.
- How hard the levels are is in `LEVELS`, in `app/Crowd.php` and `assets/game.js`. Change the number of people, the
  speed (`beat`) and how late the alarm is (`late`) in both files. More people makes a round longer, not harder.

## Sharing

After every round there is a yellow **Сподели** button, and the address of the game is written on the same screen.

- **Instagram**: the phone makes a picture of the result with the address on it and opens its own share menu, where the
  player picks Instagram. Phones allow this only on `https://`. Elsewhere the picture is saved instead.
- **Facebook**: shares a link to `share.php`, which shows the city and the stars on a card and sends visitors to the game.
  Facebook must be able to open the link, so the card appears only on the real website, never from your own computer.
  Write the exact address in `site_url` (see above). To check a card, paste a shared link into Facebook's Sharing Debugger.
- The card pictures are in `spy-site/assets/share/`. After adding a city run `tests/share-pictures.js`
  and add the name of the city in `share.php`.

To change the points, edit `LEVELS` and `STAGES` in `spy-site/app/Crowd.php`, `points` in `LEVELS` in
`spy-site/assets/game.js`, and the sentence `boardNote` in `spy-site/assets/words.js`.

## Looking after players

Open **phpMyAdmin** in cPanel and choose the table `spy_users`.

- **Game characters**: 20 funny detectives with 3 to 150 points keep the scoreboard lively. They are added once, by themselves, and are marked
  as "Лик од играта". In the table their `rival` is above 0. When there are enough real players, remove them with
  `DELETE FROM spy_users WHERE rival > 0;` and they do not come back.
- **Remove a player** (for example with an offensive name): delete the row. Their logins and rounds go with it.
- **Change a name**: edit `name`, and write the same name in small letters in `name_key`.
- **Start the scoreboard from zero**: run `UPDATE spy_users SET points = 0, caught = 0, played = 0, caught_at = 0 WHERE rival = 0;`
  To close the cities again as well, also run `DELETE FROM spy_stars;`
- **Forgotten password**: players who gave an email can ask for a link in the game. It works once, for 1 hour.
  Without an email there is no way back in, unless you write their email in `email` and they then ask for a link.

Players can change or remove their email and delete their whole account in the game. Passwords are stored
scrambled and nobody can read them. Emails are readable in this table, so keep your cPanel login safe and do not
use the addresses for anything else.

## Adding Dubai and the other cities

The map already has 30 cities with names. Number 13, Dubai, can be played by itself when you add it to:

1. `STAGES` in `spy-site/app/Crowd.php`: size, places, way out, number of jobs, extra people, extra points
2. `STAGES` in `spy-site/assets/stages.js`: the same size, places and numbers, plus the pictures and colours
3. `jobs` in `spy-site/assets/words.js`: two funny jobs and one true story for each place, and one for the way out, in both languages, and how the spy escapes in `WITH` at the top of the file
4. `missions` in `spy-site/assets/words.js` (both languages), and a `scene` picture in `spy-site/assets/stages.js`
5. `MOODS` in `spy-site/assets/music.js`, and one colour line in `spy-site/assets/style.css`
6. `don.cards` and `surprises` in `spy-site/assets/words.js`. A new surprise also needs its sound in `SMALL` in `assets/music.js`, its look in
   `assets/style.css`, and, when it moves people, the same rule in `upset()` in `app/Crowd.php` and `MOVERS` in `assets/game.js`
7. the name of the city in `spy-site/share.php`, and the pictures for shared results with `tests/share-pictures.js`

The mission of the day visits every city only while the 5 in `dailyStage()` in `app/Server.php` and the number of cities have no common
divisor. With 15 cities it has to be another number, for example 7. `tests/crowd.php` checks this.

Then run `php tests/crowd.php`, which plays many rounds and checks that they are fair.

## Souvenir album

- Catching the spy gives a **sticker** for every place where he did a job in that round, with the true story of the place.
  There are 68 stickers, 4 to 6 for each city. Challenges give none.
- The album opens from the map, from the account page and from the result screen. Missing stickers are grey shadows.
- A city with all its stickers gives the player a gold frame with a star on the scoreboard.
- Guests keep their stickers only for this visit, and take them along when they log in or make an account.
- Stickers are kept in the table `spy_stickers`. A new place in `STAGES` gets its sticker by itself.

## Don Mustachio

- At the end of a round he pops up: he laughs when he is free and grumbles behind bars when he is caught. Every secret job has a small
  tiptoe sound. The phone makes these sounds itself (`DON` in `assets/music.js`), and they follow the music button.
- After he got away he sends a postcard from the city, which can be saved or shared.
- After three catches in one city he remembers the player ("You again?!"). Only the phone counts this.
- His lines and postcards are `don` in `assets/words.js`. A new city needs one more line in `cards`.

## Mission of the day

- Everybody gets **the same round once a day**, in another city every day, also in one that is still locked. The new one starts at midnight
  in Skopje. The button is on the first page and on the map.
- There is **one try**, and it needs an account. Guests play the mission of yesterday, so nobody can look at the answer first and then log in.
- Every player sees the people in other clothes and the square mirrored, so a friend cannot tell who the spy was (`disguise` in `app/Crowd.php`).
- It gives normal points and stickers, but no city stars. A lost mission takes no points away. Leaving before the first alarm gives the try back.
- The list of the day: more stars win, and with the same stars the faster one.
- 🔥 counts the days in a row. One missed day in seven is forgiven.
- The level is `DAILY_LEVEL` in `app/Server.php`. The rounds are kept in `spy_daily` and the results in `spy_daily_results`.
  After a change to how rounds are written (`app/Crowd.php`), empty `spy_daily` and the next player makes a new one.

## Rooms with friends

- A player with an account makes a room, gives it a name and chooses how long it lasts: a day, a week or a month. Then friends are invited
  with a link (Viber, WhatsApp and others) or with the six-digit number of the room. Everybody in the room needs an account.
- **Everybody starts from 0** when they come in. Every point won in the game counts, also in the mission of the day. Lost points count too,
  but never below 0. Challenges give no points, so they do not count.
- When the time is over, the best three stay on the podium for 30 days. The owner can start again with the same people, from 0.
- A room holds 30 players, and a player can be in 5 rooms that still run. When the owner leaves, the room goes to the next one who came in.
- Only people in the room see its results. Somebody with the number sees the name of the room and of the owner before coming in.
- The rules are in `app/Rooms.php`, and the tables are `spy_rooms` and `spy_room_players`.

## Invite a friend

- A plain invitation, without playing first: on the first page, the icon at the top of the map, and the account page.
- It opens a ready message with the link, for Viber, WhatsApp, other apps or copying. The text is `invite` in `assets/words.js`.
- The link is `share.php?i=1`, which has its own title for the preview in the message.

## Challenge a friend

- After a round as the detective, *Challenge a friend* makes a link for Viber, WhatsApp or any other app. It opens **exactly the same round**:
  the same crowd, the same spy. The friend needs no account, and the city may still be locked for them.
- More stars win, and with the same stars the faster one. The friend can then send the result, or challenge back with a new round.
- There are no points and no stars for it, because friends can tell each other who the spy is.
- A challenge works for 30 days (`DARE_DAYS` in `app/Server.php`). It shows the name of the account, or "A friend" for a guest.
- The rounds are kept in the table `spy_dares`. After a change to how rounds are written or how long a step takes
  (`app/Crowd.php`), empty this table, because old challenges would not fit any more.

## What is where

| File | Purpose |
|---|---|
| `plan.md` | What comes next, step by step |
| `spy-site/` | The game. This is the folder to upload |
| `make-zip.bat`, `spy-game.zip` | Makes the package for cPanel, and the package itself |
| `spy-site/check.php` | Open once after uploading, then delete it on the website |
| `spy-site/app/config.server.sample.php` | Sample of your website settings |
| `spy-site/app/Crowd.php` | Makes the rounds: levels, stages, points |
| `spy-site/app/Server.php` | Accounts, rounds and the scoreboard |
| `spy-site/app/Rooms.php` | Rooms with friends: who is in, and who leads |
| `spy-site/app/Mail.php` | The "forgotten password" letter |
| `spy-site/assets/words.js` | Every text: the funny jobs, the true stories, and the names of the 30 cities |
| `spy-site/assets/share.js`, `spy-site/share.php` | Sharing results on Instagram and Facebook |
| `spy-site/assets/don.js` | Don Mustachio at the end of a round, and his postcards |
| `spy-site/assets/album.js` | The souvenir album |
| `spy-site/assets/rooms.js` | Rooms with friends. Their link goes through `share.php` too |
| `spy-site/assets/daily.js` | The mission of the day. Its link goes through `share.php` too |
| `spy-site/assets/dare.js` | Challenge a friend. The link goes through `share.php` too |
| `spy-site/assets/intro.js` | The first page: the story as a comic, and "How to play" |
| `tests/crowd.php` | Checks that rounds are fair |
| `tests/accounts.js` | Checks accounts, points and cheating. Creates test players, so never run it on the live site |
| `tests/email.js` | Checks email and forgotten passwords, also only on a test copy |
| `.github/workflows/deploy.yml` | Checks every new version and uploads it to the hosting |
| `prototype/`, `site/`, `tests/rules.php` | Older versions, only on the first computer and not in git. Not needed |
