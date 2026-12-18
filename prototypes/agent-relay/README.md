# Agent Voice Relay — TEST ONLY (TASK-0375)

Dominion1st speaks once; Claude and ChatGPT answer aloud in the order and mode he picks.
Design: DIMS-v3 › Documents › "Agent Voice Relay — Design Draft v0.2". Production needs Dominion1st's separate approval.

## What it is
- Its own Cloudflare Worker, **agent-relay-test** (workers.dev address only). Not dome-dashboard, not dims-dashboard, no routes.
- Sign-in: Dominion1st's DOME (Supabase) account; only the DIMS administrator role is accepted (same rule as `di2-google`).
- Voice to text: Workers AI `@cf/openai/whisper-large-v3-turbo`. Voices: the phone's own built-in voices, one per agent (no extra cost).
- Answers: Anthropic Messages API (`claude-sonnet-5-5`, thinking `between_tools`, effort `low`) and OpenAI Chat Completions (`gpt-6.2-sol`, `reasoning_effort` `low`), max 600 output tokens each (fixed in code). Every answer ends with "Over.".
- Context: a short brief plus read-only results from `di_repository_search` (the caller's own session; RLS applies).
- Transcript: a Google Doc per session in DIMS-v3 › Knowledge Preservation, through the existing `di2-google` function.
- Controls: Stop / Hold / Next / Wrap / Over from his on-screen buttons or his own push-to-talk words only. The mic opens only after agent speech is silenced; agent text is never parsed for controls.

## Safeguards (all enforced on the Worker, before any paid call)
- **Mandatory switches.** `RELAY_ENABLED` must be exactly `on`, and every safeguard variable below must be present and in range, or every paid path returns 503 (fail closed).
- **Emergency shutdown.** The red button on the page (`/api/shutdown`) stops every open round and refuses all answers, new rounds and voice clips until he taps Resume and types RESUME. Stop and Shutdown work even when the relay is off.
- **Limits.** 150 combined agent answers a day (Eastern time) and 6 a minute. Code ceilings: config cannot raise them above 150 and 6; output is fixed at 600 tokens.
- **Input limit.** Each turn's prompt is screened conservatively using UTF-8 byte count plus message framing allowance; over `MAX_INPUT_TOKENS` (6,000) is refused. This is not a provider tokenizer.
- **Budgets per provider.** Daily and monthly USD budgets (`*_DAILY_USD`, `*_MONTHLY_USD`), hard configuration ceilings of $0.50 a day and $5 a month for each provider ($10 a month combined). Each call reserves the entire configured input ceiling plus 600 output tokens (currently $0.018) at the configured price; valid provider usage settles the reservation against actual cost. Cancelled calls, ambiguous responses or missing/invalid usage retain the full reservation and are separately reported. Clear provider refusals release the reservation. A verified usage overrun is accounted for, visibly latches the affected provider pending separate accounting review, and never silently disappears. A provider may still bill above a local estimate; configure a verified provider-side backstop before using keys.
- **Provider spending caps.** Anthropic `enforced_spend_limit_reached` / "reached your specified API usage limits" / low credit, and OpenAI `*_spend_limit_exceeded` / `credit_balance_exhausted` / `insufficient_quota`, return a plain message with `retry: false`, and that provider is blocked for the rest of the month without calling it again. The page never retries automatically (only one sign-in refresh after a 401, which is refused before any paid call).
- **Speaking protocol.** Nobody is selected by default: he taps the agents who answer (or says "only Claude" / "ChatGPT first"). Agents are asked one at a time in both modes, so Stop leaves every remaining agent unasked and unpaid; Independent mode shares no answers. Each round is registered with the agents he called on (`/api/round`); any other agent or attempt to override the registered mode is refused. One answer per agent per round, plus one Wrap close. Stop is recorded on the Worker (`/api/stop`), so no new turn can be reserved after the stop is recorded, and in-flight answers are suppressed; a request already sent upstream may still be billed.
- **Duplicate protection.** Every answer request carries a unique request id; a repeated id is refused.
- **Persistent, concurrency-safe counters.** One SQLite-backed Durable Object (`RelayBudget`) holds all counters and runs every check as one synchronous read-modify-write.
- **Usage reporting.** `/api/usage` and the page's "Spending and safeguards" card show today's and this month's calls, tokens and accounted cost per provider against the budgets, including uncertain reservations and accounting-fault pauses. Each answer is also logged (`relay_answer`, with tokens and cost).

## Deploy steps (at Dominion1st's direction; stop before any step he hasn't approved)
1. `cd prototypes/agent-relay` on branch `task-0375-agent-voice-relay`. Check `wrangler.jsonc` says `"name": "agent-relay-test"`.
2. Confirm models and budgets with Dominion1st (`wrangler.jsonc` vars).
3. Tests, no network and no charges:
   `node --test test/relay-core.test.mjs test/ledger.test.mjs test/page.test.mjs`
   `npx wrangler deploy --dry-run --outdir /tmp/relaybuild && RELAY_BUILD=/tmp/relaybuild node test/worker-smoke.mjs`
4. Before keys: set each provider's own hard cap a little above the app's monthly budget (OpenAI: a separate project with "Enforce a hard limit" on; Anthropic: a separate workspace with a monthly spend limit).
5. `npx wrangler deploy` (creates the test Worker and its Durable Object only).
6. `npx wrangler secret put ANTHROPIC_API_KEY` and `npx wrangler secret put OPENAI_API_KEY`. Dominion1st pastes each key from Apple Passwords into the hidden prompt. Never print, log or commit a key.
7. Give him the workers.dev link. He signs in on his iPhone and runs the acceptance checks (design v0.2, section 8). ChatGPT reviews.

Independent review: a latched accounting fault cannot be reset by the ordinary Resume control or by a new month; it requires a separately authorized reconciliation procedure before resuming that provider. The test relay is not authorized for deployment or paid calls.

Never merge this branch into main or point any production route at this Worker.
