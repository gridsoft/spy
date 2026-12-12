<?php
declare(strict_types=1);

/**
 * The link people share. Facebook, Viber and others read the title and picture
 * from here, and everybody who opens it goes straight on to the game.
 */
ini_set('display_errors', '0');
$config = require __DIR__ . '/app/config.php';

$cities = [
    'mk' => [1 => 'Рим', 'Венеција', 'Париз', 'Лондон', 'Амстердам', 'Берлин', 'Прага', 'Виена', 'Атина'],
    'en' => [1 => 'Rome', 'Venice', 'Paris', 'London', 'Amsterdam', 'Berlin', 'Prague', 'Vienna', 'Athens'],
];
$lang = ($_GET['l'] ?? '') === 'en' ? 'en' : 'mk';
$number = function (string $key, int $most): int {
    $value = $_GET[$key] ?? '';
    return is_string($value) && ctype_digit($value) && strlen($value) < 3 ? min($most, (int)$value) : 0;
};
$city = $number('c', 99);
$stars = $number('s', 3);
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
<meta property="og:url" content="<?= $e($base . "share.php?c=$city&s=$stars&l=$lang") ?>">
<meta property="og:image" content="<?= $e($base . $picture) ?>">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
</head>
<body style="font:700 20px sans-serif;text-align:center;padding:40px 16px;background:#fff8ee">
<p><?= $e($title) ?></p>
<p><a href="./"><?= $lang === 'en' ? 'Play' : 'Играј' ?></a></p>
<script>location.replace('./');</script>
</body>
</html>
