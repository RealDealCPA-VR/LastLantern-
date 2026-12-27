// One-command developer start: game server (watch mode) + Vite client with HMR.
import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const procs = [
  { name: 'server', color: '\x1b[33m', cmd: 'pnpm', args: ['--filter', '@lastlantern/server', 'dev'], env: { NODE_OPTIONS: '--disable-warning=ExperimentalWarning' } },
  { name: 'web', color: '\x1b[36m', cmd: 'pnpm', args: ['--filter', '@lastlantern/web', 'dev'] },
];
const children = procs.map((p) => {
  const child = spawn(p.cmd, p.args, { shell: isWin, env: { ...process.env, ...(p.env ?? {}) } });
  const tag = `${p.color}[${p.name}]\x1b[0m `;
  const pipe = (stream, out) => {
    let buf = '';
    stream.on('data', (d) => {
      buf += d.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? '';
      for (const l of lines) out.write(tag + l + '\n');
    });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('exit', (code) => {
    process.stdout.write(`${tag}exited with ${code}\n`);
    shutdown();
  });
  return child;
});
console.log('\n  🏮  Last Lantern dev: open http://127.0.0.1:5173  (server on :8787)\n');
let down = false;
function shutdown() {
  if (down) return;
  down = true;
  for (const c of children) {
    if (isWin && c.pid) spawn('taskkill', ['/pid', String(c.pid), '/T', '/F'], { shell: true });
    else c.kill('SIGTERM');
  }
  setTimeout(() => process.exit(0), 500);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
