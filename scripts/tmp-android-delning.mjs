// Tillfällig kontroll: delar från den riktiga appen i en Android-emulator.
import { execFileSync } from 'node:child_process';

const PKG = 'se.auroramedia.honsgarden';
const run = (args, encoding = 'utf8') => execFileSync('adb', args, { encoding, maxBuffer: 1e8 });
const sh = (command) => { try { return run(['shell', command]); } catch (error) { return `${error.stdout ?? ''}${error.stderr ?? ''}`; } };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let failed = false;
const check = (name, ok, detail = '') => { if (!ok) failed = true; console.log(`KONTROLL ${ok ? 'OK  ' : 'FEL '} ${name}${detail ? ` | ${detail}` : ''}`); };

function photo(name) {
  const png = run(['exec-out', 'screencap', '-p'], 'buffer').toString('base64');
  console.log(`BILDSTART ${name}`);
  for (let i = 0; i < png.length; i += 4000) console.log(`B64 ${png.slice(i, i + 4000)}`);
  console.log(`BILDSLUT ${name}`);
}

let socket;
let id = 0;
async function connect() {
  const pid = sh(`pidof ${PKG}`).trim();
  run(['forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`]);
  const pages = await (await fetch('http://127.0.0.1:9222/json/list')).json();
  const page = pages.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
  socket = new WebSocket(page.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]*/, 'ws://127.0.0.1:9222'));
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  return page.url;
}
function evaluate(expression) {
  const mine = ++id;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.removeEventListener('message', listen); reject(new Error(`Inget svar: ${expression.slice(0, 80)}`)); }, 15000);
    function listen({ data }) {
      const message = JSON.parse(data);
      if (message.id !== mine) return;
      clearTimeout(timer); socket.removeEventListener('message', listen);
      const { result, exceptionDetails } = message.result ?? {};
      if (exceptionDetails) reject(new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)); else resolve(result?.value);
    }
    socket.addEventListener('message', listen);
    socket.send(JSON.stringify({ id: mine, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true, userGesture: true } }));
  });
}
async function until(name, probe, ms = 45000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try { last = await probe(); if (last) return last; } catch (error) { last = error.message; }
    await sleep(700);
  }
  photo(`stopp-${name}`);
  throw new Error(`Hann inte: ${name} (${last})`);
}
const button = (text) => `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)})`;
const press = (text) => evaluate(`(() => { const b = ${button(text)}; if (!b || b.disabled) return false; b.click(); return true; })()`);
const top = () => sh('dumpsys activity activities').split('\n').filter((line) => /topResumedActivity|ResumedActivity:/.test(line)).map((line) => line.trim()).join(' ');
const menuOpen = () => /Chooser|Resolver/i.test(top());
const status = () => evaluate(`document.querySelector('[role=dialog] [role=status][aria-live=polite]')?.textContent ?? null`);
function screenTexts() {
  sh('uiautomator dump /sdcard/ui.xml');
  const xml = sh('cat /sdcard/ui.xml');
  return [...xml.matchAll(/<node [^>]*?text="([^"]*)"[^>]*?resource-id="([^"]*)"[^>]*?package="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)]
    .map(([, text, res, pkg, desc, x1, y1, x2, y2]) => ({ text: text || desc, res, pkg, x: (+x1 + +x2) / 2, y: (+y1 + +y2) / 2 }))
    .filter((node) => node.text);
}

try {
  sh('settings put global window_animation_scale 0; settings put global transition_animation_scale 0; settings put global animator_duration_scale 0');
  sh('wm size 720x1560; wm density 320');
  run(['install', '-r', '-g', 'android/app/build/outputs/apk/debug/app-debug.apk']);
  sh('logcat -c');
  sh(`am start -W -n ${PKG}/.MainActivity`);
  await until('appen startar', async () => connect());
  await sleep(4000);

  console.log('WebView:', await evaluate('navigator.userAgent'));
  check('WebView saknar egen delning', await evaluate(`!('share' in Navigator.prototype)`));
  check('appen har fått navigator.share', await evaluate(`typeof navigator.share === 'function' && typeof navigator.canShare === 'function'`));

  await evaluate(`location.href = 'https://localhost/demo'`).catch(() => {});
  await until('provflocken', () => evaluate(`!!${button('Dela månadsbild')}`));
  await press('Dela månadsbild');
  await until('bilden', () => evaluate(`(() => { const b = ${button('Dela bild')}; return !!b && !b.disabled && !!document.querySelector('[role=dialog] img'); })()`));
  check('appen visar Dela bild', true);
  check('appen visar ingen nedladdning', await evaluate(`!${button('Spara bild')}`));
  await evaluate(`${button('Dela bild')}.scrollIntoView({ block: 'center' })`);
  await sleep(800);
  photo('1-appen');

  // Avbryt
  await press('Dela bild');
  await until('delningsmenyn', () => menuOpen(), 20000);
  await sleep(5000);
  check('Androids delningsmeny öppnas', menuOpen(), top().slice(0, 160));
  photo('2-delningsmeny');
  const intents = sh('dumpsys activity activities').split('\n').filter((line) => /android\.intent\.action\.(CHOOSER|SEND)/.test(line)).map((line) => line.trim());
  console.log('INTENT', [...new Set(intents)].slice(0, 4).join('\nINTENT '));
  const nodes = screenTexts();
  console.log('MENYN VISAR', nodes.map((node) => node.text).join(' | ').slice(0, 900));
  sh('input keyevent 4');
  await until('menyn stängs', () => !menuOpen(), 10000);
  await sleep(1500);
  check('avbruten delning ger inget besked', (await status()) === '', JSON.stringify(await status()));

  const files = sh(`run-as ${PKG} ls -l cache/delning`).trim();
  console.log('CACHE', files);
  const name = files.split('\n').at(-1).split(' ').at(-1);
  const png = run(['exec-out', 'run-as', PKG, 'cat', `cache/delning/${name}`], 'buffer');
  check('filen är en hel PNG', png.subarray(1, 4).toString() === 'PNG' && png.subarray(-8, -4).toString() === 'IEND',
    `${name}, ${png.readUInt32BE(16)} × ${png.readUInt32BE(20)}, ${png.length} byte`);

  // Årsbilden är 1080 × 1920 och över 1 MB. Prova en som är minst lika stor.
  await evaluate(`(async () => {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
    const x = c.getContext('2d'); const d = x.createImageData(1080, 1920);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = 200 + Math.random() * 40; d.data[i + 1] = 190 + Math.random() * 20; d.data[i + 2] = 180; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0);
    const b = await new Promise((r) => c.toBlob(r, 'image/png'));
    window.__storlek = b.size; window.__delning = 'väntar'; window.__start = performance.now();
    navigator.share({ files: [new File([b], 'honsar-2026.png', { type: 'image/png' })], title: 'Mitt hönsår 2026', text: 'Mina höns' })
      .then(() => { window.__delning = 'delad'; }, (e) => { window.__delning = e.name + ' ' + e.message; });
    return true;
  })()`);
  await until('delningsmenyn för stor bild', () => menuOpen(), 30000);
  await sleep(4000);
  photo('6-stor-bild');
  const big = run(['exec-out', 'run-as', PKG, 'cat', 'cache/delning/honsar-2026.png'], 'buffer');
  const size = await evaluate('window.__storlek');
  check('stor bild sparas hel', big.length === size && big.subarray(-8, -4).toString() === 'IEND', `${big.length} av ${size} byte`);
  sh('input keyevent 4');
  const bigResult = await until('svar för stor bild', () => evaluate(`window.__delning !== 'väntar' && window.__delning`), 10000);
  check('avbruten stor bild ger AbortError', bigResult.startsWith('AbortError'), bigResult);

  // Dela till en app
  await press('Dela bild');
  await until('delningsmenyn igen', () => menuOpen(), 20000);
  await sleep(4000);
  const wanted = ['Messages', 'Gmail', 'Photos', 'Drive', 'Messaging', 'Bluetooth', 'Maps', 'Chrome'];
  const targets = screenTexts();
  const target = wanted.map((text) => targets.find((node) => node.text === text)).find(Boolean);
  check('menyn har en app att välja', !!target, target?.text ?? targets.map((node) => node.text).join(' | ').slice(0, 400));
  if (target) {
    sh(`input tap ${target.x} ${target.y}`);
    await sleep(9000);
    console.log('MOTTAGARE', top().slice(0, 200));
    photo('3-mottagaren');
    sh(`am start -n ${PKG}/.MainActivity`);
    await sleep(3000);
    check('appen bekräftar delningen', (await until('besked', status, 15000)) === 'Bilden lämnad till delningen.', await status());
    photo('4-tillbaka');
  }

  // Dela en länk
  await evaluate(`window.__delning = 'väntar'; navigator.share({ title: 'Annons', text: 'Färska ägg', url: location.href }).then(() => { window.__delning = 'delad'; }, (e) => { window.__delning = e.name; }); true`);
  await until('delningsmenyn för länk', () => menuOpen(), 20000);
  await sleep(4000);
  photo('5-lank');
  const linkTexts = screenTexts().map((node) => node.text).join(' | ');
  console.log('LÄNKMENYN VISAR', linkTexts.slice(0, 500));
  check('länken pekar på webben', /honsgarden\.se/.test(linkTexts) && !/localhost/.test(linkTexts));
  sh('input keyevent 4');
  check('avbruten länkdelning ger AbortError', (await until('svar', () => evaluate(`window.__delning !== 'väntar' && window.__delning`), 10000)) === 'AbortError');
} catch (error) {
  check('hela flödet', false, error.message);
}
console.log('LOGG', sh('logcat -d -s AndroidRuntime:E Capacitor:E Capacitor/Console:E').split('\n').slice(-25).join('\nLOGG '));
process.exit(failed ? 1 : 0);
