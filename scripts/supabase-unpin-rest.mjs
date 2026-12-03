// `supabase link` saves the hosted project's service versions in supabase/.temp/
// so `supabase start` can run the same ones locally. The hosted PostgREST reports
// a version (e.g. "v17.1") that has no published Docker image, so the pull fails
// and the local stack won't start. Remove that pin so the CLI uses its own
// default PostgREST image.
import { rmSync } from 'node:fs';

rmSync(new URL('../supabase/.temp/rest-version', import.meta.url), { force: true });
