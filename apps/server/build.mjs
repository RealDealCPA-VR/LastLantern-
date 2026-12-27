// Bundles the server and the workspace packages it uses into dist/index.js.
// The server's npm dependencies (fastify, socket.io, zod, …) stay external and load from node_modules.
import { build } from 'esbuild';
import { readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

rmSync(new URL('./dist', import.meta.url), { recursive: true, force: true });

// Only the server's own npm dependencies stay external; anything a workspace package pulls in
// (e.g. @noble/hashes) is bundled, because it is not resolvable from apps/server/node_modules.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const own = Object.keys(pkg.dependencies ?? {}).filter((d) => !d.startsWith('@lastlantern/'));
const isOwn = (p) => own.some((d) => p === d || p.startsWith(`${d}/`));

const externalNpm = {
  name: 'external-npm',
  setup(b) {
    b.onResolve({ filter: /^[^./]/ }, (args) => {
      if (args.kind === 'entry-point' || /^[A-Za-z]:[\\/]/.test(args.path)) return undefined;
      if (args.path.startsWith('node:') || isOwn(args.path)) return { path: args.path, external: true };
      return undefined; // workspace TS and their deps are inlined
    });
  },
};

await build({
  entryPoints: [fileURLToPath(new URL('./src/index.ts', import.meta.url))],
  outfile: fileURLToPath(new URL('./dist/index.js', import.meta.url)),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: true,
  legalComments: 'none',
  plugins: [externalNpm],
  logLevel: 'info',
});
