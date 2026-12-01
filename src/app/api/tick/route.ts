import { processDue } from "@/lib/engine";
import { json, safe } from "@/lib/http";
import { pollInbox } from "@/lib/inbound";

export const maxDuration = 300;

/**
 * Called every minute by the scheduler (and by open dashboards). Safe to call any time.
 * 1. Reads new creator / manager replies from the mailbox and acts on them.
 * 2. Runs due reminders and no-response timeouts.
 * Replies go first, so a reply that has arrived is never overtaken by a reminder.
 */
const run = safe(async () => {
  const inbox = await pollInbox();
  const actions = await processDue();
  return json({ ok: true, inbox, actions });
});
export const GET = run;
export const POST = run;
