import { buildApp } from './app';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadConfig } from './config';

// Optional .env next to where the server is started (or ENV_FILE). Real environment variables win.
const envFile = resolve(process.env.ENV_FILE ?? '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const config = loadConfig();
const handle = await buildApp(config);
const addr = await handle.listen();
handle.app.log.info(
  { addr, db: config.dbPath, static: config.staticDir, llm: !!handle.llm?.available, debugMatches: config.debugMatches },
  `Last Lantern is lit — ${addr}`,
);

let closing = false;
async function shutdown(signal: string) {
  if (closing) return;
  closing = true;
  handle.app.log.info({ signal }, 'shutting down');
  const force = setTimeout(() => process.exit(1), 8000);
  force.unref();
  await handle.close();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
