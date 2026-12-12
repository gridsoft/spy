// Makes the pictures Facebook shows for shared results: spy-site/assets/share/<city>-<stars>.jpg and game.jpg.
// Run it again after adding a city. It needs Chrome and the puppeteer-core package.
// Run:  node tests/share-pictures.js http://localhost:8080/ spy-site/assets/share
const fs = require('fs'), path = require('path');
const puppeteer = require(require.resolve('puppeteer-core', { paths: [process.cwd(), process.env.PUPPETEER || __dirname] }));
(async () => {
  const [url, folder] = process.argv.slice(2);
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const p = await b.newPage();
  await p.goto(url, { waitUntil: 'load' });
  const cities = await p.evaluate(() => STAGES.length);
  fs.mkdirSync(folder, { recursive: true });
  for (const [c, s] of [[0, 0], ...Array.from({ length: cities * 4 }, (_, i) => [(i >> 2) + 1, i & 3])]) {
    const data = await p.evaluate(async (c, s) => (await Share.wide(c, s)).toDataURL('image/jpeg', .84), c, s);
    fs.writeFileSync(path.join(folder, c ? `${c}-${s}.jpg` : 'game.jpg'), Buffer.from(data.split(',')[1], 'base64'));
  }
  console.log(cities * 4 + 1, 'pictures');
  await b.close();
})();
