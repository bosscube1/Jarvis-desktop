# JARVIS Desktop User Guide

## What Is JARVIS Desktop?

JARVIS Desktop is a premium AI-powered overlay assistant for Windows 11. It appears as a transparent, always-on-top HUD (heads-up display) that lets you access apps, commands, widgets, AI chat, voice control, and live market data without leaving your workflow. Designed for XREAL AR glasses but equally at home on any monitor—think of it as an operating system layer that sits invisibly on top of your desktop until you need it.

## First Launch

When you start JARVIS Desktop:

1. **Boot sequence:** A brief animated startup screen appears (disable via Settings if preferred).
2. **Tray icon:** A small icon appears in your system tray (bottom-right). Right-click it to access Settings, exit, or restart the bridge.
3. **The overlay:** A fully transparent, click-through window appears across your display. You won't see anything until you interact with it.
4. **Status strip:** At the top of the overlay, a thin bar shows the clock, CPU/RAM usage, battery, and a microphone icon (when available).

**The overlay is click-through by default**—clicks pass straight through to your desktop. Hover over interactive elements (the status strip, widgets, etc.) and the overlay becomes clickable automatically. To manually pin interactivity for keyboard-heavy work, press `Ctrl+Alt+K` (or click the pin icon in the tray).

## Hotkeys Reference

| Hotkey | Action |
| --- | --- |
| `Ctrl+Space` | Open command palette (search apps & commands) |
| `Ctrl+Alt+J` | Show / hide the overlay |
| `Ctrl+Alt+K` | Pin / unpin interactive mode (press `Esc` to release) |
| `Ctrl+Alt+C` | Open AI chat panel |
| `Ctrl+Alt+V` | Start voice input (press again to stop listening) |

All hotkeys can be customized in Settings.

## Command Palette

Press `Ctrl+Space` to open the command palette—a fast, searchable command center.

**Features:**
- **Fuzzy search:** Type to find apps, commands, or widgets. Matches are highlighted and ranked by frequency.
- **App launcher:** Every Windows app and Microsoft Store app is indexed and searchable. Just type the name.
- **Built-in commands:** Launch the AI chat, open settings, switch themes, toggle overlay visibility, restart, quit.
- **Add widgets:** Type "Add Widget:" to see available widgets and add them to your overlay.
- **Keyboard navigation:** Use arrow keys to move between results, `Enter` to select, `Esc` to close.

Results are ranked by *frecency*—frequently used items bubble to the top, and recently used items get a boost.

## Widgets

Widgets are small, persistent windows on your overlay. Hover over any widget to see its controls: drag the header to move it, grab the corner to resize, or click the × to remove it.

**Adding widgets:** Open the command palette (`Ctrl+Space`) and type "Add Widget: " to see the list.

**Built-in widgets:**

- **Clock:** Displays the current time. Configure whether to show seconds in Settings.
- **Weather:** Live conditions and forecast for your location. Hover to reveal a search box; type a city name and press `Enter` to change location. Data is cached every 10 minutes.
- **System:** CPU, RAM, and GPU usage meters with a CPU sparkline. GPU stats require an NVIDIA GPU; the widget adapts if unavailable.
- **Notes:** A simple text box to jot down quick thoughts. Persists across restarts.
- **To-Do:** A task list. Check items off to mark them complete. Saved automatically.
- **Pomodoro:** A timer for focused work sessions. Set your interval (default: 25 minutes), press start, and an alert sounds when time's up. The timer survives app restarts.
- **Battery:** Shows your device's battery level and charging status (plugged in/draining).
- **Now Playing:** Current track, artist, artwork, and playback controls for Windows Media (Spotify, YouTube Music, etc.). Updates live.
- **Watchlist:** Live crypto prices (BTC, ETH, alt-coins). Click the `+` to add symbols. Hover a symbol's price to set a ⚑ price alert (fires as a spoken announcement). Pulls data from Binance or Bybit with automatic failover.
- **Chart:** Live candlestick chart for any symbol. Select a symbol and interval (1m to 1d), watch the candles update in real time.
- **Fear & Greed:** A gauge showing market sentiment (0–100), updated daily. Helps you gauge overall market psychology.
- **Funding:** Current perpetual contract funding rates and the next funding countdown. Useful if you trade futures.
- **Liquidations:** Rolling 1-hour long/short liquidation totals across crypto futures markets. See which side is being squeezed.
- **News:** An RSS feed of crypto news from CoinDesk, Cointelegraph, and Decrypt. Click any headline to open it in your browser.

## AI Chat

Press `Ctrl+Alt+C` (or say "open chat" to the voice input) to open the AI chat panel on the right side of your overlay.

**Providers:**
JARVIS supports six AI providers: Anthropic (Claude), OpenAI (GPT), Google (Gemini), OpenRouter (multi-model), Ollama (local), and LM Studio (local). You can switch providers in the chat settings.

**API keys:**
To use a cloud provider, enter your API key once in the chat settings. JARVIS encrypts it using Windows DPAPI and stores it locally—keys never leave your computer and never touch the internet beyond the provider's API.

