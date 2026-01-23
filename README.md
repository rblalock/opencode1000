# OpenCode Runner

Spin up isolated [OpenCode](https://opencode.ai) coding sessions in Agentuity sandboxes. Each session gets its own environment with a cloned GitHub repo and running OpenCode server.

Video Here: https://x.com/rblalock/status/2014494798804140120

## Why

- **Isolated environments** - Each session runs in its own sandbox with dedicated resources
- **No local setup** - Clone any GitHub repo and start coding immediately in the cloud
- **Persistent sessions** - Sessions stay running (2hr idle timeout) so you can disconnect and reconnect
- **Web + CLI access** - Use the web UI or attach via `opencode attach <url>`

## How It Works

1. **Create a session** - Provide a GitHub repo (and optional token for private repos)
2. **Sandbox spins up** - Agentuity creates an isolated environment with git, gh CLI, and OpenCode pre-installed
3. **Repo clones & server starts** - The repo is cloned and OpenCode server launches automatically
4. **Connect** - Use the web UI link or attach from your terminal

```
┌─────────────┐     ┌─────────────────────────────────────────┐
│   Web UI    │────▶│           Agentuity Sandbox             │
│  (React)    │     │  ┌─────────────────────────────────┐    │
└─────────────┘     │  │  OpenCode Server (:4096)        │    │
                    │  │  └── cloned repo                │    │
┌─────────────┐     │  └─────────────────────────────────┘    │
│ opencode    │────▶│                                         │
│ attach      │     │  Resources: 2GB RAM, 2 CPU cores        │
└─────────────┘     │  Timeout: 2hr idle                      │
                    └─────────────────────────────────────────┘
```

## Usage

### Web UI

1. Open the app in your browser
2. Enter a GitHub repo (e.g., `owner/repo`)
3. Add a GitHub token if it's a private repo
4. Optionally add an initial prompt
5. Click "Create Session"
6. Once ready, click "Open Web UI" to access OpenCode

### CLI

Attach to a running session from your terminal:

```bash
opencode attach https://s<sandbox-id>.agentuity.run
```

## API

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/sessions` | GET | List all sessions |
| `/api/sessions` | POST | Create a new session |
| `/api/sessions/:id` | GET | Get session details |
| `/api/sessions/:id` | DELETE | Delete session and sandbox |

### Create Session

```bash
curl -X POST /api/sessions \
  -H "Content-Type: application/json" \
  -d '{
    "repo": "owner/repo",
    "githubToken": "ghp_xxx",
    "prompt": "optional initial prompt"
  }'
```

## Development

```bash
bun dev      # Start dev server at http://localhost:3500
bun build    # Build for production
bun deploy   # Deploy to Agentuity cloud
```

## Tech Stack

- **Runtime**: [Bun](https://bun.sh) + [Agentuity](https://agentuity.dev)
- **Frontend**: React 19 + Tailwind CSS
- **API**: Hono router with Zod validation
- **Storage**: Agentuity KV for session persistence
- **Sandboxes**: Agentuity cloud sandboxes with `opencode:latest` runtime
