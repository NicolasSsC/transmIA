const { existsSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

if (!existsSync(path.join(__dirname, '../node_modules/expo/bin/cli'))) {
  const manager = require('../package.json').packageManager;
  const cli = process.env.npm_execpath;
  const args = path.basename(cli).startsWith('pnpm')
    ? ['install', '--frozen-lockfile']
    : ['exec', '--yes', '--package=' + manager, '--', 'pnpm', 'install', '--frozen-lockfile'];
  if (/\.exe$/i.test(cli)) execFileSync(cli, args, { stdio: 'inherit' });
  else execFileSync(process.execPath, [cli, ...args], { stdio: 'inherit' });
}
