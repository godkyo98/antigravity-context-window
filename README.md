# Context Window Plugin for Google Antigravity

A lightweight, zero-dependency UI sidecar plugin for **Google Antigravity Desktop** that monitors:

- **Multi-Account Quota Profiles**: switch between Google accounts in 1 click (or add a new profile starting *"From now"* / *"From 5h cycle start"*) — each account owns isolated time intervals, independent `5h` & `Weekly` reset timers, `% left` calibration, and history without polluting your primary account's weekly cycle.
- **Dual Quota Pools (`Gemini` & `Claude / GPT`)**: `5h Limit` & `Weekly Limit` dashboards with separate pool switcher, **Plan presets** (`Free`, `Google AI Plus`, `Google AI Pro`, `Google AI Ultra`), exact `"Resets in"` sync + Weekly **"Reset at"** backfill + **"Just reset"**, **1-point & delta `% left` calibration**, per-conversation **quota `%` impact** & cycle share bars, and persistent **Quota History** across cycles (`1% ≈ tokens` comparison).
- **Compact Active-Chat Context Strip**: lightweight 1-line bar at the top showing the current chat's Context Window usage (`%`, `used / limit`, Cache Hit %, compaction alert) plus a live **`5h X%`** (`C·5h X%`) badge showing how much of the 5-hour quota limit the active conversation is consuming.
- **Floating Mini Bar & Settings Sheet**: compact 2-row always-available window (`http://127.0.0.1:47890/mini`) that auto-switches between Gemini (`5h`/`7d`) and Claude/GPT (`C·5h`/`C·7d`) based on the active chat, plus a floating overlay **Settings (`⚙`)** sheet organized into **Quota** and **Chat & App** tabs.
- **Global Agent Reply Language**: built-in `PreInvocation` hook lets you switch Antigravity Agent's reply/planning language (`Auto`, `Tiếng Việt`, `English`, `日本語`, `한국어`, `中文`) globally from Settings without per-project `GEMINI.md` files.
- **Obsidian Earth & Light Themes**: automatically follows Antigravity / OS Light & Dark mode (`Auto`), featuring a warm brown-black + platinum-gold dark theme (`Obsidian Earth`) and a clean light theme, plus optional custom wallpaper URL.

## Install

### Option 1: Antigravity CLI
```bash
agy plugin install https://github.com/godkyo98/antigravity-context-window
```

### Option 2: Manual Install
Clone into your global Antigravity plugins directory:
- **Windows:** `git clone https://github.com/godkyo98/antigravity-context-window.git %USERPROFILE%\.gemini\config\plugins\context-window`
- **macOS / Linux:** `git clone https://github.com/godkyo98/antigravity-context-window.git ~/.gemini/config/plugins/context-window`

Then open **Customizations → Plugins** in Antigravity, ensure **Context Window** is enabled, and open **Context Window** from the **`+` / Toggle** menu in the top-right Auxiliary Pane.

## Notes on Plans & Calibration
Antigravity does not expose a local API for server-side account quota percentages. On first launch (or anytime in **Settings (`⚙`)**), select the plan matching your **Settings > Agent > Usage** page to prefill estimated reference targets in effective tokens (`uncached input + output`):

| Plan | Gemini 5h | Gemini 7d | Claude/GPT 5h | Claude/GPT 7d | Notes |
| --- | ---: | ---: | ---: | ---: | --- |
| **Free** | `— (No 5h limit)` | `~1M` | `—` | `— (Not available)` | Empirical (`~750K–970K` / week on `Gemini 4 Hydrogen High`) |
| **Google AI Plus** | `5M` | `20M` | `500K` | `1M` | Estimated |
| **Google AI Pro** | `10M` | `40M` | `750K` | `1.75M` | Measured Gemini `~38.1M` / week; Claude/GPT estimated |
| **Google AI Ultra** | `50M` | `200M` | `3.5M` | `8.75M` | Estimated (`5× Pro`) |

For higher accuracy on your account and model mix:
1. Choose your plan on the welcome screen (or switch plans anytime under **Settings (`⚙`) → Quota**).
2. Pick **Gemini** or **Claude / GPT** on the quota hero switcher, and choose **5h Limit** or **Weekly Limit** (**Free** accounts automatically hide `5h Limit` and `Claude / GPT` because Free only includes the Weekly Gemini pool).
3. Open **Settings (`⚙`)** to enter **"Resets in"** from Antigravity's **Usage** popup (the `5h` timer auto-renews on your first prompt after expiry — **Free** accounts use Weekly-only mode automatically; **Weekly** also includes a **"Reset at"** time backfill if the weekly quota resets early).
4. Enter your current **`% left`** under **Anchor to Usage "% left"** — it anchors immediately, automatically estimates your real pool ceiling when usage is `≥ 8%` on full cycles (skipping 1-point extrapolation on mid-cycle alt accounts so presets stay accurate), and refines the slope on subsequent entries in the same cycle.

## Requirements
- Google Antigravity Desktop (with Node.js available in PATH for the sidecar)
- Cross-platform (`Windows`, `macOS`, `Linux`); Mini Bar pop-out uses Edge/Chrome `--app` mode when available.
