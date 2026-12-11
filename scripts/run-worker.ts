// Run the job worker once from the CLI (local dev without cron).
import { runWorker } from "../src/lib/jobs/worker";
runWorker(4, 55_000).then((r) => { console.log(JSON.stringify(r, null, 2)); process.exit(0); }, (e) => { console.error(e); process.exit(1); });
