# Applyer Extension

Applyer is a Chrome-compatible Manifest V3 extension that reads structured résumé data, scans job application forms, and auto-fills factual answers or generates tailored responses with an OpenAI-compatible API. Use this guide to install, configure, and test the extension locally.

## Prerequisites
- Chromium-based browser with Manifest V3 support (Chrome, Edge, Brave, Arc). Firefox is not yet supported.
- OpenAI-compatible API endpoint (e.g., OpenAI, Azure OpenAI, z.ai, ChatGLM proxy) and a valid API key.
- Résumé text ready to paste into the extension.

## Installation
1. Clone or copy the repository to a local folder.
2. Open `chrome://extensions` (or `edge://extensions`, etc.).
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the project root directory (the folder containing `manifest.json`).
5. Confirm the extension appears in the list. Pin it to the toolbar for quick access if desired.

## Initial Configuration
1. Click the Applyer toolbar icon to open the popup.
2. Paste your résumé text into the **Resume** textarea and click **Save**. The parsed contact info, summary, skills, and recent experience appear in the **Detected Details** panel for quick verification.
3. Under **LLM Settings**, provide:
   - `Endpoint URL`: e.g., `https://api.openai.com/v1/chat/completions`.
   - `API Key`: your provider token (stored locally inside Chrome storage).
   - `Model` (optional): defaults to `gpt-3.5-turbo` if left blank.
   - `Default Style`: select the tone used for generated answers.
4. Click **Save Settings**.

## Using Applyer on a Job Form
1. Navigate to a job application page with form fields.
2. Click the popup’s **Fill This Page** button, or use per-field controls:
   - **Retry** generates a new answer for that field.
   - **Rewrite** rephrases the current text.
   - **Style** opens a tone picker (Simple, Confident, Friendly, Creative, Formal).
   - **Clear** resets the field and removes highlights.
3. Factual fields (name, email, phone, etc.) auto-fill from stored résumé facts. Narrative questions trigger an LLM request that respects detected word/character limits.
4. Use the popup’s **Undo** button (or per-field Clear) to revert AI changes. Applyer maintains tab-scoped history stacks to support multi-field undo.

## Troubleshooting & Tips
- If generation fails, the field is outlined in red. Hover to see the error tooltip; recheck API credentials or provider status.
- The options page (`chrome-extension://<id>/src/options/index.html`) shows the raw résumé and structured JSON snapshot. Use it to debug parsing issues.
- To adjust allowed tones, default style, or résumé data, revisit the popup and save changes. Settings persist locally.
- All data stays on-device (Chrome storage). No form is auto-submitted.

## Development Notes
- Source code lives under `src/` with modules for `background`, `content`, `popup`, `options`, and `common` utilities.
- Background requests use the browser’s `fetch`, so the configured endpoint must be CORS-accessible.
- For rapid iteration, keep the Extension page open and click **Reload** after edits. Content script changes require a page refresh; background/popup updates load immediately after reload.

## Next Steps
- Integrate rate limiting or batching if your provider enforces strict quotas.
- Add automated tests (e.g., with Puppeteer) to simulate form fills.
- Extend the résumé parser to support PDF uploads or additional sections when you’re ready.
