# Daily update guide

The dashboard (`index.html`) renders entirely from two JSON files, so a daily update is a JSON edit plus a changelog entry. No build step.

| File | Purpose |
| --- | --- |
| `data/pqc-status.json` | Source of truth: chains, lifecycle stages, algorithm reference, one row per chain × component |
| `data/changelog.json` | One entry per meaningful change, newest dates first in the UI |
| `data/latest-update.json` | Copy for the "Latest Update" banner at the top of the site |
| `data/snapshots/` | Raw evidence snapshots (e.g. CoinGecko ranking used for chain selection) |
| `tools/validate.py` | Structural and reference checks; `--links` also checks every URL |

## Daily routine

1. **Scan the sources below** for anything new since `meta.last_updated`.
2. **Edit rows** in `data/pqc-status.json` that changed:
   - update `status`, `proposals[]` (label, url, status exactly as the source states it), `partial_mitigations[]`, `confirmed_solution`, `notes`, `sources[]`;
   - set that row's `last_checked` to today. Also bump `last_checked` on rows you re-verified without changes.
   - update the chain's `summary` / `headline_proposals` if the headline story changed.
3. **Add a changelog entry** to `data/changelog.json`: `{date, chain, type, summary, url}`. `type` is one of `proposal`, `status-change`, `implementation`, `plan`, `statement`, `context`, `correction`, `initial`.
4. Set `meta.last_updated` to today (YYYY-MM-DD, Asia/Singapore date is fine; be consistent).
5. If something substantive changed, rewrite `data/latest-update.json` (see below). If nothing changed, leave the previous banner alone.
6. Run `python3 tools/validate.py` (must print `OK`). Weekly, run `python3 tools/validate.py --links`.
7. Optional local preview: `python3 -m http.server 8000` then open http://localhost:8000.
8. Commit with a message like `data: 2026-12-05 daily scan (solana SIMD-xxxx, xrpl amendment vote)`.

## Latest Update banner

The site shows a "Latest Update" banner at the top, rendered from `data/latest-update.json`:

```json
{"date":"2026-12-07","label":"7 Dec 2026","markdown":"..."}
```

Rewrite this file **only when something substantive changed**, using today's Asia/Singapore date (`date` as YYYY-MM-DD, `label` like `7 Dec 2026`). If the daily scan found nothing new, leave the previous banner as-is (do not bump the date).

Write `markdown` in the same style as the daily summary:

- a short intro line (validation, last-checked, whether any status changed), then "Here's what was new:"
- one bold-labelled item per chain (`**Bitcoin:** …`); a chain with several points can use a bold heading and `- ` bullets
- plain full sentences
- source links set inline on descriptive words (`[bips PR #2398](https://…)`), never bare URLs
- supported markup only: `**bold**`, `[text](https://url)` links, `` `inline code` ``, `- ` bullet lists, and paragraphs

`tools/validate.py` checks the date format and that every markdown link is `https`.

## Status rules (keep these strict)

| Status | Use when |
| --- | --- |
| Confirmed solution | A PQ replacement is **activated on mainnet at protocol level** for that component. Testnets, devnets, opt-in apps and third-party vaults do not count (list them under `partial_mitigations`). |
| Proposed | A concrete design is public: BIP / EIP / BEP / TIP / SIMD / XLS / ZIP, an implementation PR, or an official core-team plan that **names the scheme**. |
| In research | Roadmap item, research post, prototype or announced intent with no named scheme or spec. |
| No solution | Shor-exposed and no public proposal found. Use `[{"label": "No public proposal found", "url": null, "status": "-"}]`. |
| Unknown | The primitive or plan cannot be verified from public sources (e.g. closed-source node software). |
| Not required | Only Grover-weakened with adequate output (≥256-bit hashes) or no cryptography at that stage. Never use for Shor-broken rows. |

Never invent proposal numbers, statuses or dates. If a number is only "reserved" or a PR is unmerged, say so. Prefer primary sources (spec, PR, official blog) over news; when only a third-party tracker documents a fact, cite it and say so in `notes`.

## Where to look

**Standards and cross-industry context**
- NIST PQC project and news: https://csrc.nist.gov/projects/post-quantum-cryptography (FIPS 203/204/205 final; watch FIPS 206 FN-DSA and HQC drafts; NIST IR 8547 transition timeline)
- NIST pqc-forum: https://groups.google.com/a/list.nist.gov/g/pqc-forum
- CISA / NSA PQC guidance and statements; IACR ePrint (https://eprint.iacr.org) for new cryptanalysis (lattice attacks, quantum resource estimates); CIRG statements (https://cirg.org)

**Per chain**
| Chain | Sources |
| --- | --- |
| Bitcoin | bitcoin-dev mailing list (https://groups.google.com/g/bitcoindev), BIPs repo PRs/commits for BIP-360/361 and new PQ BIPs (https://github.com/bitcoin/bips), Delving Bitcoin (https://delvingbitcoin.org) |
| Ethereum | https://pq.ethereum.org, EIPs repo (search "post-quantum", EIP-8483/8530/8051/8052/8355), https://ethresear.ch, https://leanroadmap.org, ACD call notes (https://github.com/ethereum/pm) |
| BNB Chain | BEPs repo PRs (https://github.com/bnb-chain/BEPs/pulls): BEP-707/713/708/736/726 and new companion BEPs; BNB Chain blog |
| XRP Ledger | XRPL-Standards discussions (#295), rippled PRs (#8815), amendment voting status (https://xrpl.org/resources/known-amendments), XRPL Foundation pages |
| Solana | SIMD repo (https://github.com/solana-foundation/solana-improvement-documents), Anza blog (https://www.anza.xyz/blog), solana.com news, Firedancer, Blueshift (Winternitz vault) |
| TRON | TIPs issues (https://github.com/tronprotocol/tips, TIP-899), java-tron releases, Nile testnet chain parameters (`getAllowFnDsa512` / `getAllowMlDsa44`), mainnet proposals on Tronscan |
| Zcash | ZIPs (https://zips.z.cash: ZIP 2005, ZIP 2007), Zcash forum, Shielded Labs (Epoch), Zakura/Bonsai |
| Hyperliquid | Docs (https://hyperliquid.gitbook.io/hyperliquid-docs), HIPs, official announcement channels, GitHub org |
| Dogecoin | dogecoin/dogecoin PRs/issues, Dogecoin Foundation libdogecoin repo (PQ commitments draft) |
| Monero | Monero Research Lab issues and meeting logs (https://github.com/monero-project/research-lab, https://github.com/monero-project/meta/issues), FCMP++ fork status |
| Polygon PoS | Bor PRs (https://github.com/0xPolygon/bor, PR #2516), PIPs forum (https://forum.polygon.technology), Polygon blog; watch for the promised early-2027 PQ roadmap |
| Tempo | Tempo blog and docs (https://tempo.com/blog, https://tempo.com/developers/docs), network upgrades/changelog, Commonware |

Secondary trackers useful for spotting news (verify against primary sources before editing): https://cryptoquantum.info, https://qdaycountdown.com.

## Adding a chain or stage

- **Chain:** append to `chains[]` (id, name, symbol, rank, mcap_bn, inclusion, consensus, summary, headline_proposals, last_checked) and add one row per applicable stage. Re-check the top-10 ranking monthly from CoinGecko and save a snapshot in `data/snapshots/`.
- **Algorithm:** append to `algorithms[]` with `impact` = `shor` | `grover` | `pq` and at least one source; reference it by `id` in rows.
- Stage ids are fixed (`keygen, signing, txhash, p2p, mempool, proposal, consensus, finality, state, bridges`); add new ones only with a matching UI review.
