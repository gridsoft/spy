<?php
declare(strict_types=1);

/**
 * Rooms: friends play against each other for a day, a week or a month. Everybody starts from 0 in a room, and every
 * point won or lost in the game counts there too. Whoever is longest in the room looks after it. A part of Server.
 */
trait Rooms
{
    private static array $roomDays = [1, 7, 30];
    private static int $roomPlayers = 30; // in one room
    private static int $roomsEach = 5;    // for one player
    private static int $roomKept = 30;    // days an ended room can still be seen

    private function createRooms(): void
    {
        $this->db->exec('CREATE TABLE IF NOT EXISTS spy_rooms (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            code CHAR(6) CHARACTER SET ascii NOT NULL UNIQUE,
            name VARCHAR(24) NOT NULL,
            days TINYINT UNSIGNED NOT NULL,
            ends_at INT UNSIGNED NOT NULL,
            KEY ends_at (ends_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        $this->db->exec('CREATE TABLE IF NOT EXISTS spy_room_players (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            room_id INT UNSIGNED NOT NULL,
            user_id INT UNSIGNED NOT NULL,
            points INT UNSIGNED NOT NULL DEFAULT 0,
            caught INT UNSIGNED NOT NULL DEFAULT 0,
            scored_at INT UNSIGNED NOT NULL DEFAULT 0,
            UNIQUE KEY one_each (room_id, user_id),
            KEY user_id (user_id),
            FOREIGN KEY (room_id) REFERENCES spy_rooms (id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES spy_users (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }

    /** Points won or lost count in every room that still runs. Called in the same step that changes the player's own points. */
    private function scoreRooms(int $userId, int $points, int $caught = 0): void
    {
        $this->run('UPDATE spy_room_players p JOIN spy_rooms r ON r.id = p.room_id
            SET p.points = GREATEST(0, CAST(p.points AS SIGNED) + ?), p.caught = p.caught + ?, p.scored_at = ? WHERE p.user_id = ? AND r.ends_at > ?',
            [$points, $caught, time(), $userId, time()]);
    }

    /** Everybody in these rooms, the best first: [room id => rows]. */
    private function roomRows(array $ids): array
    {
        if (!$ids) {
            return [];
        }
        $rows = $this->run('SELECT p.room_id, p.id, p.user_id, p.points, p.caught, u.name FROM spy_room_players p JOIN spy_users u ON u.id = p.user_id
            WHERE p.room_id IN (' . implode(',', array_map('intval', $ids)) . ') ORDER BY p.points DESC, p.caught DESC, p.scored_at, p.id')->fetchAll();
        $rooms = array_fill_keys($ids, []);
        foreach ($rows as $row) {
            $rooms[$row['room_id']][] = $row;
        }
        return $rooms;
    }

    /** The rooms of a player, for the profile. Those that still run come first, then the newest. */
    private function myRooms(int $userId): array
    {
        $rooms = $this->run('SELECT r.* FROM spy_rooms r JOIN spy_room_players p ON p.room_id = r.id
            WHERE p.user_id = ? AND r.ends_at > ? ORDER BY r.ends_at > ? DESC, p.id DESC', [$userId, time() - self::$roomKept * 86400, time()])->fetchAll();
        $rows = $this->roomRows(array_column($rooms, 'id'));
        return array_map(function ($room) use ($userId, $rows) {
            $there = $rows[$room['id']];
            $at = array_search($userId, array_map('intval', array_column($there, 'user_id')), true);
            return ['code' => $room['code'], 'name' => $room['name'], 'left' => max(0, $room['ends_at'] - time()), 'players' => count($there),
                'place' => $at + 1, 'points' => (int)$there[$at]['points']];
        }, $rooms);
    }

    private function findRoom(string $code, bool $lock = false): array
    {
        $room = preg_match('/^\d{6}$/', $code)
            ? $this->run('SELECT * FROM spy_rooms WHERE code = ? AND ends_at > ?' . ($lock ? ' FOR UPDATE' : ''), [$code, time() - self::$roomKept * 86400])->fetch() : false;
        if (!$room) {
            throw new PlayerError('noRoom');
        }
        return $room;
    }

    /** The results are only for the people in the room. Others see whom they would play with before they come in. */
    private function roomCard(array $room, ?array $user): array
    {
        $rows = $this->roomRows([$room['id']])[$room['id']];
        if (!$rows) {
            throw new PlayerError('noRoom'); // everybody has left
        }
        $host = $rows[array_search(min(array_column($rows, 'id')), array_column($rows, 'id'))];
        $mine = $user !== null && in_array((int)$user['id'], array_map('intval', array_column($rows, 'user_id')), true);
        $card = ['code' => $room['code'], 'name' => $room['name'], 'days' => (int)$room['days'], 'left' => max(0, $room['ends_at'] - time()),
            'players' => count($rows), 'host' => $host['name'], 'member' => $mine];
        if ($mine) {
            $card['owner'] = (int)$host['user_id'] === (int)$user['id'];
            $card['board'] = [];
            foreach ($rows as $i => $row) {
                $card['board'][] = ['place' => $i + 1, 'name' => $row['name'], 'points' => (int)$row['points'], 'caught' => (int)$row['caught'],
                    'me' => (int)$row['user_id'] === (int)$user['id']];
            }
        }
        return ['room' => $card];
    }

    private static function needed(?array $user): int
    {
        if (!$user) {
            throw new PlayerError('needLogin');
        }
        return (int)$user['id'];
    }

    public function showRoom(?array $user, string $code): array
    {
        $this->limit('room', 400, 3600); // so nobody can try all the numbers
        return $this->roomCard($this->findRoom($code), $user);
    }

    public function newRoom(?array $user, string $name, int $days): array
    {
        $id = self::needed($user);
        $name = trim(preg_replace('/\s+/u', ' ', $name) ?? '');
        if (!preg_match('/^[\p{L}\p{N} .,!?&\'-]{2,24}$/u', $name) || !preg_match('/[\p{L}\p{N}]/u', $name)) {
            throw new PlayerError('badRoom');
        }
        if (!in_array($days, self::$roomDays, true)) {
            throw new PlayerError('server');
        }
        $this->limit('newroom', 20, 3600);
        $this->run('DELETE FROM spy_rooms WHERE ends_at < ? OR NOT EXISTS (SELECT 1 FROM spy_room_players p WHERE p.room_id = spy_rooms.id)', [time() - self::$roomKept * 86400]);
        for ($try = 0; ; $try++) {
            $code = (string)random_int(100000, 999999);
            try {
                return $this->locked(function () use ($user, $id, $code, $name, $days) {
                    $this->run('INSERT INTO spy_rooms (code, name, days, ends_at) VALUES (?, ?, ?, ?)', [$code, $name, $days, time() + $days * 86400]);
                    $room = $this->findRoom($code);
                    $this->comeIn((int)$room['id'], $id);
                    return $this->roomCard($room, $user);
                });
            } catch (PDOException $e) {
                if ($e->getCode() !== '23000' || $try > 20) { // another room has this number
                    throw $e;
                }
            }
        }
    }

    private function comeIn(int $roomId, int $userId): void
    {
        $this->run('SELECT id FROM spy_users WHERE id = ? FOR UPDATE', [$userId]); // two taps at once are counted one after the other
        $mine = (int)$this->run('SELECT COUNT(*) FROM spy_room_players p JOIN spy_rooms r ON r.id = p.room_id WHERE p.user_id = ? AND r.ends_at > ?', [$userId, time()])->fetchColumn();
        if ($mine >= self::$roomsEach) {
            throw new PlayerError('manyRooms');
        }
        $this->run('INSERT INTO spy_room_players (room_id, user_id) VALUES (?, ?)', [$roomId, $userId]);
    }

    public function joinRoom(?array $user, string $code): array
    {
        $id = self::needed($user);
        $this->limit('joinroom', 60, 3600);
        return $this->locked(function () use ($user, $id, $code) {
            $room = $this->findRoom($code, true);
            $there = array_map('intval', $this->run('SELECT user_id FROM spy_room_players WHERE room_id = ?', [$room['id']])->fetchAll(PDO::FETCH_COLUMN));
            if (!in_array($id, $there, true)) {
                if (!$there) {
                    throw new PlayerError('noRoom');
                }
                if ($room['ends_at'] <= time()) {
                    throw new PlayerError('roomOver');
                }
                if (count($there) >= self::$roomPlayers) {
                    throw new PlayerError('roomFull');
                }
                $this->comeIn((int)$room['id'], $id);
            }
            return $this->roomCard($room, $user);
        });
    }

    public function leaveRoom(?array $user, string $code): array
    {
        $id = self::needed($user);
        $room = $this->findRoom($code);
        $this->run('DELETE FROM spy_room_players WHERE room_id = ? AND user_id = ?', [$room['id'], $id]);
        return ['ok' => true];
    }

    /** The same people once more, from 0. Only when the time is over, and only for the one who looks after the room. */
    public function restartRoom(?array $user, string $code): array
    {
        self::needed($user);
        return $this->locked(function () use ($user, $code) {
            $room = $this->findRoom($code, true);
            $card = $this->roomCard($room, $user)['room'];
            if ($card['left'] > 0 || empty($card['owner'])) {
                throw new PlayerError('roomOver');
            }
            $this->run('UPDATE spy_rooms SET ends_at = ? WHERE id = ?', [time() + $room['days'] * 86400, $room['id']]);
            $this->run('UPDATE spy_room_players SET points = 0, caught = 0, scored_at = 0 WHERE room_id = ?', [$room['id']]);
            return $this->roomCard($this->findRoom($code), $user);
        });
    }
}
