# YARATHĒKĒ read-along audio (served copies)

These are the copies the site serves. Originals live in Google Drive:
Dominion1st Graphics › "YARATHĒKĒ audio — read-along recordings" (folder 1JFx-pbsyoT3bNRpKdpDDhGR66QBxUtlD),
per DIMS-POL-0005 (Drive holds originals; GitHub holds only what the site serves).

| Teaching | Section | Files | Source |
|---|---|---|---|
| DIMS-TEACH-0088 — Embracing Our Identity as Kings | Introduction | `DIMS-TEACH-0088/introduction.mp3`, `introduction.words.json` | ElevenLabs with-timestamps, eleven_multilingual_v2, voice "Dominion1st Teaching Voice", one request, 2,802 characters, 2:09 (2026-11-29) |

`*.words.json` is reshaped from the ElevenLabs per-character `alignment` (which reproduces the sent text exactly):
one entry per word — `[word, start_s, end_s, sentence_index, paragraph_index]`.
`manifest.json` lists which teaching sections have a recording; `../read-along.js` reads it.
