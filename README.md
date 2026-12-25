<div align="center">

<img src="assets/logo.svg" alt="EVIL-AI mini logo" width="72" height="72" />

# EVIL-AI

**VADER-GEM · The Architect**

Agentic TypeScript CLI and multi-user Telegram bot, routed through OmniRoute or OpenRouter.

[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Python](https://img.shields.io/badge/Python-3.9%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

[Overview](#overview) · [Features](#key-features) · [Quick Start](#quick-start) · [Configuration](#configuration) · [Commands](#commands) · [Security](#security-and-vault) · [Structure](#project-structure) · [License](#license)

</div>

---

## Overview

**EVIL-AI** ships two operator surfaces that share the same gateway settings:

| Surface | Runtime | Entry point | What it does |
|---------|---------|-------------|--------------|
| **Agentic CLI** | Node.js 18+ / TypeScript | `src/evil.ts` → `bin/evil.js` | Streaming chat, tool loop, personas, vault, background agents |
| **Telegram bot** | Python 3.9+ | `nvidia_api_chat.py` | Per-user chat, model presets, rate limits, optional allowlist |

Both talk to an OpenAI-compatible `/chat/completions` endpoint. Set `API_PROVIDER=omniroute` to use a local [OmniRoute](https://github.com/diegosouzapw/OmniRoute) gateway (`http://localhost:20128/v1` by default), with [OpenRouter](https://openrouter.ai/) as fallback when `OPENROUTER_API_KEY` is set. Set `API_PROVIDER=openrouter` to call OpenRouter directly.

Conversation memory is capped by `MAX_CONVERSATION_HISTORY` (default **40** messages). The CLI also applies `FETCH_TIMEOUT_MS` (default **60000**) to model and scrape requests.

---

## Key Features

| Feature | Detail |
|---------|--------|
| Streaming responses | CLI streams tokens live; the Telegram bot streams from the provider, then replies in chat |
| Provider failover | OmniRoute primary with OpenRouter fallback, or OpenRouter only |
| Model presets | CLI and Telegram both accept `/model 1`–`5`, plus any custom model or combo name |
| Balanced tool parser | CLI parses `● ToolName(...)` with balanced parentheses, so `)` inside JSON strings does not truncate arguments; fenced code blocks are ignored |
| Ask-first tools | CLI prompts before tool execution unless `/approve` is enabled for the session |
| Encrypted vault | CLI secrets stored with scrypt + AES-256-GCM |
| Personas | `/mode vader`, `arduino`, `redteam`, `reverse`, `ghost` |
| Background agents | `/agent spawn`, `list`, `status`, `kill` with a restricted tool allowlist |
| Telegram controls | Per-user memory, 15 requests / 60s rate limit, optional `ALLOWED_USER_IDS` |
| Windows launchers | `evil.bat` starts the Node CLI; `START_BOT.bat` prepares a venv and starts the bot |
| Docker | `docker-compose.yml` runs OmniRoute plus the Telegram bot |

---

## Quick Start

### Prerequisites

- Node.js **18+** and npm
- Python **3.9+** (Telegram bot)
- A Telegram bot token from [@BotFather](https://core.telegram.org/bots#botfather) for the bot
- OmniRoute running locally, **or** an [OpenRouter API key](https://openrouter.ai/keys)

### 1. Clone and install

```bash
git clone https://github.com/anshk025/evil-ai.git
cd evil-ai

npm install
npm run build

python -m venv .venv
# Windows: .venv\Scripts\activate
source .venv/bin/activate
pip install -r requirements.txt
```

### 2. Configure

```bash
cp .env.example .env
```

Edit `.env` with your gateway, keys, and optional vault / allowlist values. See [Configuration](#configuration).

### 3. Launch the CLI

```bash
npm start
# or
node bin/evil.js
```

On Windows, after `npm run build`:

```bat
evil.bat
```

Optional global binary:

```bash
npm link
evil
```

### 4. Launch the Telegram bot

```bash
python nvidia_api_chat.py
```

On Windows:

```bat
START_BOT.bat
```

`START_BOT.bat` creates `.env` from `.env.example` if needed, creates `.venv`, and installs Python packages only when `telegram`, `httpx`, or `dotenv` cannot be imported.

### Docker (Telegram bot + OmniRoute)

```bash
docker-compose up -d
docker-compose logs -f
docker-compose down
```

Compose starts the OmniRoute gateway on port `20128` and the VADER-GEM bot from the local `Dockerfile`, reading `.env`.

<details>
<summary>OmniRoute combos</summary>

OmniRoute can expose a named combo (for example `arduino-learn`) that routes across models:

1. Open `http://localhost:20128`.
2. Create a combo under **Combos / Routing**.
3. Set `MODEL_NAME` to that combo, or switch at runtime with `/model arduino-learn` (CLI) or `/model <combo-name>` (Telegram).

</details>

---

## Configuration

Copy [`.env.example`](.env.example) and fill in the values you need. The CLI loads `.env` from the current working directory (and nearby package paths). The bot loads `.env` through `python-dotenv`.

| Variable | Used by | Default | Purpose |
|----------|---------|---------|---------|
| `TELEGRAM_BOT_TOKEN` | Bot | — | Bot token from BotFather. Required to start the bot. |
| `API_PROVIDER` | CLI + bot | `omniroute` | `omniroute` or `openrouter` |
| `OMNIROUTE_BASE_URL` | CLI + bot | `http://localhost:20128/v1` | OmniRoute OpenAI-compatible base URL |
| `OMNIROUTE_API_KEY` | CLI + bot | `omniroute-default-key` | Bearer token for OmniRoute |
| `OPENROUTER_API_KEY` | CLI + bot | — | OpenRouter key; required when `API_PROVIDER=openrouter`, optional fallback otherwise |
| `MODEL_NAME` | CLI + bot | `deepseek/deepseek-chat` | Default model or OmniRoute combo |
| `BOT_NAME` | Bot | `VADER-GEM` | Display name in Telegram replies |
| `ALLOWED_USER_IDS` | Bot | unset (open) | Comma-separated numeric Telegram user IDs. When set, only those users can talk to the bot. |
| `EVIL_VAULT_KEY` | CLI | unset | Dedicated vault passphrase. If unset, the CLI warns and uses `.evil_vault.key`. |
| `MAX_CONVERSATION_HISTORY` | CLI + bot | `40` | Max messages kept in memory (minimum `2`) |
| `FETCH_TIMEOUT_MS` | CLI | `60000` | Timeout for CLI fetch calls (minimum `1000`) |

Advanced vault paths (optional, not in `.env.example`): `EVIL_VAULT_PATH` (default `.evil_vault.enc`) and `EVIL_VAULT_KEY_PATH` (default `.evil_vault.key`).

---

## Commands

### CLI

| Command | Action |
|---------|--------|
| `/help` | List CLI commands |
| `/model` | Show presets, or switch with `/model 1`–`5` or `/model <name>` |
| `/mode` | Show personas, or switch with `/mode vader` (also `arduino`, `redteam`, `reverse`, `ghost`) |
| `/tools` | List autonomous tools |
| `/status` | Session, model, persona, gateway, memory, approve, and voice state |
| `/clear` | Wipe conversation memory |
| `/vault` | `set`, `get`, `list` encrypted secrets |
| `/approve` | Toggle Ask First vs Auto-Approve (`/confirm` is an alias) |
| `/save <path>` | Write the last fenced code block (or full reply) to a file |
| `/run <cmd>` | Run a shell command (`!<cmd>` and `/exec` also work) |
| `/agent …` | `spawn "task"`, `list`, `status <id>`, `kill <id>` |
| `/matrix` | Open the Ink dashboard (`/tui`, `/dash`, `/dashboard`) |
| `/voice` | Toggle spoken replies (Windows TTS) |
| `/evolve <instruction>` | Ask the model to propose a concrete self-edit |
| `exit` / `quit` / `q` | Leave the CLI |

<details>
<summary>CLI model presets (`/model`)</summary>

| Key | Model / combo |
|-----|----------------|
| `1` | `arduino-learn` |
| `2` | `deepseek/deepseek-chat` |
| `3` | `google/gemini-2.5-flash` |
| `4` | `meta-llama/llama-3.3-70b-instruct` |
| `5` | `omni-auto` |

Any other `/model` argument is treated as a custom model or combo name.

</details>

<details>
<summary>CLI tools</summary>

The model requests tools as `● ToolName({...})`. The operator is prompted unless auto-approve is on.

**Workspace:** `ReadFile`, `WriteFile`, `EditFile`, `RunCommand`, `ListDir`, `GrepSearch`

**Recon helpers:** `PortScan`, `SubdomainEnum`, `WebScrape`, `ExtractPayload`, `HardwarePinout`

**Desktop (Windows):** `ScreenCapture`, `MouseMove`, `MouseClick`, `KeyboardType`, `KeyPress`, `GetMousePos`

**Agents and runtime:** `AgentSpawn`, `AgentList`, `AgentStatus`, `AgentKill`, `AgentMatrix`, `SelfEvolve`, `SpeakText`, `SynthesizeAudio`, `VoiceClone`

Background agents may only use: `ReadFile`, `WriteFile`, `EditFile`, `RunCommand`, `ListDir`, `GrepSearch`, `PortScan`, `SubdomainEnum`, `WebScrape`, `ExtractPayload`, `HardwarePinout`, `AgentList`, `AgentStatus`.

Use recon and command tools only on systems you own or are authorized to test.

</details>

### Telegram

| Command | Action |
|---------|--------|
| `/start` | Reset that user's session and show the active model |
| `/help` | Capabilities and current engine specs |
| `/model` | Show presets, or switch with `/model 1`–`5` or `/model provider/model-name` |
| `/status` | Provider, model, user id, memory count, rate limit |
| `/clear` | Wipe that user's conversation memory |
| `/whoami` | Identity and engine summary |

<details>
<summary>Telegram model presets (`/model`)</summary>

| Key | Model |
|-----|--------|
| `1` | `deepseek/deepseek-chat` |
| `2` | `google/gemini-2.5-flash` |
| `3` | `meta-llama/llama-3.3-70b-instruct` |
| `4` | `anthropic/claude-3.5-sonnet` |
| `5` | `omni-auto` |

Presets are per user and last for the bot process lifetime.

</details>

---

## Security and Vault

**Secrets stay local.** `.env`, `.evil_vault.enc`, `.evil_vault.key`, and vault temp files are gitignored. Never commit tokens or passphrases.

**Vault crypto (CLI).** `/vault` stores a JSON object in `.evil_vault.enc`:

- Key derivation: **scrypt** (`N=16384`, `r=8`, `p=1`, 32-byte key) with a random 16-byte salt
- Encryption: **AES-256-GCM** with a random 12-byte IV and auth tag
- Writes are atomic (temp file + rename) with mode `0600`
- A wrong passphrase fails closed and does **not** overwrite the existing vault

Set a dedicated passphrase in `.env` using the commented `EVIL_VAULT_KEY` line from [`.env.example`](.env.example). Do not commit that value.

```text
/vault set <key> <value>
/vault get <key>
/vault list
```

If `EVIL_VAULT_KEY` is empty, the CLI prints a warning and reads or creates `.evil_vault.key`. Prefer the env passphrase on any shared machine.

**Telegram access.** Leave `ALLOWED_USER_IDS` unset for open access, or set a comma-separated allowlist. The bot also rate-limits each user to **15** messages per **60** seconds.

**CLI tool prompts.** New sessions start in Ask First mode. `/approve` switches the session to Auto-Approve. Background agents skip the prompt but can only call the allowlisted tools above.

**Parser safety.** Tool calls inside fenced Markdown code blocks are ignored, so example snippets are not executed.

---

## Project Structure

```text
evil-ai/
├── assets/logo.svg           # Mini mark used in this README
├── src/
│   ├── evil.ts               # Agentic CLI
│   ├── parseToolCalls.ts     # Balanced ● ToolName(...) parser
│   ├── vault.ts              # scrypt + AES-256-GCM vault
│   └── ui/                   # Ink dashboard components
├── bin/                      # Compiled CLI output (`npm run build`)
├── nvidia_api_chat.py        # Telegram bot
├── scripts/
│   ├── test-parser-vault.mjs
│   └── test-model-endpoint.mjs
├── evil.bat                  # Windows CLI launcher
├── START_BOT.bat             # Windows bot launcher
├── .env.example
├── package.json
├── requirements.txt
├── Dockerfile
├── docker-compose.yml
├── LICENSE
└── README.md
```

Useful scripts:

```bash
npm run build    # compile TypeScript to bin/
npm start        # run the CLI
npm run dev      # ts-node src/evil.ts
npm test         # build, parser/vault tests, Python syntax check
```

---

## License

Released under the [MIT License](LICENSE).

<div align="center">

<sub>EVIL-AI · VADER-GEM · The Architect</sub>

</div>
