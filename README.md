# Context Window Plugin for Google Antigravity

A lightweight, zero-dependency UI sidecar plugin for **Google Antigravity Desktop** that monitors:

- **5-Hour Limit (`5h Limit`) & Weekly Limit (`Weekly Limit`)**: primary quota dashboard aggregating Gemini Models usage across local conversations (with Claude/GPT tracked separately), **Plan presets** (`Free`, `Google AI Plus`, `Google AI Pro`, `Google AI Ultra`), exact `"Resets in"` sync + 1-click **"Just reset"**, **`% left` anchoring & delta calibration**, and persistent **Quota History** across cycles (`1% ≈ tokens` comparison).
- **Compact Active-Chat Context Strip**: lightweight 1-line bar at the top showing the current chat's Context Window usage (`%`, `used / limit`, Cache Hit %, and compaction alert) without cluttering the quota dashboard.
- **Floating Mini Bar**: compact 2-row always-available window (`http://127.0.0.1:47890/mini`) displaying active-chat Context Window + live `5h` and `7d` quota remaining/reset timers.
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
Antigravity does not expose a local API for server-side account quota percentages. On first launch (or anytime in **Settings (`⚙`)**), select the plan matching your **Models & Usage** page to prefill estimated reference targets in effective tokens (`uncached input + output`):

| Plan | 5h Reference | Weekly Reference (`5×`) | Note |
| --- | ---: | ---: | --- |
| **Free** | `1.75M` | `8.75M` | Base tier (`1×`) |
| **Google AI Plus** | `3.5M` | `17.5M` | `2×` Free limits |
| **Google AI Pro** | `7M` | `35M` | `4×` Free limits |
| **Google AI Ultra** | `35M` | `175M` | `5×` Pro (`20×` Free) limits |

For higher accuracy on your account and model mix:
1. Choose your plan on the welcome screen (or switch plans anytime under **Settings (`⚙`)**).
2. Switch to **5h Limit** or **Weekly Limit** and open **Settings (`⚙`)**.
3. Enter the remaining time from Antigravity's **Usage** popup under **Sync "Resets in"**.
4. Enter your current **`% left`** under **Anchor to Usage "% left"** — it locks `% left` right away against your current token count without changing your selected plan, and refines slope automatically on a second entry later in the same cycle.

## Requirements
- Google Antigravity Desktop (with Node.js available in PATH for the sidecar)
- Cross-platform (`Windows`, `macOS`, `Linux`); Mini Bar pop-out uses Edge/Chrome `--app` mode when available.
