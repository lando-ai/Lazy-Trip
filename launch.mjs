import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const testing = process.env.LAZYTRIP_TEST_MODE === '1';
process.env.HOST = '127.0.0.1';
process.env.PORT = testing ? process.env.PORT || '5273' : '5273';
const url = 'http://127.0.0.1:' + process.env.PORT + '/';

await import('./server.mjs');
for (let attempts = 0; ; attempts++) {
  try {
    const response = await fetch(new URL('api/status', url), { signal: AbortSignal.timeout(500) });
    if (response.ok) break;
  } catch {}
  if (attempts >= 25) throw new Error('LazyTrip did not start. Open the launcher again.');
  await delay(200);
}
console.log('Open in your browser: ' + url);
console.log('Keep this window open while using LazyTrip.');
if (!testing) {
  const browser = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], {
    windowsHide: true,
    stdio: 'ignore',
  });
  browser.on('error', () => console.log('Please open the address above manually.'));
  browser.unref();
}
