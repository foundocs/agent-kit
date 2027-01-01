import { readFile } from 'node:fs/promises';
import { registryJson } from './check-update.mjs';

// Check the installed release, even if a newer version is already available.
// Only the public package name goes over the wire. Model discovery stays local.
export async function modelMode(host, version, { fetcher = fetch, now = Date.now() } = {}) {
  if (!['codex', 'claude'].includes(host) || typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) return 'tiers';
  try {
    const pkg = await registryJson(fetcher, 'https://registry.npmjs.org/foundocs', 2000, 4 * 1024 * 1024);
    const time = pkg.time?.[version];
    if (pkg.name !== 'foundocs' || typeof time !== 'string') return 'tiers';
    const published = Date.parse(time);
    if (!Number.isFinite(published) || new Date(published).toISOString() !== time) return 'tiers';
    const age = now - published;
    return age >= 0 && age <= 30 * 86400000 ? 'families' : 'tiers';
  } catch {
    return 'tiers';
  }
}

if (import.meta.main) {
  let mode = 'tiers';
  try {
    const { version } = JSON.parse(await readFile(new URL('../release.json', import.meta.url), 'utf8'));
    mode = await modelMode(process.argv[2], version);
  } catch { /* Missing or unreadable install metadata. */ }
  console.log(mode);
}
