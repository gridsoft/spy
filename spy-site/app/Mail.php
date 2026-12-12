<?php
declare(strict_types=1);

/** The one letter the game sends. It goes out through the web server's own mail. */
class Mail
{
    const TEXTS = [
        'mk' => [
            'game'    => 'Шпион низ светот',
            'subject' => 'Нова лозинка за „Шпион низ светот“',
            'top'     => "Здраво!\n\nНекој побара нова лозинка за играта „Шпион низ светот“. Допри ја врската и избери нова лозинка. Врската важи 1 час.",
            'player'  => 'Играч',
            'bottom'  => "Ако не си ти, не прави ништо. Лозинката останува иста.",
        ],
        'en' => [
            'game'    => 'Spy around the world',
            'subject' => 'New password for “Spy around the world”',
            'top'     => "Hello!\n\nSomeone asked for a new password for the game “Spy around the world”. Tap the link and choose a new password. The link works for 1 hour.",
            'player'  => 'Player',
            'bottom'  => "If it was not you, do nothing. Your password stays the same.",
        ],
    ];

    /** @param array<string,string> $links player name => link */
    public static function newPassword(string $from, string $to, array $links, string $lang): void
    {
        $t = self::TEXTS[$lang] ?? self::TEXTS['mk'];
        $text = $t['top'];
        foreach ($links as $name => $link) {
            $text .= "\n\n{$t['player']}: $name\n$link";
        }
        $text .= "\n\n{$t['bottom']}\n";
        $word = function (string $s): string { // Cyrillic is not allowed as it is in the top lines of an email
            return mb_encode_mimeheader($s, 'UTF-8', 'B', "\r\n");
        };
        $sent = mail($to, $word($t['subject']), chunk_split(base64_encode($text)), [
            'From'                      => $word($t['game']) . " <$from>",
            'MIME-Version'              => '1.0',
            'Content-Type'              => 'text/plain; charset=utf-8',
            'Content-Transfer-Encoding' => 'base64',
            'Auto-Submitted'            => 'auto-generated',
        ], '-f' . $from);
        if (!$sent) {
            error_log('Spy game: the web server did not accept the password email. Check mail_from in config.server.php.');
        }
    }
}
