<?php
declare(strict_types=1);
require_once __DIR__ . '/Rooms.php';

/** Something the player should be told. The message is a key in assets/words.js. */
class PlayerError extends Exception
{
}

/** Accounts, rounds and the scoreboard. */
class Server
{
    use Rooms;

    const COOKIE = 'spy_login';
    const LOGIN_DAYS = 180;
    const ARRESTS = 2;
    const QUICK = 2; // secret jobs, at most, for the star for being quick. Also in assets/game.js
    const CHUNK = 5;       // steps sent to the phone at a time
    const BOARD_PAGE = 50; // players sent at a time
    const RESET_MINUTES = 60;
    const DAILY_LEVEL = 'normal'; // the mission of the day
    const DARE_DAYS = 30;  // how long a challenge to a friend works

    /** Characters of the game on the scoreboard, so there is always somebody to overtake. The English names are in assets/words.js. */
    const RIVALS = [
        'Шерлок Мачор' => 150, 'Мис Лупа' => 138, 'Агент Кроасан' => 126, 'Инспектор Пица' => 115, 'Леди Чадор' => 104,
        'Капетан Гондола' => 94, 'Гроф Штрудла' => 84, 'Мадам Еклер' => 75, 'Детектив Бурек' => 66, 'Комесар Сирење' => 58,
        'Доктор Вафла' => 50, 'Агент Ајвар' => 43, 'Дедо Двоглед' => 36, 'Сер Багет' => 30, 'Тетка Детективка' => 24,
        'Принц Спагети' => 19, 'Баба Рада 007' => 14, 'Агент Кифла' => 10, 'Агент Гулаб' => 6, 'Збунет Турист' => 3,
    ];

    private PDO $db;
    private array $config;

    public function __construct(array $config)
    {
        $this->config = $config;
        try {
            $this->connect($config['db_name']);
        } catch (PDOException $e) {
            if ((int)$e->getCode() !== 1049) { // 1049 = database does not exist
                throw $e;
            }
            // First run on a local computer. On cPanel you create it yourself.
            $this->connect(null);
            $this->db->exec('CREATE DATABASE `' . str_replace('`', '', $config['db_name']) . '` CHARACTER SET utf8mb4');
            $this->connect($config['db_name']);
        }
    }

