// The Supabase CLI creates its containers with `--restart unless-stopped`, so
// Docker Desktop brings the whole local stack back every time the machine
// boots. Switch every container of this project to `--restart no` so the stack
// only runs when started by hand (`npm run db:start`).
import { execFileSync } from 'node:child_process';

const project = 'dearfabrics'; // project_id in supabase/config.toml

const ids = execFileSync(
  'docker',
  ['ps', '-aq', '--filter', `label=com.supabase.cli.project=${project}`],
  { encoding: 'utf8' },
)
  .split(/\s+/)
  .filter(Boolean);

if (ids.length === 0) {
  console.log(`No Supabase containers found for "${project}".`);
} else {
  execFileSync('docker', ['update', '--restart=no', ...ids], { stdio: 'ignore' });
  console.log(`Disabled auto-start on ${ids.length} Supabase container(s).`);
}
