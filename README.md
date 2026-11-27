# Hatzarcade-pages

Public mirror of the playable games from the private
[`Hatzarcade`](https://github.com/jwoehatz/Hatzarcade) repo, served by GitHub
Pages at **https://jwoehatz.github.io/Hatzarcade-pages/**.

- `index.html` — arcade landing page (one card per game)
- `<game>/` — the playable build of each game, nothing else

## Rules

- This repo is a **publish target only** — never edit game code here. The
  private Hatzarcade repo is the single source of truth; `scripts/publish-pages.sh`
  there copies builds into a checkout of this repo and pushes.
- Only what the browser loads gets published: no design docs, no tests, no
  skills, no internal notes.
- When a game is added or removed in Hatzarcade, the landing page and the
  root directory page (`jwoehatz.github.io`) are updated in the same change.

MSP-Sim, Rollout, and Rollout v2 are private-only and must not be republished.
