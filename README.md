# Post-Quantum Readiness Tracker

A vendor-neutral, static dashboard tracking how major blockchains are preparing for quantum computers: which cryptographic algorithms each chain uses at every step of a transaction's life (key generation → signing → hashing → P2P → mempool → block production → consensus → finality → state commitments → bridges/ZK), whether **Shor's algorithm breaks** them or **Grover's algorithm weakens** them, what has been **proposed**, and whether anything is **confirmed** on mainnet.

- `index.html` + `assets/`: the site (vanilla JS, no build step, no trackers, dark/light theme; only external request is Google Fonts (Inter, JetBrains Mono) with system-font fallback)
- `data/pqc-status.json`: all data (rows carry source links and `last_checked` dates)
- `data/changelog.json`: daily update log
- `data/latest-update.json`: copy for the Latest Update banner at the top of the site
- `UPDATE_GUIDE.md`: how the daily scan updates the data
- `tools/validate.py`: data validator (`python3 tools/validate.py [--links]`)

## Run locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

(Opening `index.html` directly from disk won't work because browsers block `fetch` of local files.)

## Publish on GitHub Pages

Settings → Pages → Build and deployment → *Deploy from a branch* → `main` / `(root)`. The `.nojekyll` file makes Pages serve the files as-is.

## Disclaimer

Informational only, not security or financial advice. Statuses summarise public sources as of each row's `last_checked` date; always follow the linked primary sources.
