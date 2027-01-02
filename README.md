<p align="center">
  <img src="public/logo.png" alt="Journey Logo" width="120" />
</p>

<h1 align="center">Journey</h1>

<p align="center">
  <strong>Universal Goal Engine, Local Web Portal & Model Context Protocol (MCP) Server</strong>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@ziuus/journey"><img src="https://img.shields.io/npm/v/%40ziuus%2Fjourney" alt="npm version" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="License" /></a>
</p>

<p align="center">
  Journey is a local-first goal tracking and mastery engine with a Next.js web portal and a built-in MCP server. The MCP server persists skill-tree and goal updates in a local JSON file (<code>~/.journey/data/roadmap.json</code>). The portal and MCP are intended to share this data; that interoperability is not yet verified in the current source.
</p>

> Building this in the open — if it saves you time, a star helps others find it.
> Found a bug, or have an idea? [Open an issue](https://github.com/ziuus/journey/issues).
> Bug reports and goal-tree / MCP ideas welcome.

---

<p align="center">
  <img src="public/preview-home.png" alt="Journey Home Portal Overview" width="880" style="border-radius: 12px;" />
</p>

<br/>

<p align="center">
  <img src="public/preview-tree.png" alt="Journey Goal Tree Graph View" width="880" style="border-radius: 12px;" />
</p>

---

## System Architecture

```
┌─────────────────────────────────────────────────────────┐
│                   Journey Web Portal                    │
│                (http://localhost:6161)                  │
│   • Home Overview          • Execution Dashboard        │
│   • Goal Tree Graph        • 24 Preset Themes           │
└────────────────────────────┬────────────────────────────┘
                             │ reads & writes
┌────────────────────────────▼────────────────────────────┐
│            ~/.journey/data/roadmap.json                 │
│        (User's Local Goal & Mastery Data)               │
└────────────────────────────▲────────────────────────────┘
                             │ MCP / Stdin-Stdout
┌────────────────────────────┴────────────────────────────┐
│             AI Assistants & MCP Clients                 │
│ (Claude Code, OpenCode, Hermes, Cursor, Windsurf, etc.) │
└─────────────────────────────────────────────────────────┘
```

---

## Core Capabilities

- **Local-First & Private**: Personal data remains stored locally at `~/.journey/data/roadmap.json`. Requires no external databases, account creation, or cloud services.
- **Model Context Protocol (MCP)**: Native `journey-mcp` executable exposing JSON-RPC 2.0 tools (`get_roadmap`, `add_goal`, `update_item_status`) for seamless AI integration.
- **24 Theme Color Combos**: Includes 24 harmonized color theme presets (*Dracula, Nord, Gruvbox, Tokyo Night, Monokai, Rosé Pine, Synthwave, Catppuccin, Cyberpunk, and Clean Light/Dark*) with automatic YIQ text contrast adjustment.
- **Algorithmic Execution Engine**: Evaluates task priority, career ROI, and dependencies to synthesize daily focus items and surface blocked goals on the Dashboard.
- **Interactive Goal Graph**: Visual node tree interface allowing direct inline node creation, deletion, status updates, and track filtering.
- **Density Scaling**: Toggle between *Comfortable* and *Compact* layout densities for different display sizes.

---

## Quick Start


### 1. Installation

**Release status:** The published npm version `0.1.13` predates the launcher and persistence safeguards described here. Do not use that version to launch the portal or access private roadmap data. A newer release must be independently verified before using these installation templates. Until then, use a reviewed source checkout with disposable test data.

Once a newer release containing the verified fixes is available, install or upgrade to that exact version (replace `<verified-version>` before running):

```bash
npm install -g '@ziuus/journey@<verified-version>'
```

### 2. Launch Portal

With a verified installation, start the background web service:

```bash
journey
```

After the server reports readiness, navigate to `http://127.0.0.1:6161`. The launchers bind only to IPv4 loopback, do not open a browser automatically, and do not initialize or change roadmap files. The MCP server initializes its selected user directory on first use.

---

## Interface Guide

| View | Path | Primary Purpose |
|---|---|---|
| **Overview** | `/` | Track-by-track accordion hierarchy, global progress statistics, search filtering. |
| **Dashboard** | `/dashboard` | Algorithmic focus recommendation engine, high-ROI target lists, dependency warning panels. |
| **Goal Tree** | `/tree` | Full-screen interactive DAG node graph view with live node editing tools. |
| **Settings** | `/settings` | Theme selector (24 presets), custom accent override, density mode, default landing view preferences. |

---

## Agent Configuration Guide (MCP Setup)

Journey supports any agent using the Model Context Protocol (MCP). The following client examples assume a verified local installation of the corrected source or a verified newer release. Since different AI CLI tools and IDEs use different configuration formats, find your agent below for setup instructions:

### 1. Claude Code (CLI)
Run the built-in MCP CLI command:
```bash
claude mcp add journey journey-mcp
```
Or, once a verified newer npm release is available (replace `<verified-version>` before running):
```bash
claude mcp add --transport stdio journey -- npx -y '--package=@ziuus/journey@<verified-version>' journey-mcp
```

---

### 2. OpenCode Interpreter
Run in your terminal:
```bash
opencode mcp add journey journey-mcp
```
Or add to `~/.config/opencode/mcp.json`:
```json
{
  "mcpServers": {
    "journey": {
      "command": "journey-mcp"
    }
  }
}
```

---

### 3. Hermes Agent
Run in terminal:
```bash
hermes mcp add journey journey-mcp
```
Or add to `~/.hermes/mcp.json`:
```json
{
  "mcpServers": {
    "journey": {
      "command": "journey-mcp"
    }
  }
}
```

---

### 4. Claude Desktop
Add to your `claude_desktop_config.json`:
- **macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Linux**: `~/.config/Claude/claude_desktop_config.json`
- **Windows**: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "journey": {
      "command": "journey-mcp"
    }
  }
}
```

---

### 5. Cursor IDE
Open **Cursor Settings → Features → MCP** or edit `.cursor/mcp.json` in your project root:

```json
{
  "mcpServers": {
    "journey": {
      "command": "journey-mcp"
    }
  }
}
```

---

### 6. Windsurf (Codeium)
Add to `~/.codeium/windsurf/mcp_config.json`:

```json
{
  "mcpServers": {
    "journey": {
      "command": "journey-mcp"
    }
  }
}
```

---

### 7. Roo Code / Cline (VS Code)
Open **Roo Code Settings → MCP Servers → Add New MCP Server** or edit `cline_mcp_settings.json`:

```json
{
  "mcpServers": {
    "journey": {
      "command": "journey-mcp"
    }
  }
}
```

---

### 8. Zed Editor
Add to `~/.config/zed/settings.json`:

```json
{
  "context_servers": {
    "journey": {
      "command": "journey-mcp"
    }
  }
}
```

---

### 9. Goose CLI
Add to `~/.config/goose/config.yaml`:

```yaml
mcpServers:
  journey:
    command: journey-mcp
