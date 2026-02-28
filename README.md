# 🤖 OpenProject AI Manager

A Node.js/TypeScript CLI tool that uses local Ollama LLMs to intelligently plan sprints
and push approved work packages to OpenProject. Runs on Raspberry Pi, connects to a
remote Ollama instance on a separate Ubuntu machine. Fully offline — no cloud AI.

---

## Architecture

```
Raspberry Pi (ARM)          Ubuntu Machine (i7, 32GB, 8GB GPU)
┌─────────────────┐         ┌──────────────────────────────┐
│  Node.js CLI    │──HTTP──▶│  Ollama (0.0.0.0:11434)      │
│  openproject-   │         │  - qwen3:8b (planning)        │
│  ai-manager     │         │  - qwen2.5-coder:1.5b (class) │
└────────┬────────┘         └──────────────────────────────┘
         │
         ▼
   OpenProject (REST API v3)
```

---

## Setup

### 1. Clone & Install

```bash
git clone https://github.com/youruser/openproject-ai-manager.git
cd openproject-ai-manager
npm install --ignore-scripts
```

### 2. Configure

```bash
cp config/config.example.json config/config.json
# Fill in your OpenProject URL, API key, Ollama host, developer info
```

```bash
cp .env.example .env
# Fill in env vars (optional — config.json is the primary source)
```

### 3. Expose Ollama on Ubuntu machine

```bash
# On Ubuntu — edit Ollama systemd service or set env var:
OLLAMA_HOST=0.0.0.0 ollama serve

# Or via systemd override:
sudo systemctl edit ollama
# Add:
# [Service]
# Environment="OLLAMA_HOST=0.0.0.0"

sudo systemctl restart ollama
```

### 4. Pull required models (on Ubuntu)

```bash
ollama pull qwen3:8b
ollama pull qwen2.5-coder:1.5b
ollama pull nomic-embed-text:latest
```

### 5. Add your tasks

Edit `input/tasks.csv`:

```csv
title,description,type,priority,labels
Fix login timeout,Users get logged out after 2 mins,Bug,High,auth
Add dark mode toggle,Toggle theme in settings,Feature,Normal,ui
```

### 6. Build

```bash
pnpm build
```

---

## Commands

| Command        | Description                                                  |
| -------------- | ------------------------------------------------------------ |
| `pnpm dry-run` | Plan sprint, show preview, save JSON — no OpenProject writes |
| `pnpm start`   | Full pipeline: classify → plan → review → push               |

### Raspberry Pi memory safety

The scripts in package.json already include `--max-old-space-size=256`.
For manual runs:

```bash
node --max-old-space-size=256 dist/index.js --dry-run
```

---

## Human-in-the-Loop Approval

Before any work packages are pushed to OpenProject, the tool will:

1. Display a **colored sprint summary** in the terminal
2. Highlight **risk-flagged tasks** (crypto, JWT, auth) in red
3. Present 3 choices:
   - ✅ **Approve** — push to OpenProject immediately
   - ✏️ **Edit** — modify `output/dry-run-preview.json`, then re-review
   - ❌ **Cancel** — exit without changes

The dry-run JSON is always saved to `output/dry-run-preview.json` before approval.

---

## Agents

| Agent                 | Model              | Mode        | Purpose                                   |
| --------------------- | ------------------ | ----------- | ----------------------------------------- |
| `taskClassifierAgent` | qwen2.5-coder:1.5b | `/no_think` | Maps tasks to src/ folders and phases     |
| `planningAgent`       | qwen3:8b           | `/think`    | Full sprint planning with capacity gating |

---

## Project Context

`config/authchain-context.md` is injected as the system prompt on every Ollama call.
It contains the project DNA: folder map, phase rules, security constraints, and
sprint decision logic. Edit this file to adapt the tool to any project.

---

## GitHub Actions Secrets

Set these in your repository settings:

| Secret                 | Description                         |
| ---------------------- | ----------------------------------- |
| `OPENPROJECT_API_KEY`  | Your OpenProject admin API key      |
| `OPENPROJECT_BASE_URL` | e.g. `https://your-openproject.com` |
| `OLLAMA_HOST`          | e.g. `http://192.168.1.100:11434`   |

---

## Gitignore Policy

| File                          | Committed?             |
| ----------------------------- | ---------------------- |
| `config/config.json`          | ❌ Never (has secrets) |
| `config/config.example.json`  | ✅ Yes                 |
| `config/authchain-context.md` | ✅ Yes                 |
| `.env`                        | ❌ Never               |
| `output/`                     | ❌ Never               |

---

## License

MIT
