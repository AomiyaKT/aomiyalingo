import { execFile, execFileSync } from 'node:child_process';
// Local classroom preview. All student devices use this PC's LAN address.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { networkInterfaces, hostname } from 'node:os';
import { mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { database } from '../tests/database.mjs';
import worker from '../dist/server/index.js';

mkdirSync('output/nebuta-preview', { recursive: true });
const DB = database('output/nebuta-preview/classroom.sqlite');
// Private to the Windows user. Never write the configured password to the launch log.
function savedPassword() {
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) return;
  const file = join(process.env.LOCALAPPDATA, 'Aomiyalingo', 'nebuta-teacher.dpapi');
  if (!existsSync(file)) return;
  const shell = join(
    process.env.SystemRoot,
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe',
  );
  const command = [
    "$ErrorActionPreference='Stop'",
    // Do not inherit PowerShell 7 modules when launching Windows PowerShell.
    "$env:PSModulePath = Join-Path $PSHOME 'Modules'",
    '[Console]::OutputEncoding=[Text.Encoding]::UTF8',
    "$file = Join-Path $env:LOCALAPPDATA 'Aomiyalingo/nebuta-teacher.dpapi'",
    '$secret = Get-Content -LiteralPath $file -Raw | ConvertTo-SecureString',
    "[Console]::Write([System.Net.NetworkCredential]::new('', $secret).Password)",
  ].join('; ');
  const value = execFileSync(shell, ['-NoProfile', '-NonInteractive', '-Command', command], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 10000,
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  if (!value) throw new Error('Could not unlock the local teacher password.');
  return value;
}

const configuredPassword = process.env.TEACHER_PASSWORD || savedPassword();
const password = configuredPassword || randomBytes(6).toString('base64url');
const env = { DB, TEACHER_PASSWORD: password },
  port = Number(process.env.NEBUTA_PORT || 8796);
const addresses = () =>
  Object.entries(networkInterfaces())
    .sort(
      ([a], [b]) =>
        Number(/wi.?fi|wlan|wireless/i.test(b)) - Number(/wi.?fi|wlan|wireless/i.test(a)),
    )
    .flatMap(([, interfaces]) => interfaces)
    .filter((x) => x.family === 'IPv4' && !x.internal && !x.address.startsWith('169.254.'))
    .map((x) => x.address);
const server = createServer(async (req, res) => {
  try {
    const lan = addresses(),
      origin = 'http://' + req.headers.host,
      url = new URL(req.url, origin);
    const local = req.socket.remoteAddress === '127.0.0.1',
      allowed = ['localhost', '127.0.0.1', ...lan];
    if (!allowed.includes(url.hostname) || url.origin !== origin) {
      res.writeHead(403).end();
      return;
    }
    if (url.pathname === '/__preview/join-origin' && local) {
      res
        .writeHead(200, { 'content-type': 'application/json' })
        .end(JSON.stringify({ origin: 'http://' + (lan[0] || '127.0.0.1') + ':' + port }));
      return;
    }
    if (
      !local &&
      url.pathname.startsWith('/api/') &&
      !/^\/api\/(?:audio\/|student\/|race\/|recovery\/status$|admission$|class\/current$|join$)/.test(
        url.pathname,
      )
    ) {
      res.writeHead(403).end();
      return;
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 12000) {
        res.writeHead(413).end();
        return;
      }
      chunks.push(chunk);
    }
    const request = new Request(url, {
      method: req.method,
      headers: req.headers,
      ...(['GET', 'HEAD'].includes(req.method) ? {} : { body: Buffer.concat(chunks) }),
    });
    const result = await worker.fetch(request, env);
    res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(Buffer.from(await result.arrayBuffer()));
  } catch (error) {
    console.error(error.message);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});
const url = 'http://127.0.0.1:' + port + '/';
function openTeacher() {
  if (process.platform === 'win32' && process.argv.includes('--open'))
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url], (error) => {
      if (error) console.error('Open the teacher address in your browser.');
    });
}
server.on('error', async (error) => {
  if (error.code === 'EADDRINUSE') {
    try {
      const existing = await fetch('http://127.0.0.1:' + port + '/__preview/join-origin');
      if (existing.ok && (await existing.json()).origin) {
        openTeacher();
        console.log('The preview is already running: ' + url);
        return;
      }
    } catch {}
  }
  console.error(error.message);
  process.exitCode = 1;
});
server.listen(port, '0.0.0.0', () => {
  console.log('Teacher preview on ' + hostname() + ': ' + url);
  if (configuredPassword) console.log('Using the configured teacher password.');
  else console.log('Local teacher password: ' + password);
  openTeacher();
});