```

---

### 10. Continue.dev (VS Code & JetBrains)
Add to `~/.continue/config.json`:

```json
{
  "mcpServers": [
    {
      "name": "journey",
      "command": "journey-mcp"
    }
  ]
}
```

---

### 11. Zero-Install Alternative (NPX)
Once a verified newer npm release is available, `npx` can select the MCP executable without a global installation. Explicitly specify the package: otherwise npm selects the package's `journey` launcher rather than `journey-mcp`. Replace `<verified-version>` before using this configuration:

```json
{
  "mcpServers": {
    "journey": {
      "command": "npx",
      "args": ["-y", "--package=@ziuus/journey@<verified-version>", "journey-mcp"]
    }
  }
}
```

---

## Local MCP persistence

In this source revision, journey-mcp creates and uses only the selected user data directory (default ~/.journey/data; set JOURNEY_DATA_PATH to choose a different directory outside the installed package). A first read or valid update bootstraps a missing user roadmap from the bundled starter using exclusive publication; the package starter is never modified. Both roadmap.json and progress_history.json live in that same user directory.

Each JSON replacement is staged and atomic on supported local filesystems. Malformed existing roadmap/history JSON is not replaced with defaults. Incoming requests are processed sequentially within one stdio MCP process. **This is not cross-process or web/MCP transaction isolation:** use a single writer and keep backups until shared storage reconciliation is implemented. Roadmap and progress history are two distinct files, not one transaction; a history write failure after a roadmap commit is explicitly reported as a partial result. First-run exclusive publication requires a local filesystem supporting hard links.

The current web source references roadmap API routes that are not present in this revision. Treat portal synchronization as unfinished. IPv4 loopback reduces default LAN exposure; it is not authentication or protection from other local users, browser-based attacks, or forwarding. Do not expose the portal or import private historical records until the actual server API and authorization are implemented and tested.

Run the offline synthetic MCP regression tests with: node --test tests/mcp-persistence.test.cjs — no user files or AI provider credentials required.

Run launcher regressions with `node --test tests/portal-launch.test.cjs` (an isolated synthetic Next CLI fixture, no actual application, provider, or user records).

The `journey`, `journey dev`, legacy `start-roadmap`, and npm start/dev defaults specify loopback explicitly. `PORT` must be a valid integer port; the installed Next dependency is required instead of auto-downloading through npx.

### Background portal lifecycle

The launcher manages only the child it started, through a private control file and an authenticated IPv4 loopback control connection. Status confirms the supervisor, not readiness of Next. Stop confirms the owned child has exited; it does not send signals based on saved PIDs or kill arbitrary process groups. If upgrade leaves a legacy `~/.journey/journey.pid`, or a crash leaves `~/.journey/portal-control.json`, launch/stop/status refuse unverified state. Verify and stop any old portal manually before removing that stale file. The control file is not a web authentication mechanism, and same-account processes can access local state.

## MCP Tools Reference

When connected, AI agents automatically discover and execute these 3 tools:

| Tool | Input Parameters | Description |
|---|---|---|
| `get_roadmap` | *None* | Reads the user's complete roadmap and goal tree from `~/.journey/data/roadmap.json`. |
| `add_goal` | `layerId`, `title`, `goal` | Inserts a new goal into a specified roadmap layer. |
| `update_item_status` | `type`, `itemId`, `status` | Updates target item status (`pending` or `done`). |

---

## Journey Roadmap Skill (Hermes Agent)

For users of **Hermes Agent**, a comprehensive skill is available that provides full workflow guidance for maintaining and auditing your roadmap:

**Location**: `agent-skills/journey/SKILL.md` in this repository.

**What the skill covers**:
- Complete v3 schema with minimal format (`id`, `title`, `status`, `notes`, `track` + optional execution fields)
- Dual-goal system: ₹50 LPA in 12 months + Top AI/Systems Engineer in 5 years
- Execution Dashboard scoring algorithm (5 daily slots, 5 dashboard sections)
- Interactive PATCH API (`/api/roadmap/item`) — Start/Done/Snooze/Block/Next actions
- Roadmap Engine 4 views: DAG Graph, Ladder, List, Table + nested sub-trees
- MCP tool limitations (only 3 operations supported — structural changes require direct JSON edit)
- Bulk migration scripts for 50+ items (badge stripping, enrichment, layer consolidation)
- Verification procedures: build → browser (all 4 views) → MCP check
- 50+ documented pitfalls

**To use the skill in Hermes**:

```bash
# Option 1: Copy to your Hermes profile (one-time)
cp -r agent-skills/journey ~/.hermes/skills/journey-roadmap

