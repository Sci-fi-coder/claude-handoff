# Claude Handoff

**Never lose your Claude context again.**

Claude Handoff is a Chrome extension that monitors your Claude.ai session usage and generates a structured Markdown summary of your conversation with one click — so you can seamlessly resume in a new session without losing context.

![Claude Handoff banner](icons/icon256.png)

---

## What it does

- **Session counter** — shows your current session usage % and exact reset time, directly in the Claude.ai interface (powered by Claude Counter)
- **One-click handoff** — generates a structured `.md` summary of your entire conversation using a free AI API
- **Auto-trigger** — automatically generates a handoff when your session crosses 90% (configurable), with a 5-second cancel window
- **Smart summarization** — sends your conversation to Groq (or another provider of your choice) and returns a structured document covering what was worked on, decisions made, code written, and a paste-ready resume prompt
- **Works with any LLM API** — Groq, OpenRouter, Google Gemini, Mistral, Together AI, OpenAI, or any custom OpenAI-compatible endpoint

---

## Installation

### From source (developer mode)

1. Download or clone this repository
2. Open Chrome and go to `chrome://extensions`
3. Toggle **Developer mode** ON (top-right corner)
4. Click **Load unpacked**
5. Select the `claude-handoff` folder
6. The extension appears in your toolbar — pin it by clicking the puzzle piece icon

### Add your Groq API key (free, takes 2 minutes)

Groq is the recommended provider — it's free, extremely fast, and the free tier is generous enough that it won't run out under normal usage.

1. Go to [console.groq.com](https://console.groq.com) and sign up (no credit card required)
2. Click **API Keys** in the left sidebar → **Create API Key**
3. Copy the key (it only shows once — paste it somewhere safe first)
4. In Chrome, click the Claude Handoff extension icon → **Settings** (or click ⚙ in the bar on claude.ai)
5. Select **Groq** as the provider (it's the default)
6. Paste your key in the **API Key** field
7. Click **Test API Key** to verify it works
8. Click **Save Settings**

That's it. You're ready to generate handoffs.

---

## How to use

1. Open any conversation on [claude.ai](https://claude.ai)
2. You'll see the session usage bar appear in the Claude interface showing your current usage % and reset time
3. When you want to save a handoff (or when approaching your limit):
   - Click **📄 Save Handoff** — the extension reads your conversation, sends it to Groq, and downloads a `.md` file to your Downloads folder
4. Open the `.md` file — it contains a full structured summary including what was worked on, decisions made, any code written, open questions, and a ready-made prompt to paste into your next Claude session

### Auto-handoff

When your session reaches 90% (configurable in settings), a countdown toast appears:

> *"Session limit approaching — generating handoff in 5s"*

You can cancel it within 5 seconds. Otherwise the handoff generates and downloads automatically.

---

## Output format

Each handoff `.md` file contains:

```
# Handoff Summary — [Chat Title]

Date · Model · Session Usage · Messages · Token count

## What We're Working On
## Current Status (Done / Pending)
## Key Decisions & Outputs
## Critical Context to Carry Forward
## Most Important Artifact (code snippet if applicable)
## Open Questions
## Resume Prompt  ← paste this into your next Claude session
```

---

## Supported API providers

| Provider | Free tier | Speed | Notes |
|----------|-----------|-------|-------|
| **Groq** ⭐ | Yes — very generous | Fastest | Recommended. Get key at [console.groq.com](https://console.groq.com) |
| OpenRouter | Yes (`:free` models) | Fast | One key, many models. [openrouter.ai](https://openrouter.ai) |
| Google Gemini | Yes — 1M tokens/day | Fast | [aistudio.google.com](https://aistudio.google.com) |
| Mistral AI | Yes (free plan) | Fast | [console.mistral.ai](https://console.mistral.ai) |
| Together AI | $5 free credit | Fast | [api.together.xyz](https://api.together.xyz) |
| OpenAI | No | Fast | Use if you already have a key |
| Custom | — | — | Any OpenAI-compatible endpoint (Ollama, LM Studio, etc.) |

All providers except Gemini use the OpenAI-compatible API format — switching is instant, just change the provider in settings.

---

## Settings

| Setting | Default | Description |
|---------|---------|-------------|
| Provider | Groq | Which AI API to use for summarization |
| API Key | — | Your provider API key (stored locally, never leaves your browser except to call the API) |
| Model | llama-3.1-8b-instant | Which model to use (click suggestions or type any model name) |
| Warning threshold | 75% | Session bar turns orange at this point |
| Auto-handoff threshold | 90% | Auto-generates handoff at this point |
| Enable auto-handoff | On | Toggle the automatic trigger |

---

## Privacy

- Your API key is stored in Chrome's local sync storage — it never goes anywhere except directly to the provider API you configured
- Your conversation is sent to the AI provider you choose for summarization — it is not sent to any other server
- No analytics, no tracking, no ads

---

## Built on

- [Claude Counter](https://github.com/ianmurphy1/claude-counter) — session tracking and reset timer (MIT license)
- [gpt-tokenizer](https://github.com/niieani/gpt-tokenizer) — token counting (MIT license)

---

## Contributing

PRs welcome. If you find a bug or want a feature, open an issue.

---

## License

MIT — see [LICENSE](LICENSE) for details.