    private function connect(?string $database): void
    {
        $dsn = "mysql:host={$this->config['db_host']};port={$this->config['db_port']};charset=utf8mb4";
        if ($database !== null) {
            $dsn .= ";dbname=$database";
        }
        $this->db = new PDO($dsn, $this->config['db_user'], $this->config['db_pass'], [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
    }

    public function createTables(): void
    {
        // name_key is the name in small letters, so "Ana" and "ANA" are one player.
        $this->db->exec('CREATE TABLE IF NOT EXISTS spy_users (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(16) NOT NULL,
            name_key VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL,
            email VARCHAR(254) CHARACTER SET ascii NULL,
            points INT UNSIGNED NOT NULL DEFAULT 0,
            caught INT UNSIGNED NOT NULL DEFAULT 0,
            played INT UNSIGNED NOT NULL DEFAULT 0,
            caught_at INT UNSIGNED NOT NULL DEFAULT 0,
            created_at INT UNSIGNED NOT NULL,
            KEY board (points, played, caught_at),
            KEY email (email)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        if (!$this->run("SHOW COLUMNS FROM spy_users LIKE 'email'")->fetch()) { // made by the first version of the game
            $this->db->exec('ALTER TABLE spy_users ADD email VARCHAR(254) CHARACTER SET ascii NULL AFTER password, ADD KEY email (email)');
        }
        if (!$this->run("SHOW COLUMNS FROM spy_users LIKE 'rival'")->fetch()) { // 0 = a real player, 1 and up = a character of the game
            $this->db->exec('ALTER TABLE spy_users ADD rival TINYINT UNSIGNED NOT NULL DEFAULT 0');
            $number = 0;
            foreach (self::RIVALS as $name => $points) {
                $caught = intdiv($points + 5, 6);
                // "-" is no password, so nobody can log in as one of them. A name that is already taken is left out.
                $this->run('INSERT IGNORE INTO spy_users (name, name_key, password, points, caught, played, created_at, rival) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                    [$name, mb_strtolower($name), '-', $points, $caught, $caught + 3, time(), ++$number]);
            }
        }
        $this->db->exec('CREATE TABLE IF NOT EXISTS spy_resets (
            token CHAR(64) CHARACTER SET ascii NOT NULL PRIMARY KEY,
            user_id INT UNSIGNED NOT NULL,
            expires_at INT UNSIGNED NOT NULL,
            FOREIGN KEY (user_id) REFERENCES spy_users (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        $this->db->exec('CREATE TABLE IF NOT EXISTS spy_logins (
            token CHAR(64) CHARACTER SET ascii NOT NULL PRIMARY KEY,
            user_id INT UNSIGNED NOT NULL,
            expires_at INT UNSIGNED NOT NULL,
            FOREIGN KEY (user_id) REFERENCES spy_users (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        // total = all stars collected in a city
        if (!$this->run("SHOW TABLES LIKE 'spy_stars'")->fetch()) {
            $this->db->exec('CREATE TABLE IF NOT EXISTS spy_stars (
                user_id INT UNSIGNED NOT NULL,
                stage TINYINT UNSIGNED NOT NULL,
                total SMALLINT UNSIGNED NOT NULL,
                PRIMARY KEY (user_id, stage),
                FOREIGN KEY (user_id) REFERENCES spy_users (id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
            // Players from before there were stars may go straight on to the second city.
            $this->run('INSERT IGNORE INTO spy_stars (user_id, stage, total) SELECT id, 1, ? FROM spy_users WHERE caught > 0', [Crowd::needs(1)]);
        } elseif ($this->run("SHOW COLUMNS FROM spy_stars LIKE 'stars'")->fetch()) {
            // Before, 2 of 3 stars opened the next city. Every city that is open stays open.
            foreach (array_keys(Crowd::STAGES) as $stage) {
                $this->run('UPDATE spy_stars SET stars = IF(stars >= 2, ?, 3) WHERE stage = ?', [Crowd::needs($stage), $stage]);
            }
            $this->db->exec('ALTER TABLE spy_stars CHANGE stars total SMALLINT UNSIGNED NOT NULL');
        }
        // The next city used to open with half as many stars. opened = it was already open then, so it stays open. There were nine cities.
        if (!$this->run("SHOW COLUMNS FROM spy_stars LIKE 'opened'")->fetch()) {
            $this->db->exec('ALTER TABLE spy_stars ADD opened TINYINT UNSIGNED NOT NULL DEFAULT 0');
            $this->run('UPDATE spy_stars SET opened = 1 WHERE stage < 9 AND total >= LEAST(18, 6 + 3 * stage)');
        }
        // The souvenir album: one sticker for every place where the player caught the spy after a job.
        $this->db->exec('CREATE TABLE IF NOT EXISTS spy_stickers (
            user_id INT UNSIGNED NOT NULL,
            place VARCHAR(20) CHARACTER SET ascii NOT NULL,
            PRIMARY KEY (user_id, place),
            FOREIGN KEY (user_id) REFERENCES spy_users (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        $this->db->exec('CREATE TABLE IF NOT EXISTS spy_rounds (
            id CHAR(32) CHARACTER SET ascii NOT NULL PRIMARY KEY,
            user_id INT UNSIGNED NULL,
            beat INT UNSIGNED NOT NULL,
            points TINYINT UNSIGNED NOT NULL,
            plan MEDIUMTEXT NOT NULL,
            sent INT UNSIGNED NOT NULL,
            arrests TINYINT UNSIGNED NOT NULL,
            open TINYINT UNSIGNED NOT NULL DEFAULT 1,
            started_ms BIGINT UNSIGNED NOT NULL,
            KEY started_ms (started_ms),
            FOREIGN KEY (user_id) REFERENCES spy_users (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        // Challenges to friends. stars and step = how the round ended, empty while it is played. dare = the challenge it belongs to.
        if (!$this->run("SHOW COLUMNS FROM spy_rounds LIKE 'dare'")->fetch()) {
            $this->db->exec('ALTER TABLE spy_rounds ADD stars TINYINT UNSIGNED NULL, ADD step INT UNSIGNED NULL, ADD dare CHAR(12) CHARACTER SET ascii NULL');
        }
        // The mission of the day. day = days since 1970, as people in Skopje count them. In spy_rounds: the mission it belongs to.
        if (!$this->run("SHOW COLUMNS FROM spy_rounds LIKE 'day'")->fetch()) {
            $this->db->exec('ALTER TABLE spy_rounds ADD day INT UNSIGNED NULL');
        }
        $this->db->exec('CREATE TABLE IF NOT EXISTS spy_daily (
            day INT UNSIGNED NOT NULL PRIMARY KEY,
            plan MEDIUMTEXT NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        // stars and sec are empty until the round is over. sec is 0 without a catch.
        $this->db->exec('CREATE TABLE IF NOT EXISTS spy_daily_results (
            day INT UNSIGNED NOT NULL,
            user_id INT UNSIGNED NOT NULL,
            stars TINYINT UNSIGNED NULL,
            sec INT UNSIGNED NULL,
            ended_at INT UNSIGNED NOT NULL DEFAULT 0,
            PRIMARY KEY (day, user_id),
            KEY user_id (user_id, day),
            FOREIGN KEY (user_id) REFERENCES spy_users (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        $this->createRooms();
        $this->db->exec('CREATE TABLE IF NOT EXISTS spy_dares (
            id CHAR(12) CHARACTER SET ascii NOT NULL PRIMARY KEY,
            round CHAR(32) CHARACTER SET ascii NOT NULL UNIQUE,
            user_id INT UNSIGNED NULL,
            plan MEDIUMTEXT NOT NULL,
            stars TINYINT UNSIGNED NOT NULL,
            sec INT UNSIGNED NOT NULL,
            created_at INT UNSIGNED NOT NULL,
            KEY created_at (created_at),
            FOREIGN KEY (user_id) REFERENCES spy_users (id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        $this->db->exec('CREATE TABLE IF NOT EXISTS spy_limits (
            id CHAR(64) CHARACTER SET ascii NOT NULL PRIMARY KEY,
            used INT UNSIGNED NOT NULL,
            reset_at INT UNSIGNED NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }

    private function run(string $sql, array $values = []): PDOStatement
    {
        $q = $this->db->prepare($sql);
        $q->execute($values);
        return $q;
    }

    private static function ms(): int
    {
        return (int)floor(microtime(true) * 1000);
    }

    // ------------------------------------------------------------- accounts

    /** The logged-in player, or null for a guest. */
    public function user(): ?array
    {
        $token = $_COOKIE[self::COOKIE] ?? '';
        if (!is_string($token) || $token === '') {
            return null;
        }
        return $this->run('SELECT u.* FROM spy_logins l JOIN spy_users u ON u.id = l.user_id
            WHERE l.token = ? AND l.expires_at > ?', [hash('sha256', $token), time()])->fetch() ?: null;
    }

    public function profile(?array $user): ?array
    {
        if (!$user) {
            return null;
        }
        return [
            'name'   => $user['name'],
            'points' => (int)$user['points'],
            'caught' => (int)$user['caught'],
            'played' => (int)$user['played'],
            'place'  => $this->place($user),
            'email'  => self::hint($user['email'] ?? null),
            'stars'  => (object)$this->stars((int)$user['id']),
            'opened' => $this->opened((int)$user['id']),
            'stickers' => $this->stickers((int)$user['id']),
            'daily'  => $this->dailyState((int)$user['id']),
            'rooms'  => $this->myRooms((int)$user['id']),
        ];
    }

    /** "ana@example.com" becomes "a•••@example.com": enough to recognise your own, on a phone others may look at. */
    private static function hint(?string $email): ?string
    {
        return $email ? $email[0] . '•••' . strrchr($email, '@') : null;
    }

    /** Everybody has a place, also without points. Must match the order in board(). */
    private function place(array $u): int
    {
        return 1 + (int)$this->run('SELECT COUNT(*) FROM spy_users WHERE points > ?
            OR (points = ? AND (played < ? OR (played = ? AND (caught_at < ? OR (caught_at = ? AND id < ?)))))',
            [$u['points'], $u['points'], $u['played'], $u['played'], $u['caught_at'], $u['caught_at'], $u['id']])->fetchColumn();
    }

    public function register(string $name, string $password, string $email): array
    {
        $name = trim(preg_replace('/\s+/u', ' ', $name) ?? '');
        // One alphabet per name, so nobody can copy a name with look-alike letters mixed in.
        if (!preg_match('/^(?:[\p{Latin}0-9._ -]+|[\p{Cyrillic}0-9._ -]+)$/u', $name)
            || !preg_match('/\p{L}/u', $name) || mb_strlen($name) < 3 || mb_strlen($name) > 16) {
            throw new PlayerError('badName');
        }
        self::checkPassword($password);
        $email = self::cleanEmail($email);
        $this->run('SELECT opened FROM spy_stars LIMIT 1'); // an older database is upgraded here, before the name is taken
        $this->run('SELECT 1 FROM spy_stickers LIMIT 1');
        $this->run('SELECT 1 FROM spy_daily_results LIMIT 1');
        $this->run('SELECT 1 FROM spy_room_players LIMIT 1');
        $this->limit('register', 30, 3600);
        try {
            $this->run('INSERT INTO spy_users (name, name_key, password, email, created_at) VALUES (?, ?, ?, ?, ?)',
                [$name, mb_strtolower($name), password_hash($password, PASSWORD_DEFAULT), $email, time()]);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {
                throw new PlayerError('nameTaken');
            }
            throw $e;
        }
        return $this->remember((int)$this->db->lastInsertId());
    }

    private static function checkPassword(string $password): void
    {
        if (mb_strlen($password) < 8) {
            throw new PlayerError('shortPassword');
        }
        if (strlen($password) > 72) { // the safe limit of PHP's password storage
            throw new PlayerError('longPassword');
        }
    }

    /** Email is optional, so nothing typed is fine too. */
    private static function cleanEmail(string $email): ?string
    {
        $email = trim($email);
        if ($email === '') {
            return null;
        }
        if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL) || preg_match('/[\s",;:<>()\[\]\\\\]/', $email)) {
            throw new PlayerError('badEmail');
        }
        return $email;
    }

    /** Adds, changes or (when empty) removes the email. */
    public function setEmail(array $user, string $password, string $email): array
    {
        $email = self::cleanEmail($email);
        $this->limit('login:' . mb_strtolower($user['name']), 10, 900);
        if (!password_verify($password, $user['password'])) {
            throw new PlayerError('wrongPassword');
        }
        $this->run('UPDATE spy_users SET email = ? WHERE id = ?', [$email, $user['id']]);
        $this->run('DELETE FROM spy_resets WHERE user_id = ?', [$user['id']]); // links sent to the old address stop working
        $user['email'] = $email;
        return $user;
    }

    /**
     * Sends a link for a new password. The answer is the same whether or not
     * anybody has this email, so it cannot be used to find out who plays.
     */
    public function forgot(string $email, string $lang): void
    {
        if ($this->config['site_url'] === '' || $this->config['mail_from'] === '') {
            throw new PlayerError('noMail');
        }
        $email = self::cleanEmail($email);
        if ($email === null) {
            throw new PlayerError('badEmail');
        }
        $this->limit('forgot', 10, 3600);
        $this->limit('forgot:' . strtolower($email), 3, 3600, true); // nobody's inbox gets flooded
        $this->run('DELETE FROM spy_resets WHERE expires_at < ?', [time()]);
        $users = $this->run('SELECT id, name, email FROM spy_users WHERE email = ? ORDER BY points DESC LIMIT 5', [$email])->fetchAll();
        if (!$users) {
            return;
        }
        $links = [];
        foreach ($users as $user) { // a family may share one email
            $token = bin2hex(random_bytes(32));
            $this->run('INSERT INTO spy_resets (token, user_id, expires_at) VALUES (?, ?, ?)',
                [hash('sha256', $token), $user['id'], time() + self::RESET_MINUTES * 60]);
            // The address comes from the settings, never from the request, so nobody can slip in another website.
            // After the # it is not written into any server log.
            $links[$user['name']] = rtrim($this->config['site_url'], '/') . '/#reset=' . $token;
        }
        Mail::newPassword($this->config['mail_from'], $users[0]['email'], $links, $lang);
    }

    /** Sets the new password, once, and logs out every phone that was logged in. */
    public function reset(string $token, string $password): array
    {
        self::checkPassword($password);
        $this->limit('reset', 30, 3600);
        $hash = hash('sha256', $token);
        $id = $this->run('SELECT user_id FROM spy_resets WHERE token = ? AND expires_at > ?', [$hash, time()])->fetchColumn();
        if (!$id || !$this->run('DELETE FROM spy_resets WHERE token = ?', [$hash])->rowCount()) {
            throw new PlayerError('oldLink');
        }
        $this->run('UPDATE spy_users SET password = ? WHERE id = ?', [password_hash($password, PASSWORD_DEFAULT), $id]);
        $this->run('DELETE FROM spy_resets WHERE user_id = ?', [$id]);
        $this->run('DELETE FROM spy_logins WHERE user_id = ?', [$id]);
        return $this->remember((int)$id);
    }

    public function login(string $name, string $password): array
    {
        $key = mb_strtolower(trim(preg_replace('/\s+/u', ' ', $name) ?? ''));
        $this->limit('login', 60, 900);
        $this->limit('login:' . $key, 10, 900);
        $user = $this->run('SELECT id, password FROM spy_users WHERE name_key = ?', [$key])->fetch();
        if (!$user || !password_verify($password, $user['password'])) {
            throw new PlayerError('wrongLogin');
        }
        $this->run('DELETE FROM spy_limits WHERE id = ?', [$this->limitId('login:' . $key)]);
        return $this->remember((int)$user['id']);
    }

    private function remember(int $userId): array
    {
        $this->run('DELETE FROM spy_logins WHERE expires_at < ?', [time()]);
        $token = bin2hex(random_bytes(32));
        $until = time() + self::LOGIN_DAYS * 86400;
        $this->run('INSERT INTO spy_logins (token, user_id, expires_at) VALUES (?, ?, ?)', [hash('sha256', $token), $userId, $until]);
        $this->cookie($token, $until);
        return $this->run('SELECT * FROM spy_users WHERE id = ?', [$userId])->fetch();
    }

    public function logout(): void
    {
        $token = $_COOKIE[self::COOKIE] ?? '';
        if (is_string($token) && $token !== '') {
            $this->run('DELETE FROM spy_logins WHERE token = ?', [hash('sha256', $token)]);
        }
        $this->cookie('', 1);
    }

    public function deleteAccount(array $user, string $password): void
    {
        $this->limit('login:' . mb_strtolower($user['name']), 10, 900);
        if (!password_verify($password, $user['password'])) {
            throw new PlayerError('wrongPassword');
        }
        $this->run('DELETE FROM spy_users WHERE id = ?', [$user['id']]); // logins and rounds go with it
        $this->cookie('', 1);
    }

    private function cookie(string $value, int $until): void
    {
        setcookie(self::COOKIE, $value, [
            'expires'  => $until,
            'path'     => rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/') . '/',
            'secure'   => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
            'httponly' => true, // scripts on the page cannot read it
            'samesite' => 'Lax',
        ]);
    }

    /** Stops password guessing and mass sign-ups. Internet addresses are kept only scrambled, and briefly. */
    private function limit(string $what, int $most, int $seconds, bool $everywhere = false): void
    {
        $id = $this->limitId($what, $everywhere);
        $now = time();
        $this->run('DELETE FROM spy_limits WHERE reset_at < ?', [$now]);
        $this->run('INSERT INTO spy_limits (id, used, reset_at) VALUES (?, 1, ?) ON DUPLICATE KEY UPDATE used = used + 1',
            [$id, $now + $seconds]);
        $used = (int)$this->run('SELECT used FROM spy_limits WHERE id = ?', [$id])->fetchColumn();
        if ($used > $most) {
            throw new PlayerError('tooMany');
        }
    }

    /** Counted for each internet address, or for all of them together. */
    private function limitId(string $what, bool $everywhere = false): string
    {
        return hash_hmac('sha256', $what . '|' . ($everywhere ? '' : $_SERVER['REMOTE_ADDR'] ?? ''), 'spy' . $this->config['db_pass']);
    }

    // ----------------------------------------------------------------- stars

    /** @return array<int,int> stage => stars collected there */
    private function stars(int $userId): array
    {
        return array_map('intval', $this->run('SELECT stage, total FROM spy_stars WHERE user_id = ?', [$userId])->fetchAll(PDO::FETCH_KEY_PAIR));
    }

    /** @return int[] the cities after which the next one is open since the time when fewer stars were enough */
    private function opened(int $userId): array
    {
        return array_map('intval', $this->run('SELECT stage FROM spy_stars WHERE user_id = ? AND opened = 1', [$userId])->fetchAll(PDO::FETCH_COLUMN));
    }

    /**
     * A guest's phone keeps the stars itself, together with this proof from the server. It sends both along with the
     * next arrest, and hands them in when making an account. Nobody can write a proof at home.
     */
    private function proof(int $stage, int $total): string
    {
        return hash_hmac('sha256', "stars|$stage|$total", 'spy' . $this->config['db_pass']);
    }

    private function proven(int $stage, int $total, string $proof): bool
    {
        return isset(Crowd::STAGES[$stage]) && $total > 0 && $total < 60000 && hash_equals($this->proof($stage, $total), $proof);
    }

    /** @return string[] the places in the player's album */
    private function stickers(int $userId): array
    {
        return $this->run('SELECT place FROM spy_stickers WHERE user_id = ? ORDER BY place', [$userId])->fetchAll(PDO::FETCH_COLUMN);
    }

    /** Puts stickers in the album. Returns only the new ones. */
    private function stick(int $userId, array $places): array
    {
        return array_values(array_filter($places, function ($place) use ($userId) {
            return $this->run('INSERT IGNORE INTO spy_stickers (user_id, place) VALUES (?, ?)', [$userId, $place])->rowCount() > 0;
        }));
    }

    /** A guest's phone keeps the stickers itself too, each with a proof like this one. */
    private function stickerProof(string $place): string
    {
        return substr(hash_hmac('sha256', "sticker|$place", 'spy' . $this->config['db_pass']), 0, 32);
    }

    /** Wins from before the player logged in: the cities stay open, the stars and stickers stay, but there are no points for them. */
    public function claim(array $user, $wins, $stickers = null): array
    {
        $places = array_merge(...array_column(Crowd::STAGES, 'places'));
        $real = [];
        foreach (is_array($stickers) ? $stickers : [] as $place => $proof) {
            if (in_array($place, $places, true) && is_string($proof) && hash_equals($this->stickerProof($place), $proof)) {
                $real[] = $place;
            }
        }
        $this->stick((int)$user['id'], $real);
        foreach (is_array($wins) ? array_slice($wins, 0, 30) : [] as $win) {
            $stage = $win['stage'] ?? null;
            $stars = $win['stars'] ?? null;
            $proof = $win['proof'] ?? null;
            if (is_int($stage) && is_int($stars) && is_string($proof) && $this->proven($stage, $stars, $proof)) {
                // Never added up, or the same proof could be handed in again and again.
                $this->run('INSERT INTO spy_stars (user_id, stage, total) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE total = GREATEST(total, VALUES(total))',
                    [$user['id'], $stage, $stars]);
            }
        }
        return $user;
    }

    // ---------------------------------------------------------------- rounds

    public function start(?array $user, string $level, int $stage): array
    {
        if (!isset(Crowd::LEVELS[$level], Crowd::STAGES[$stage])) {
            throw new PlayerError('server');
        }
        // Guests are stopped by their phone only, which is enough: their rounds never count.
        if ($user && $stage > 1) {
            $stars = $this->stars((int)$user['id']);
            if (($stars[$stage - 1] ?? 0) < Crowd::needs($stage - 1) && empty($stars[$stage]) // a city with stars stays open
                && !in_array($stage - 1, $this->opened((int)$user['id']), true)) {
                throw new PlayerError('locked');
            }
        }
        $this->limit('start', 600, 3600);
        if ($user) {
            $this->settle($user);
            $this->run('UPDATE spy_users SET played = played + 1 WHERE id = ?', [$user['id']]);
        }
        return $this->deal(Crowd::round($level, $stage) + ['stage' => $stage, 'level' => $level], $user['id'] ?? null, null);
    }

    /** One round at a time. It counts as played from the start, and one left in the middle is a lost one. */
    private function settle(array $user): void
    {
        foreach ($this->run('SELECT id FROM spy_rounds WHERE user_id = ? AND open = 1 AND dare IS NULL', [$user['id']])->fetchAll() as $left) {
            try {
                $this->quit($user, $left['id']);
            } catch (PlayerError $e) { // just ended by another tap
            }
        }
    }

    /** Begins a round. One that belongs to a challenge has no player and no points, so it can never count. */
    private function deal(array $plan, ?int $userId, ?string $dare, ?int $day = null): array
    {
        $this->run('DELETE FROM spy_rounds WHERE started_ms < ?', [self::ms() - 3600000]);
        $id = bin2hex(random_bytes(16));
        $sent = self::CHUNK + 1;
        $this->run('INSERT INTO spy_rounds (id, user_id, beat, points, plan, sent, arrests, started_ms, dare, day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [$id, $userId, Crowd::LEVELS[$plan['level']]['beat'], $dare === null ? Crowd::points($plan['level'], $plan['stage']) : 0, json_encode($plan), $sent, self::ARRESTS, self::ms(), $dare, $day]);
        return ['round' => $id, 'arrests' => self::ARRESTS, 'places' => $plan['places'], 'looks' => $plan['looks'], 'steps' => array_slice($plan['steps'], 0, $sent)];
    }

    /** The round, locked until the surrounding transaction ends, so a double tap cannot count twice. */
    private function round(string $id, ?array $user): array
    {
        $round = $this->run('SELECT * FROM spy_rounds WHERE id = ? FOR UPDATE', [$id])->fetch();
        if (!$round || !$round['open'] || ($round['dare'] === null && (int)$round['user_id'] !== (int)($user['id'] ?? 0))) {
            throw new PlayerError('roundOver');
        }
        $round['plan'] = json_decode($round['plan'], true);
        return $round;
    }

    private function locked(callable $do): array
    {
        $this->db->beginTransaction();
        try {
            $answer = $do();
            $this->db->commit();
            return $answer;
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /** The next few steps, but never faster than the round is really played. */
    public function more(?array $user, string $id, int $have): array
    {
        return $this->locked(function () use ($user, $id, $have) {
            $round = $this->round($id, $user);
            $sent = (int)$round['sent'];
            $plan = $round['plan'];
            if ($have === $sent && $sent <= $plan['last']) {
                $earliest = $round['started_ms'] + ($sent - self::CHUNK) * $round['beat'] * 0.9;
                if (self::ms() < $earliest) {
                    return ['steps' => []];
                }
                $sent = min($sent + self::CHUNK, $plan['last'] + 1);
                $this->run('UPDATE spy_rounds SET sent = ? WHERE id = ?', [$sent, $id]);
            }
            // If an answer got lost on the way, the phone simply asks again and gets the same steps.
            $have = max(0, $sent - self::CHUNK, $have);
            return ['from' => $have, 'steps' => array_slice($plan['steps'], $have, $sent - $have)];
        });
    }

    /** The phone has shown every step up to the escape. The round is lost, and the spy can be revealed. */
    public function escaped(?array $user, string $id): array
    {
        return $this->locked(function () use ($user, $id) {
            $round = $this->round($id, $user);
            if ($round['sent'] <= $round['plan']['last']) {
                throw new PlayerError('roundOver');
            }
            $this->run('UPDATE spy_rounds SET open = 0, stars = 0, step = ? WHERE id = ?', [$round['plan']['last'], $id]);
            $this->endDaily($round, 0, 0);
            return ['spy' => $round['plan']['spy'], 'lost' => $this->lose($round)];
        });
    }

    /** The player leaves in the middle. Before the first alarm that is free, after it the round is lost. */
    public function quit(?array $user, string $id): array
    {
        return $this->locked(function () use ($user, $id) {
            $round = $this->round($id, $user);
            $this->run('UPDATE spy_rounds SET open = 0 WHERE id = ?', [$id]);
            $began = self::ms() > $round['started_ms'] + $round['plan']['first'] * $round['beat'];
            if ($began) {
                $this->endDaily($round, 0, 0);
            } elseif ($round['day'] !== null && $round['user_id']) { // nothing has happened yet, so the one try is still there
                $this->run('DELETE FROM spy_daily_results WHERE day = ? AND user_id = ?', [$round['day'], $round['user_id']]);
            }
            return ['lost' => $began ? $this->lose($round) : 0];
        });
    }

    /** A lost round costs as many points as a catch brings (without the double for the first arrest), but nobody goes below 0. */
    private function lose(array $round): int
    {
        if (!$round['user_id'] || $round['day'] !== null) { // the mission of the day has only one try, so it takes nothing away
            return 0;
        }
        $has = (int)$this->run('SELECT points FROM spy_users WHERE id = ? FOR UPDATE', [$round['user_id']])->fetchColumn();
        $lost = min($has, (int)$round['points']);
        $this->run('UPDATE spy_users SET points = points - ? WHERE id = ?', [$lost, $round['user_id']]);
        $this->scoreRooms((int)$round['user_id'], -$lost);
        return $lost;
    }

    /** total and proof = the stars a guest has in this city so far. */
    public function arrest(?array $user, string $id, int $person, int $step, int $total = 0, string $proof = ''): array
    {
        return $this->locked(function () use ($user, $id, $person, $step, $total, $proof) {
            $round = $this->round($id, $user);
            if ($round['dare'] !== null) { // between friends: nothing is written down for the player
                $user = null;
            }
            $plan = $round['plan'];
            $fresh = $step < $round['sent'] && $step >= $round['sent'] - 2 * self::CHUNK;
            if (!$fresh || $step < $plan['first'] || $step >= $plan['last'] || !isset($plan['steps'][0]['p'][$person])) {
                throw new PlayerError('roundOver');
            }
            $left = $round['arrests'] - 1;
            $right = $person === $plan['spy'];
            $over = $right || $left === 0;
            $firstTry = $left === self::ARRESTS - 1;
            $points = $right ? $round['points'] * ($firstTry ? 2 : 1) : 0;
            // One star for the spy, one for the first arrest and one for being quick.
            $jobs = array_values(array_filter(array_column(array_slice($plan['steps'], 0, $step + 1), 'e')));
            $quick = count($jobs) <= self::QUICK;
            $stars = $right ? 1 + (int)$firstTry + (int)$quick : 0;
            $this->run('UPDATE spy_rounds SET arrests = ?, open = ?, stars = ?, step = ? WHERE id = ?', [$left, $over ? 0 : 1, $over ? $stars : null, $step, $id]);
            if ($over) {
                $this->endDaily($round, $stars, $right ? self::seconds($plan, $step) : 0);
            }
            if ($right && $user) {
                $this->run('UPDATE spy_users SET points = points + ?, caught = caught + 1, caught_at = ? WHERE id = ?',
                    [$points, time(), $user['id']]);
                $this->scoreRooms((int)$user['id'], $points, 1);
            }
            $answer = ['right' => $right, 'left' => $left, 'points' => $points, 'firstTry' => $right && $firstTry, 'spy' => $over ? $plan['spy'] : null, 'lost' => $over && !$right ? $this->lose($round) : 0, 'sec' => self::seconds($plan, $step)];
            if ($right) {
                $gain = $stars * Crowd::LEVELS[$plan['level']]['points']; // double on Normal, three times on Expert
                $city = $round['dare'] === null && $round['day'] === null; // only these count for the city, or a locked one would open
                $answer += ['stars' => $stars, 'quick' => $quick, 'gain' => $city ? $gain : 0];
                if ($round['dare'] !== null) {
                    return $answer;
                }
                if ($user) {
                    if ($city) {
                        $this->run('INSERT INTO spy_stars (user_id, stage, total) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE total = LEAST(60000, total + VALUES(total))',
                            [$user['id'], $plan['stage'], $gain]);
                    }
                    $answer += ['fresh' => $this->stick((int)$user['id'], $jobs)]; // a sticker for every place he worked at
                } else {
                    if ($city) {
                        $total = $gain + ($this->proven($plan['stage'], $total, $proof) ? $total : 0);
                        $answer += ['total' => $total, 'proof' => $this->proof($plan['stage'], $total)];
                    }
                    $answer += ['stickers' => array_combine($jobs, array_map([$this, 'stickerProof'], $jobs))];
                }
            }
            return $answer;
        });
    }

    // --------------------------------------------------- mission of the day

    /** The number of today. It changes at midnight in Skopje. */
    private static function today(): int
    {
        return intdiv(strtotime((new DateTime('now', new DateTimeZone('Europe/Skopje')))->format('Y-m-d') . ' UTC'), 86400);
    }

    /** Another city every day. 5 and the number of cities have no common divisor, so all of them come before one comes again. */
    public static function dailyStage(int $day): int
    {
        return $day * 5 % count(Crowd::STAGES) + 1;
    }

    /** The round of the day. Whoever comes first makes it, and everybody gets the same one. */
    private function dailyPlan(int $day): array
    {
        $find = function () use ($day) {
            return $this->run('SELECT plan FROM spy_daily WHERE day = ?', [$day])->fetchColumn();
        };
        $plan = $find();
        if (!$plan) {
            $stage = self::dailyStage($day);
            $this->run('DELETE FROM spy_daily WHERE day < ?', [self::today() - 2]);
            $this->run('INSERT IGNORE INTO spy_daily (day, plan) VALUES (?, ?)',
                [$day, json_encode(Crowd::round(self::DAILY_LEVEL, $stage) + ['stage' => $stage, 'level' => self::DAILY_LEVEL])]);
            $plan = $find();
        }
        return json_decode($plan, true);
    }

    /** One try for every player. Guests could look at the answer and then log in, so they get the mission of yesterday. */
    public function startDaily(?array $user): array
    {
        $this->run('SELECT 1 FROM spy_daily_results LIMIT 1'); // an older database is upgraded here
        $this->limit('start', 600, 3600);
        if (!$user) {
            $day = self::today() - 1;
            return $this->deal(Crowd::disguise($this->dailyPlan($day)), null, null, $day);
        }
        $this->settle($user);
        $day = self::today();
        $plan = Crowd::disguise($this->dailyPlan($day));
        return $this->locked(function () use ($user, $day, $plan) {
            if (!$this->run('INSERT IGNORE INTO spy_daily_results (day, user_id) VALUES (?, ?)', [$day, $user['id']])->rowCount()) {
                throw new PlayerError('dailyDone');
            }
            $this->run('UPDATE spy_users SET played = played + 1 WHERE id = ?', [$user['id']]);
            return $this->deal($plan, (int)$user['id'], null, $day);
        });
    }

    private function endDaily(array $round, int $stars, int $sec): void
    {
        if ($round['day'] !== null && $round['user_id']) {
            $this->run('UPDATE spy_daily_results SET stars = ?, sec = ?, ended_at = ? WHERE day = ? AND user_id = ?',
                [$stars, $sec, time(), $round['day'], $round['user_id']]);
        }
    }

    private function dailyState(int $userId): array
    {
        $days = array_map('intval', $this->run('SELECT day FROM spy_daily_results WHERE user_id = ? ORDER BY day DESC LIMIT 400', [$userId])->fetchAll(PDO::FETCH_COLUMN));
        $today = self::today();
        return ['played' => in_array($today, $days, true), 'streak' => self::streak($days, $today)];
    }

    /** Days in a row with a mission of the day. Today may still come, and one missed day in seven is forgiven. */
    public static function streak(array $days, int $today): int
    {
        $played = array_flip($days);
        $count = 0;
        $missed = null;
        for ($day = isset($played[$today]) ? $today : $today - 1; ; $day--) {
            if (isset($played[$day])) {
                $count++;
            } elseif (isset($played[$day - 1]) && ($missed === null || $missed - $day >= 7)) {
                $missed = $day;
            } else {
                return $count;
            }
        }
    }

    /** Today's city, the results of everybody, and how long it still lasts. Never who the spy is. */
    public function daily(?array $user): array
    {
        $day = self::today();
        $rows = $this->run('SELECT r.user_id, u.name, r.stars, r.sec FROM spy_daily_results r JOIN spy_users u ON u.id = r.user_id
            WHERE r.day = ? AND r.stars IS NOT NULL ORDER BY r.stars DESC, r.sec, r.ended_at, r.user_id', [$day])->fetchAll();
        $mine = null;
        $board = [];
        foreach ($rows as $i => $row) {
            $me = $user !== null && (int)$row['user_id'] === (int)$user['id'];
            $line = ['place' => $i + 1, 'name' => $row['name'], 'stars' => (int)$row['stars'], 'sec' => (int)$row['sec'], 'me' => $me];
            if ($me) {
                $mine = $line;
            }
            if ($i < self::BOARD_PAGE || $me) {
                $board[] = $line;
            }
        }
        $midnight = new DateTime('tomorrow', new DateTimeZone('Europe/Skopje'));
        return ['daily' => [
            'date'    => gmdate('j.n.', $day * 86400),
            'stage'   => $this->dailyPlan($day)['stage'], // not dailyStage(), because a new city must not change a mission that is already made
            'before'  => $this->dailyPlan($day - 1)['stage'], // the one for guests
            'level'   => self::DAILY_LEVEL,
            'left'    => max(1, $midnight->getTimestamp() - time()),
            'players' => count($rows),
            'mine'    => $mine,
            'board'   => $board,
        ]];
    }

    // ------------------------------------------------- challenges to friends

    /** How long the player watched, without the moments when everybody stood still. The same for everybody who plays this round. */
    private static function seconds(array $plan, int $step): int
    {
        return (int)round($step * Crowd::LEVELS[$plan['level']]['beat'] / 1000);
    }

    /** Makes a challenge of a round that is over: a friend gets exactly the same one. Asking twice gives the same challenge. */
    public function dare(?array $user, string $roundId): array
    {
        $this->run('SELECT 1 FROM spy_dares LIMIT 1'); // an older database is upgraded here
        $this->limit('dare', 60, 3600);
        $round = $this->run('SELECT * FROM spy_rounds WHERE id = ?', [$roundId])->fetch();
        // Not from a challenge: the friend who sent it already knows the spy.
        if (!$round || $round['open'] || $round['stars'] === null || $round['dare'] !== null || $round['day'] !== null || (int)$round['user_id'] !== (int)($user['id'] ?? 0)) {
            throw new PlayerError('roundOver');
        }
        $this->run('DELETE FROM spy_dares WHERE created_at < ?', [time() - self::DARE_DAYS * 86400]);
        $plan = json_decode($round['plan'], true);
        $this->run('INSERT IGNORE INTO spy_dares (id, round, user_id, plan, stars, sec, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [bin2hex(random_bytes(6)), $roundId, $round['user_id'], $round['plan'], $round['stars'], self::seconds($plan, (int)$round['step']), time()]);
        return ['dare' => $this->run('SELECT id FROM spy_dares WHERE round = ?', [$roundId])->fetchColumn()];
    }

    private function findDare(string $id): array
    {
        $dare = $this->run('SELECT d.*, u.name FROM spy_dares d LEFT JOIN spy_users u ON u.id = d.user_id WHERE d.id = ? AND d.created_at > ?',
            [$id, time() - self::DARE_DAYS * 86400])->fetch();
        if (!$dare) {
            throw new PlayerError('oldDare');
        }
        $dare['plan'] = json_decode($dare['plan'], true);
        return $dare;
    }

    /** Who sends the challenge, and the result to beat. Never who the spy is. name is empty for somebody without an account. */
    public function showDare(?array $user, string $id): array
    {
        $dare = $this->findDare($id);
        return ['dare' => [
            'id'    => $dare['id'],
            'name'  => $dare['name'],
            'stage' => $dare['plan']['stage'],
            'level' => $dare['plan']['level'],
            'stars' => (int)$dare['stars'],
            'sec'   => (int)$dare['sec'],
            'mine'  => $user !== null && (int)$dare['user_id'] === (int)$user['id'],
        ]];
    }

    /** The same round again, for a friend. Also in a city the friend has not opened yet. */
    public function startDare(string $id): array
    {
        $dare = $this->findDare($id);
        $this->limit('start', 600, 3600);
        return $this->deal($dare['plan'], null, $dare['id']);
    }

    // ------------------------------------------------------------ scoreboard

    /**
     * A part of the ranking of all players, and the best three. The part begins at $from (0 = the first place), or with
     * $focus around the place of the player.
     */
    public function board(?array $user, int $from = 0, bool $focus = false): array
    {
        $this->run('SELECT 1 FROM spy_room_players LIMIT 1'); // the newest table. Every page asks for this first, so an older database is upgraded here
        $players = (int)$this->run('SELECT COUNT(*) FROM spy_users')->fetchColumn();
        if ($focus) {
            $from = $user ? $this->place($user) - 1 - intdiv(self::BOARD_PAGE, 2) : 0;
        }
        $from = max(0, min($from, $players));
        return [
            'board'   => $this->ranking($user, $from, self::BOARD_PAGE),
            'from'    => $from,
            'players' => $players,
            'best'    => array_values(array_filter($this->ranking($user, 0, 3), function ($row) { return $row['points'] > 0; })),
        ];
    }

    private function ranking(?array $user, int $from, int $count): array
    {
        $rows = $this->run("SELECT id, name, points, caught, played, rival FROM spy_users
            ORDER BY points DESC, played ASC, caught_at ASC, id ASC LIMIT $count OFFSET $from")->fetchAll();
        $gold = $this->fullAlbums(array_column($rows, 'id'));
        return array_map(function ($row) use ($user, $gold) {
            return [
                'name'   => $row['name'],
                'points' => (int)$row['points'],
                'caught' => (int)$row['caught'],
                'played' => (int)$row['played'],
                'rival'  => (int)$row['rival'],
                'gold'   => $gold[$row['id']] ?? 0,
                'me'     => $user !== null && (int)$row['id'] === (int)$user['id'],
            ];
        }, $rows);
    }

    /** @return array<int,int> player => cities with every sticker */
    private function fullAlbums(array $userIds): array
    {
        if (!$userIds) {
            return [];
        }
        $has = [];
        foreach ($this->run('SELECT user_id, place FROM spy_stickers WHERE user_id IN (' . implode(',', array_map('intval', $userIds)) . ')')->fetchAll() as $row) {
            $has[$row['user_id']][] = $row['place'];
        }
        return array_map(function ($places) {
            return count(array_filter(Crowd::STAGES, function ($stage) use ($places) {
                return !array_diff($stage['places'], $places);
            }));
        }, $has);
    }
}
