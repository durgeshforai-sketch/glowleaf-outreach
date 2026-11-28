import { processDue } from "@/lib/engine";
import { json, safe } from "@/lib/http";

export const maxDuration = 60;

/** Runs due reminders / no-response timeouts. Called by the scheduler and by open dashboards. Safe to call any time. */
const run = safe(async () => json({ ok: true, actions: await processDue() }));
export const GET = run;
export const POST = run;