# Option 2: Symlink from a shared dotfiles repo
ln -s $(pwd)/agent-skills/journey ~/.hermes/skills/journey-roadmap
```

Then in Hermes, the skill auto-loads when you mention "journey roadmap", "update our journey", "add missing goals", "sync resume gaps", "career audit", etc.

**Key triggers** (from skill):
- `update our journey` / `add missing goals` / `sync resume gaps into journey`
- `check the roadmap` / `adding or removing roadmap items`
- `career or skill audit` / `execution dashboard work`
- `roadmap engine` / `sub-tree` / `multi-view (DAG / Ladder / List / Table)`

**For non-Hermes agents** (Claude Code, OpenCode, Cursor, etc.): The MCP tools (`get_roadmap`, `add_goal`, `update_item_status`) work directly — no skill needed. For structural changes (delete layer, rename, move items), edit `~/.journey/data/roadmap.json` directly using Python `execute_code` (see skill for patterns).

---

## Direct File Reference (For Non-MCP Agents)

For agents without native MCP support (e.g. Gemini CLI, ChatGPT Web, custom scripts), simply inform your agent:

> *"My goal roadmap is stored at `~/.journey/data/roadmap.json`. Read this file to track my active goals and progress."*

| Environment | Strategy |
|---|---|
| **Gemini CLI** | Reference [`GEMINI.md`](./GEMINI.md) in your workspace context. |
| **Claude Code** | Include [`AGENTS.md`](./AGENTS.md) at your project root. |
| **Custom Agents** | Read/write directly to `~/.journey/data/roadmap.json`. |

---

## CLI Command Reference

| Command | Action |
|---|---|
| `journey` | Launches background portal process on port 6161 |
| `journey dev` | Runs development portal in foreground on port 3000 |
| `journey status` | Queries current background service state |
| `journey stop` | Terminates background portal service |
| `journey logs` | Displays real-time portal process logs |
| `journey-mcp` | Runs stdio Model Context Protocol server |

---

## Data Structure & Filesystem Layout

```
journey/
├── src/                    # Next.js 16 Web Portal Application
│   ├── app/                # Application routes (/ , /dashboard, /tree, /settings)
│   ├── components/         # Navigation bar, Footer, and SVG Logo components
│   ├── config/             # Theme metadata & default system configurations
│   ├── context/            # Global preference & theme context provider
│   └── lib/                # Roadmap normalizers & scoring algorithm
├── data/
│   └── roadmap.json        # Repository starter template (Do NOT write user data here)
├── scripts/
│   ├── journey-cli.js      # CLI service manager executable
│   └── mcp-server.js       # Model Context Protocol stdio server executable
└── ~/.journey/data/        # User storage location (roadmap.json)
```

> **Data Separation Policy**:
> - **User Roadmap**: Saved strictly to `~/.journey/data/roadmap.json` outside the source directory.
> - **Starter Template**: The repository file `data/roadmap.json` provides initial default schema structure for new installations.

---

## License

MIT © [ziuus](https://github.com/ziuus)