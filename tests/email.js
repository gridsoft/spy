// Checks email and forgotten passwords against a running TEST copy that saves its letters as files in a folder.
// Run:  node tests/email.js http://localhost:8080/ <folder with the letters>
const fs = require('fs'), path = require('path');
const [, , URL_, FOLDER] = process.argv;
let failed = 0, passed = 0;
const check = (what, ok, extra) => { if (ok) passed++; else { failed++; console.log('FAILED:', what, extra === undefined ? '' : JSON.stringify(extra)); } };
const run = String(Date.now()).slice(-6);
function browser() {
  let cookie = '';
  return async (action, data = {}, headers = {}) => {
    const res = await fetch(URL_ + 'api.php', { method: 'POST', headers: { 'Content-Type': 'application/json', cookie, ...headers }, body: JSON.stringify({ action, ...data }) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return res.json();
  };
}
const letters = () => fs.readdirSync(FOLDER).sort();
const read = (f) => {
  const raw = fs.readFileSync(path.join(FOLDER, f), 'utf8').replace(/\r\n/g, '\n'), cut = raw.indexOf('\n\n');
  return { head: raw.slice(0, cut), text: Buffer.from(raw.slice(cut), 'base64').toString('utf8') };
};
const tokens = (l) => [...l.text.matchAll(/#reset=([0-9a-f]{64})/g)].map((m) => m[1]);

(async () => {
  const a = browser(), phone2 = browser(), b = browser(), x = browser();
  const A = 'Ana ' + run, B = 'Бобан ' + run, MAIL = `ana${run}@example.com`;

  for (const bad of ['ana', 'ana@', 'a b@example.com', 'ana@example.com\r\nBcc: x@example.com', 'a@example.com,b@example.com', '"a,b"@example.com', 'ана@example.com', 'a'.repeat(250) + '@example.com']) {
    check('bad email refused: ' + bad.slice(0, 40), (await a('register', { name: A, password: 'correct horse', email: bad })).error === 'badEmail');
  }
  const reg = await a('register', { name: A, password: 'correct horse', email: ' ' + MAIL + ' ' });
  check('register with email', reg.me?.email === 'a•••@example.com', reg);
  check('register without email', (await b('register', { name: B, password: 'лозинка123' })).me?.email === null);
  check('email needs the password', (await b('email', { email: MAIL, password: 'wrong one' })).error === 'wrongPassword');
  check('add email later, shared by a family', (await b('email', { email: MAIL.toUpperCase(), password: 'лозинка123' })).me?.email === 'A•••@EXAMPLE.COM');
  check('a guest has no email to change', (await x('email', { email: MAIL, password: 'whatever' })).error === 'wrongLogin');
  check('second phone logs in', (await phone2('login', { name: A, password: 'correct horse' })).me?.name === A);
  check('the scoreboard never shows emails', !JSON.stringify((await x('board')).board).includes('@'));

  let before = letters();
  const unknown = await x('forgot', { email: `nobody${run}@example.com`, lang: 'mk' });
  check('unknown email: same answer, no letter', unknown.ok === true && letters().length === before.length, unknown);
  check('empty email', (await x('forgot', { email: '', lang: 'mk' })).error === 'badEmail');
  const known = await x('forgot', { email: MAIL, lang: 'mk' }, { 'X-Forwarded-Host': 'evil.example' });
  check('known email: same answer', JSON.stringify(known) === JSON.stringify(unknown));
  const fresh = letters().filter((f) => !before.includes(f));
  check('one letter', fresh.length === 1, fresh);
  const letter = read(fresh[0]), [ta, tb] = letter.text.indexOf(A) < letter.text.indexOf(B) ? tokens(letter) : tokens(letter).reverse();
  check('both players are in it', letter.text.includes(A) && letter.text.includes(B) && ta && tb && ta !== tb, letter);
  check('links go to our own address', (letter.text.match(/https?:\/\/\S+/g) || []).every((l) => l.startsWith(URL_ + '#reset=')), letter.text);
  check('Cyrillic is packed safely in the top lines', /^[\x00-\x7f]*$/.test(letter.head.replace(/^.*\n/, '')) && /Subject: =\?UTF-8\?B\?/.test(letter.head), letter.head);
  if (process.argv[4]) console.log(letter.head + '\n\n' + letter.text.replace(/[0-9a-f]{60}/g, '…'));

  check('made-up link', (await x('reset', { token: 'f'.repeat(64), password: 'new password' })).error === 'oldLink');
  check('short new password does not use up the link', (await x('reset', { token: ta, password: 'short' })).error === 'shortPassword');
  const twice = await Promise.all([1, 2, 3].map(() => browser()('reset', { token: ta, password: 'new password' })));
  check('the link works exactly once', twice.filter((r) => r.me?.name === A).length === 1 && twice.filter((r) => r.error === 'oldLink').length === 2, twice);
  check('other phones are logged out', (await phone2('me')).me === null && (await a('me')).me === null);
  check('old password is gone', (await a('login', { name: A, password: 'correct horse' })).error === 'wrongLogin');
  check('new password works', (await a('login', { name: A, password: 'new password' })).me?.name === A);

  check('remove the email', (await b('email', { email: '', password: 'лозинка123' })).me?.email === null);
  check('then the sent link is dead', (await x('reset', { token: tb, password: 'new password' })).error === 'oldLink');
  before = letters();
  await x('forgot', { email: MAIL, lang: 'en' });
  const english = letters().filter((f) => !before.includes(f)).map(read);
  check('English letter, only the player left', english.length === 1 && /Someone asked/.test(english[0].text) && tokens(english[0]).length === 1 && !english[0].text.includes(B), english);
  let last;
  for (let i = 0; i < 3; i++) last = await x('forgot', { email: MAIL, lang: 'en' });
  check('nobody gets flooded with letters', last.error === 'tooMany' && letters().length === before.length + 2, letters().length - before.length);
  check('delete', (await a('delete', { password: 'new password' })).me === null && (await b('delete', { password: 'лозинка123' })).me === null);
  check('links die with the account', (await x('reset', { token: tokens(english[0])[0], password: 'new password' })).error === 'oldLink');

  console.log(`${passed} checks passed, ${failed} failed.`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('STOPPED', e); process.exit(1); });
