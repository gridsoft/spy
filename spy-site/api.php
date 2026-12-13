<?php
declare(strict_types=1);

/** The only address the game talks to. Takes JSON by POST, answers JSON. */

ini_set('display_errors', '0');
require __DIR__ . '/app/Crowd.php';
require __DIR__ . '/app/Mail.php';
require __DIR__ . '/app/Server.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function reply(array $data, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function handle(Server $server, array $in): array
{
    $text = function (string $key) use ($in): string {
        $value = $in[$key] ?? '';
        return is_string($value) && mb_check_encoding($value, 'UTF-8') ? $value : '';
    };
    $number = function (string $key) use ($in): int {
        return is_int($in[$key] ?? null) ? $in[$key] : -1;
    };
    $user = $server->user();

    switch ($text('action')) {
        case 'me':
            return ['me' => $server->profile($user)];
        case 'register':
            return ['me' => $server->profile($server->claim($server->register($text('name'), $text('password'), $text('email')), $in['wins'] ?? null, $in['stickers'] ?? null))];
        case 'login':
            return ['me' => $server->profile($server->claim($server->login($text('name'), $text('password')), $in['wins'] ?? null, $in['stickers'] ?? null))];
        case 'forgot':
            $server->forgot($text('email'), $text('lang'));
            return ['ok' => true];
        case 'reset':
            return ['me' => $server->profile($server->reset($text('token'), $text('password')))];
        case 'email':
            if (!$user) {
                throw new PlayerError('wrongLogin');
            }
            return ['me' => $server->profile($server->setEmail($user, $text('password'), $text('email')))];
        case 'logout':
            $server->logout();
            return ['me' => null];
        case 'delete':
            if (!$user) {
                throw new PlayerError('wrongLogin');
            }
            $server->deleteAccount($user, $text('password'));
            return ['me' => null];
        case 'board':
            return $server->board($user, $number('from'), ($in['focus'] ?? null) === true) + ['me' => $server->profile($user)];
        case 'dare': // makes a challenge of a finished round
            return $server->dare($user, $text('round'));
        case 'dared': // somebody opened the link of a challenge
            return $server->showDare($user, $text('dare')) + ['me' => $server->profile($user)];
        case 'daily':
            return $server->daily($user) + ['me' => $server->profile($user)];
        case 'room':
            return $server->showRoom($user, $text('room')) + ['me' => $server->profile($user)];
        case 'newroom':
            return $server->newRoom($user, $text('name'), $number('days')) + ['me' => $server->profile($user)];
        case 'joinroom':
            return $server->joinRoom($user, $text('room')) + ['me' => $server->profile($user)];
        case 'leaveroom':
            return $server->leaveRoom($user, $text('room')) + ['me' => $server->profile($user)];
        case 'restartroom':
            return $server->restartRoom($user, $text('room')) + ['me' => $server->profile($user)];
        case 'start':
            if (($in['daily'] ?? null) === true) {
                return $server->startDaily($user) + ['me' => $server->profile($server->user())];
            }
            if ($text('dare') !== '') {
                return $server->startDare($text('dare'));
            }
            return $server->start($user, $text('level'), $number('stage')) + ['me' => $server->profile($server->user())];
        case 'more':
            return $server->more($user, $text('round'), $number('have'));
        case 'escaped':
            return $server->escaped($user, $text('round')) + ['me' => $server->profile($server->user())];
        case 'quit':
            return $server->quit($user, $text('round')) + ['me' => $server->profile($server->user())];
        case 'arrest':
            $answer = $server->arrest($user, $text('round'), $number('person'), $number('step'), $number('total'), $text('proof'));
            return $answer + ['me' => $server->profile($server->user())];
        default:
            throw new PlayerError('server');
    }
}

// Asking for this exact type keeps other websites from sending requests in a player's name.
$type = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST' || $type !== 'application/json') {
    reply(['error' => 'server'], 405);
}
$in = json_decode(file_get_contents('php://input', false, null, 0, 8192), true);
if (!is_array($in)) {
    reply(['error' => 'server'], 400);
}

try {
    $server = new Server(require __DIR__ . '/app/config.php');
    try {
        $answer = handle($server, $in);
    } catch (PDOException $e) {
        if (!in_array($e->getCode(), ['42S02', '42S22'], true)) { // tables not made yet, or from an older version
            throw $e;
        }
        $server->createTables();
        $answer = handle($server, $in);
    }
    reply($answer);
} catch (PlayerError $e) {
    reply(['error' => $e->getMessage()]);
} catch (Throwable $e) {
    error_log('Spy game: ' . $e->getMessage());
    reply(['error' => 'server'], 500);
}
