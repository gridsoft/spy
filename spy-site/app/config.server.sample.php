<?php
/**
 * Settings for your own website.
 *
 * 1. Write your values between the quotes.
 * 2. Rename this file to config.server.php
 */
return [
    'db_host' => 'localhost',
    'db_name' => 'youraccount_spy',          // cPanel > MySQL Databases, with the part before _
    'db_user' => 'youraccount_game',         // the same, with the part before _
    'db_pass' => 'the password of that user',

    'site_url'  => 'https://example.com/',   // the exact address of the game
    'mail_from' => '',                       // for "forgotten password" letters, for example game@example.com (or leave empty)
];
