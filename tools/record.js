// Makes a copy of the page that needs no House: node tools/record.js <folder> <its address> [record.json]
// Without the last one it asks the House on this computer. The copy only replays nights that really happened.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [out, address, saved] = process.argv.slice(2);
if (!out || !address?.endsWith('/')) throw new Error('Usage: node tools/record.js <folder> <address ending in /> [record.json]');
const WEB = join(import.meta.dirname, '..', 'web');
const home = saved ? JSON.parse(readFileSync(saved, 'utf8')) : await (await fetch('http://localhost:8080/api/home')).json();
if (home.test) throw new Error('This House is a test copy. A recording must come from the real one.');
if (!home.nights.length) throw new Error('No nights to record.');
mkdirSync(out, { recursive: true });
cpSync(WEB, out, { recursive: true });
writeFileSync(join(out, 'record.json'), JSON.stringify(home));
writeFileSync(join(out, '.nojekyll'), '');
let page = readFileSync(join(WEB, 'index.html'), 'utf8');
const swap = (a, b) => { if (!page.includes(a)) throw new Error(`Not in the page: ${a}`); page = page.replaceAll(a, b); };
swap('<meta charset="utf-8">', '<meta charset="utf-8"><meta name="one-note" content="recording">');
swap('https://one-note-house-cajyi.sprites.app/', address);
swap('Slip in a fifth.">', 'A recording of its real nights.">');
swap('href="/FiveSticks.woff2"', 'href="FiveSticks.woff2"');
swap('href="/style.css"', 'href="style.css"');
swap('src="/app.js"', 'src="app.js"');
writeFileSync(join(out, 'index.html'), page);
console.log(`${home.nights.length} nights of ${home.count}, up to night ${home.nights[0].number}, in ${out}`);
