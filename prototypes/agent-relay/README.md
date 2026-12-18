# Agent Voice Relay — TEST ONLY (TASK-0375)

Dominion1st speaks once; Claude and ChatGPT answer aloud in the order and mode he picks.
Design: DIMS-v3 › Documents › "Agent Voice Relay — Design Draft v0.2". Production needs Dominion1st's separate approval.

## What it is
- Its own Cloudflare Worker, **agent-relay-test** (workers.dev address only). Not dome-dashboard, not dims-dashboard, no routes.
- Sign-in: Dominion1st's DOME (Supabase) account; only the DIMS administrator role is accepted (same rule as `di2-google`).
- Voice to text: Workers AI `@cf/openai/whisper-large-v3-turbo`. Voices: the phone's own built-in voices, one per agent (no extra cost).
- Answers: Anthropic Messages API (`ANTHROPIC_MODEL`) and OpenAI Chat Completions (`OPENAI_MODEL`), max 600 output tokens each.
- Context: a short brief plus read-only results from `di_repository_search` (the caller's own session; RLS applies).
- Transcript: a Google Doc per session in DIMS-v3 › Knowledge Preservation, through the existing `di2-google` function.
- Controls: Stop / Hold / Next / Wrap / Over from his on-screen buttons or his own push-to-talk words only. The mic opens only after agent speech is silenced; agent text is never parsed for controls.

## Deploy steps (Claude Code, at Dominion1st's direction; stop before any step he hasn't approved)
1. `cd prototypes/agent-relay` on branch `task-0375-agent-voice-relay`. Check `wrangler.jsonc` says `"name": "agent-relay-test"`.
2. Confirm the model names with Dominion1st: `ANTHROPIC_MODEL` (default `claude-sonnet-5-5`) and `OPENAI_MODEL` (empty until he picks one; ChatGPT stays off until it is set).
3. `node --test test/relay-core.test.mjs`, then `npx wrangler deploy --dry-run --outdir /tmp/relaybuild`, stub the `.html` import in the bundle, and `node test/worker-smoke.mjs`.
4. `npx wrangler deploy` (creates the test Worker only).
5. `npx wrangler secret put ANTHROPIC_API_KEY` and `npx wrangler secret put OPENAI_API_KEY`. Dominion1st pastes each key from Apple Passwords into the hidden prompt. Never print, log or commit a key.
6. Give him the workers.dev link. He signs in on his iPhone and runs the acceptance checks (design v0.2, section 8). ChatGPT reviews.

Never merge this branch into main or point any production route at this Worker.
