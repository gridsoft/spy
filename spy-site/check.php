<?php
/**
 * Open this page once after uploading: it tells what is still missing.
 * It never shows names or passwords. Delete it when everything is green.
 */
ini_set('display_errors', '0');
$rows = [];
$row = function ($ok, $what, $todo = '') use (&$rows) {
    $rows[] = [$ok, $what, $ok === true ? '' : $todo];
    return $ok === true;
};

$php = $row(PHP_VERSION_ID >= 80000, 'PHP 8.0 or newer', 'This site uses PHP ' . PHP_VERSION . '. In cPanel open "MultiPHP Manager" or "Select PHP Version" and choose 8.2 or 8.3.');
$pdo = $row(extension_loaded('pdo_mysql'), 'PHP extension pdo_mysql', 'In cPanel open "Select PHP Version" > "Extensions" and tick pdo_mysql (sometimes called nd_pdo_mysql).');
$mb = $row(extension_loaded('mbstring'), 'PHP extension mbstring', 'In cPanel open "Select PHP Version" > "Extensions" and tick mbstring.');
$row(is_file(__DIR__ . '/app/.htaccess'), 'The file app/.htaccess is there', 'In File Manager open Settings and tick "Show Hidden Files", then upload app/.htaccess again. It protects your settings.');

$folder = __DIR__ . '/app';
$own = $row(is_file("$folder/config.server.php"), 'Your settings file app/config.server.php', 'In the app folder, fill in config.server.sample.php and rename it to config.server.php.');
$config = null;
if ($own) {
    try {
        $config = require "$folder/config.php";
        $row(true, 'The settings file can be read');
    } catch (Throwable $e) {
        $row(false, 'The settings file can be read', 'There is a typing mistake near line ' . $e->getLine() . '. Every value needs quotes around it and a comma after it.');
    }
}
if ($config && $php && $pdo && $mb) {
    try {
        require_once "$folder/Crowd.php";
        require_once "$folder/Mail.php";
        require_once "$folder/Server.php";
        $server = new Server($config);
        $row(true, 'Connection to the database');
        try {
            $server->createTables();
            $row(true, 'Tables for players and results');
        } catch (Throwable $e) {
            $row(false, 'Tables for players and results', 'In cPanel > MySQL Databases add the user to the database again and tick ALL PRIVILEGES.');
        }
    } catch (Throwable $e) {
        $code = (int)$e->getCode();
        $row(false, 'Connection to the database', $code === 1045 ? 'The user name or password of the database is not right. Both names start with your cPanel name and _.'
            : ($code === 1044 || $code === 1049 ? 'The database name is wrong, or the user was not added to the database with ALL PRIVILEGES.' : "The database does not answer (code $code). Check db_host, it is usually localhost."));
    }
}
if ($config) {
    $safe = ($_SERVER['HTTPS'] ?? 'off') !== 'off' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    $here = ($safe ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? '') . rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/') . '/';
    $row($safe, 'Safe address (https)', 'Open this page with https:// in front. If that does not work, run "SSL/TLS Status" > "Run AutoSSL" in cPanel.');
    $row(rtrim((string)$config['site_url'], '/') . '/' === $here ?: null, 'site_url is the address of this page', "In config.server.php it should most likely be '$here'.");
    $row($config['mail_from'] !== '' ?: null, 'Letters for forgotten passwords', 'Not switched on. Write an email address made in cPanel in mail_from if you want them.');
}
$e = function ($text) { return htmlspecialchars((string)$text, ENT_QUOTES, 'UTF-8'); };
$bad = count(array_filter($rows, function ($r) { return $r[0] === false; }));
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Is the game ready?</title>
<style>body{font:17px/1.45 sans-serif;max-width:640px;margin:0 auto;padding:24px 16px;background:#fff8ee;color:#33203a}h1{font-size:26px}li{list-style:none;background:#fff;border:2px solid #33203a;border-radius:12px;padding:10px 14px;margin:8px 0}ul{padding:0}b::before{content:"✅ "}.no b::before{content:"❌ "}.hm b::before{content:"⚠️ "}p{margin:4px 0 0}a{color:#0b5f5b;font-weight:700}</style>
</head>
<body>
<h1><?= $bad ? "Not ready yet: $bad thing" . ($bad > 1 ? 's' : '') . ' to fix' : 'The game is ready' ?></h1>
<ul>
<?php foreach ($rows as [$ok, $what, $todo]) { ?>
<li class="<?= $ok === true ? 'ok' : ($ok === null ? 'hm' : 'no') ?>"><b><?= $e($what) ?></b><?= $todo === '' ? '' : '<p>' . $e($todo) . '</p>' ?></li>
<?php } ?>
<li id="closed" class="hm"><b>The app folder is closed to visitors</b><p>Checking…</p></li>
</ul>
<p><?= $bad ? 'Fix the first red line, then reload this page.' : '<a href="./">Open the game</a>. Now delete check.php from the server.' ?></p>
<script>
fetch('app/config.php', { cache: 'no-store' }).then((r) => {
  const li = document.getElementById('closed'), ok = r.status === 403 || r.status === 404;
  li.className = ok ? 'ok' : 'no';
  li.lastChild.textContent = ok ? '' : 'The server ignores app/.htaccess. Ask your hosting company to allow .htaccess files.';
});
</script>
</body>
</html>
