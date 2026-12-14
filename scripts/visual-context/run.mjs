// Loopback-only synthetic browser laboratory. Does not load .env or application runtime.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

if (process.argv.length > 2) throw new Error('No live/source/URL arguments accepted');
const candidates = [process.env.A0_BROWSER_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean);
let executable;
for (const candidate of candidates) { try { await access(candidate); executable = candidate; break; } catch {} }
if (!executable) throw new Error('Chrome/Edge unavailable; set A0_BROWSER_PATH to a local browser executable');
const bundle = await build({ entryPoints: [join(dirname(fileURLToPath(import.meta.url)), 'browser.mjs')],
  bundle: true, write: false, platform: 'browser', format: 'esm' });
const profile = await mkdtemp(join(tmpdir(), 'flaneur-a0-synthetic-'));
let browser, timer, finish, rejectResult;
const result = new Promise((resolveResult, reject) => { finish = resolveResult; rejectResult = reject; });
const server = createServer(async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; img-src blob: data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'");
  if (request.method === 'GET' && request.url === '/') {
    response.setHeader('Content-Type', 'text/html');
    response.end('<!doctype html><html><head><title>Flaneur A0 synthetic laboratory</title></head><body><script type="module" src="/browser.js"></script></body></html>');
  } else if (request.method === 'GET' && request.url === '/browser.js') {
    response.setHeader('Content-Type', 'text/javascript'); response.end(bundle.outputFiles[0].text);
  } else if (request.method === 'POST' && request.url === '/result') {
    let body = '';
    for await (const part of request) { body += part; if (body.length > 50_000) { response.writeHead(413); response.end(); return; } }
    try { const report = JSON.parse(body); response.end('ok'); finish(report); }
    catch { response.writeHead(400); response.end(); }
  } else { response.writeHead(404); response.end(); }
});
try {
  await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
  const port = server.address().port;
  browser = spawn(executable, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions',
    `--user-data-dir=${profile}`, `http://127.0.0.1:${port}/`], { stdio: 'ignore', windowsHide: true });
  browser.on('error', rejectResult);
  browser.on('exit', code => { if (code !== null) rejectResult(new Error('Synthetic browser exited before result')); });
  timer = setTimeout(() => rejectResult(new Error('Synthetic browser did not complete in 45 seconds')), 45_000);
  const report = await result;
  console.log(JSON.stringify(report, null, 2));
  if (report.failed || report.stage !== 'A0_SYNTHETIC_ONLY') process.exitCode = 1;
} catch (error) {
  console.error(JSON.stringify({ status: 'failed', code: error.message })); process.exitCode = 1;
} finally {
  clearTimeout(timer);
  if (browser && browser.exitCode === null) {
    await new Promise(resolveExit => { browser.once('exit', resolveExit); browser.kill(); setTimeout(resolveExit, 3000).unref(); });
  }
  server.closeAllConnections(); await new Promise(resolveClose => server.close(resolveClose));
  // Only remove the exact newly-created profile under the operating-system temp directory.
  const target = resolve(profile), base = resolve(tmpdir());
  if (dirname(target) === base && target.startsWith(join(base, 'flaneur-a0-synthetic-'))) {
    await rm(target, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
}