**Chat features:**
- **Markdown rendering:** Code blocks, bold, italic, lists all render beautifully.
- **Syntax highlighting:** Code snippets are colored by language.
- **Conversation history:** Your messages and replies persist; click a past message to resume that thread.
- **Attachments:** 
  - 📋 **Clipboard:** Paste text or an image from your clipboard into the AI (e.g., "explain this code" or OCR an image).
  - 🖥 **Screen:** Send a screenshot to the AI for visual questions (e.g., "what's on my screen?" or "summarize this PDF").

**Local models:**
To use Ollama or LM Studio (CPU/GPU inference running on your machine):
1. Start Ollama or LM Studio and ensure it's listening on `localhost:11434` (Ollama default) or your configured port.
2. In the chat settings, select "Ollama" or "LM Studio" and set the base URL if needed.
3. Pick a model (e.g., `llama2` or `mistral`) and start chatting.

This is perfect for privacy-sensitive work or when offline.

## Voice

Press `Ctrl+Alt+V` or click the **MIC** icon in the status strip to start listening.

**Example voice commands:**
- "Open Spotify"
- "Set a timer for 5 minutes"
- "Take a screenshot"
- "Hide the overlay"
- "Summarize my screen"
- "Switch theme to amber"
- Any question or chat prompt (e.g., "What's the weather?" or "Explain quantum computing")

JARVIS listens until you pause (~0.8 seconds of silence), then processes your command:
- **Deterministic intents** (app launch, timer, screenshot, etc.) are handled immediately.
- **Everything else** goes to the AI, which speaks the reply out loud using a neural voice (English UK – Ryan by default, fallback to offline SAPI).

Voice replies are spoken only if you enable "Speak AI Replies" in Settings.

**Privacy requirement:** Windows' "Online speech recognition" must be enabled in Windows Settings > Privacy & Security > Speech. JARVIS uses this system service for dictation; if it's disabled, the voice button won't work. No audio is recorded or stored by JARVIS itself.

## Notifications

**Toasts:** Alerts pop up in a corner of your overlay (price alerts, timer done, message received, etc.). They auto-dismiss after 6 seconds (configurable in Settings).

**Notification center:** Click the **◔ bell icon** in the status strip (or the center icon) to view all recent notifications in one place.

**Do Not Disturb:** Enable this in Settings to silence all toasts and sounds (notifications are still logged). Useful during focused work or presentations.

**Downloads:** JARVIS watches your Downloads folder and announces new files as toasts (disable in Settings if preferred).

## Themes

JARVIS ships with 6 built-in themes:
- **Jarvis Blue** (default) — deep navy with cyan highlights
- **Obsidian** — dark, minimal
- **Emerald** — deep green
- **Amber** — warm gold
- **Magenta** — vibrant pink/purple
- **Monochrome** — pure black and white

**Switch themes:** Open the command palette (`Ctrl+Space`) and type "Theme: " to see the list, or customize appearance in Settings (glass opacity, blur, animation speed, reduce motion).

All UI components and widgets respect your chosen theme via CSS variables.

## XREAL Glasses

JARVIS is optimized for XREAL AR glasses. When you plug in your XREAL device:

1. It appears as an external display in Windows Display Settings.
2. In JARVIS Settings, set `overlay.display` to the XREAL display (usually display index 1 or the name "largest").
3. The overlay seamlessly moves to your glasses and anchors to the screen (XREAL One-series natively anchor via the X1 chip; no extra host tracking needed).

You can still run JARVIS on a regular monitor—the display setting is flexible.

## Troubleshooting

**Overlay won't show:**
- Check that `overlay.enabled` is `true` in Settings.
- Restart the app: tray icon > Restart.
- Logs are at `%APPDATA%\jarvis-desktop\logs`—check `main.log` for errors.

**Bridge offline (media widget shows "BRIDGE OFFLINE"):**
- The C# JarvisBridge sidecar crashed or failed to start.
- **Dev mode:** Run `npm run bridge:build` to rebuild it.
- Check the logs at `%APPDATA%\jarvis-desktop\logs`.
- Restart the app.

**Voice input doesn't work:**
- Ensure Windows "Online speech recognition" is enabled (Settings > Privacy & Security > Speech).
- Check that your microphone is connected and set as default in Windows Sound settings.
- If no mic is available, the MIC icon won't appear.

**Weather / News shows no data:**
- Check your internet connection (JARVIS requires internet to fetch weather and news).
- Weather uses Open-Meteo (free, no key required); News uses RSS feeds.
- Restart JARVIS to refetch.

**Chat says "No key":**
- You haven't entered an API key for the selected provider.
- Open the chat settings, select a provider (Anthropic, OpenAI, etc.), and paste your API key.

**Can't find logs:**
- Press `Win+R`, type `%APPDATA%\jarvis-desktop\logs`, and press Enter.
- Check `main.log` for the most recent errors.

---

For additional help or to report a bug, check the project repository or contact support.
