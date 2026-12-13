<?php
declare(strict_types=1);

/**
 * The link people share. Facebook, Viber and others read the title and picture
 * from here, and everybody who opens it goes straight on to the game.
 * ?c=city&s=stars is a result, ?k=... is a challenge to a friend, ?d=1 is the mission of the day, ?i=1 an invitation, ?r=... a room.
 */
ini_set('display_errors', '0');
$config = require __DIR__ . '/app/config.php';

$cities = [
    'mk' => [1 => 'Рим', 'Венеција', 'Париз', 'Лондон', 'Амстердам', 'Берлин', 'Прага', 'Виена', 'Атина', 'Истанбул', 'Каиро', 'Петра'],
    'en' => [1 => 'Rome', 'Venice', 'Paris', 'London', 'Amsterdam', 'Berlin', 'Prague', 'Vienna', 'Athens', 'Istanbul', 'Cairo', 'Petra'],
];
$lang = ($_GET['l'] ?? '') === 'en' ? 'en' : 'mk';
$number = function (string $key, int $most): int {
    $value = $_GET[$key] ?? '';
    return is_string($value) && ctype_digit($value) && strlen($value) < 3 ? min($most, (int)$value) : 0;
};
$city = $number('c', 99);
$stars = $number('s', 3);
$dare = is_string($_GET['k'] ?? null) && preg_match('/^[0-9a-f]{12}$/', $_GET['k']) ? $_GET['k'] : '';
$friend = null;
$known = false; // an old challenge has no card of its own, and the game tells that it is over
if ($dare !== '') {
    require __DIR__ . '/app/Crowd.php';
    require __DIR__ . '/app/Server.php';
    try {
        $it = (new Server($config))->showDare(null, $dare)['dare'];
        [$city, $stars, $friend, $known] = [$it['stage'], $it['stars'], $it['name'], true];
    } catch (Throwable $e) {
        if (!$e instanceof PlayerError) {
            error_log('Spy game: ' . $e->getMessage());
        }
    }
}
$room = $dare === '' && is_string($_GET['r'] ?? null) && preg_match('/^\d{6}$/', $_GET['r']) ? $_GET['r'] : '';
$roomName = null;
if ($room !== '') {
    require __DIR__ . '/app/Crowd.php';
    require __DIR__ . '/app/Server.php';
    try {
        $roomName = (new Server($config))->showRoom(null, $room)['room']['name'];
    } catch (Throwable $e) { // the game tells what is wrong with it
        if (!$e instanceof PlayerError) {
            error_log('Spy game: ' . $e->getMessage());
        }
    }
}
$name = $cities[$lang][$city] ?? null;

$base = $config['site_url'];
if ($base === '') {
    $host = $_SERVER['HTTP_HOST'] ?? '';
    $safe = ($_SERVER['HTTPS'] ?? 'off') !== 'off' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    $base = ($safe ? 'https://' : 'http://') . (preg_match('/^[A-Za-z0-9.\-]+(:\d+)?$/', $host) ? $host : 'localhost')
        . rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
}
$base = rtrim($base, '/') . '/';

if ($lang === 'en') {
    $title = $name === null ? 'Spy around the world' : ($stars ? "I caught Don Mustachio in $name! " . str_repeat('⭐', $stars) : "Don Mustachio got away from me in $name!");
    $about = 'Can you do better? Play “Spy around the world” for free on your phone.';
} else {
    $title = $name === null ? 'Шпион низ светот' : ($stars ? "Го фатив Дон Мустаќо во $name! " . str_repeat('⭐', $stars) : "Дон Мустаќо ми избега во $name!");
    $about = 'Можеш ли ти подобро? Играј „Шпион низ светот“ бесплатно на телефон.';
}
if ($known && $name !== null) {
    $won = str_repeat('⭐', $stars);
    if ($lang === 'en') {
        $title = ($friend ?? 'A friend') . " challenges you! $name" . ($stars ? " $won" : '');
        $about = $stars ? 'The same crowd, the same spy. Can you do better?' : 'Don Mustachio got away! The same crowd, the same spy. Can you catch him?';
    } else {
        $title = ($friend ?? 'Пријател') . " те предизвикува! $name" . ($stars ? " $won" : '');
        $about = $stars ? 'Истата толпа, истиот шпион. Можеш ли подобро?' : 'Дон Мустаќо избега! Истата толпа, истиот шпион. Можеш ли ти да го фатиш?';
    }
}
$daily = $dare === '' && ($_GET['d'] ?? '') === '1';
if ($daily) {
    $title = $lang === 'en' ? 'Daily mission: Spy around the world' : 'Мисија на денот: Шпион низ светот';
    $about = $lang === 'en' ? 'Everybody plays the same mission, and you have only one try. Can you catch Don Mustachio today?'
        : 'Сите ја играат истата мисија, а имаш само еден обид. Ќе го фатиш ли Дон Мустаќо денес?';
}
$invite = $dare === '' && !$daily && ($_GET['i'] ?? '') === '1';
if ($invite) {
    $title = $lang === 'en' ? 'Come and play: Spy around the world' : 'Дојди да играме: Шпион низ светот';
    $about = $lang === 'en' ? 'Don Mustachio wants to steal the world! Find him among the tourists. Free, on your phone.'
        : 'Дон Мустаќо сака да го украде светот! Најди го меѓу туристите. Бесплатно, на телефон.';
}
if ($room !== '') {
    $title = $lang === 'en' ? 'Come into our room' . ($roomName === null ? '!' : ": $roomName") : 'Влези во нашата соба' . ($roomName === null ? '!' : ": $roomName");
    $about = $lang === 'en' ? 'Who will win the most points? Find Don Mustachio among the tourists. Free, on your phone.'
        : 'Кој ќе освои најмногу поени? Најди го Дон Мустаќо меѓу туристите. Бесплатно, на телефон.';
}
$query = $dare !== '' ? "k=$dare&l=$lang" : ($room !== '' ? "r=$room&l=$lang" : ($daily ? "d=1&l=$lang" : ($invite ? "i=1&l=$lang" : "c=$city&s=$stars&l=$lang")));
$game = './' . ($dare !== '' ? "#dare=$dare-$lang" : ($room !== '' ? "#room=$room-$lang" : ($daily ? "#daily-$lang" : ($invite ? "#hello-$lang" : ''))));
$picture = "assets/share/$city-$stars.jpg";
if ($name === null || !is_file(__DIR__ . '/' . $picture)) {
    $picture = 'assets/share/game.jpg';
}
$e = function (string $text): string {
    return htmlspecialchars($text, ENT_QUOTES, 'UTF-8');
};
header('Content-Type: text/html; charset=utf-8');
header('X-Content-Type-Options: nosniff');
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= $e($title) ?></title>
<meta name="description" content="<?= $e($about) ?>">
<meta name="robots" content="noindex">
<meta property="og:type" content="website">
<meta property="og:site_name" content="<?= $lang === 'en' ? 'Spy around the world' : 'Шпион низ светот' ?>">
<meta property="og:title" content="<?= $e($title) ?>">
<meta property="og:description" content="<?= $e($about) ?>">
<meta property="og:url" content="<?= $e($base . 'share.php?' . $query) ?>">
<meta property="og:image" content="<?= $e($base . $picture) ?>">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
</head>
<body style="font:700 20px sans-serif;text-align:center;padding:40px 16px;background:#fff8ee">
<p><?= $e($title) ?></p>
<p><a href="<?= $e($game) ?>"><?= $lang === 'en' ? 'Play' : 'Играј' ?></a></p>
<script>location.replace('<?= $game ?>');</script>
</body>
</html>
