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
  Journey is a local-first goal tracking and mastery engine with a Next.js web portal and a built-in MCP server. The MCP server persists skill-tree and goal updates in a local JSON file (<code>~/.journey/data/roadmap.json</code>). The local web portal provides setup guidance only. It does not display or edit the roadmap in this build.
</p>

> Building this in the open — if it saves you time, a star helps others find it.
> Found a bug, or have an idea? [Open an issue](https://github.com/ziuus/journey/issues).
> Bug reports and goal-tree / MCP ideas welcome.

---

<details>
<summary>Experimental roadmap UI screenshots (not available in this build)</summary>

![Experimental home portal](public/preview-home.png)

![Experimental goal tree](public/preview-tree.png)

</details>

## Current capabilities

- **Local goal and progress updates:** the `journey-mcp` stdio server exposes `get_roadmap`, `add_goal`, and `update_item_status` and stores roadmap and progress history in the selected local data directory.
- **Local setup page:** `journey` serves MCP configuration guidance on IPv4 loopback. The page does not read or modify roadmap files and requires no cloud account for this workflow.
- **Experimental views, not active features:** the dashboard, goal tree, settings page, and browser editor are not served in this revision. There is no web/MCP synchronization.

---

## Quick Start


### 1. Installation

Install Journey globally via npm:

```bash
npm install -g @ziuus/journey
```

> **Upgrading**: To update an existing global installation:
> ```bash
> npm install -g @ziuus/journey@latest
> ```

### 2. Launch Portal

Start the background web service:

```bash
journey
```

After the server reports readiness, navigate to `http://127.0.0.1:6161`. The launchers bind only to IPv4 loopback, do not open a browser automatically, and do not initialize or change roadmap files. The MCP server initializes its selected user directory on first use.

---

## Available interfaces

| Interface | Use |
| --- | --- |
| Setup page (`/`, optional) | Read local client configuration instructions. |
| `journey-mcp` (stdio) | Connect from an MCP client to view and update local goals. |

---

## Agent Configuration Guide (MCP Setup)

Journey supports any agent using the Model Context Protocol (MCP). Since different AI CLI tools and IDEs use different configuration formats, find your agent below for step-by-step setup instructions:

### 1. Claude Code (CLI)
Run the built-in MCP CLI command:
```bash
claude mcp add journey journey-mcp
```
Or with NPX (zero-install):
```bash
claude mcp add journey npx -y @ziuus/journey journey-mcp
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
If you prefer not to install globally, you can use `npx` in any MCP config:

```json
{
  "mcpServers": {
    "journey": {
      "command": "npx",
      "args": ["-y", "@ziuus/journey", "journey-mcp"]
    }
  }
}
```

---

## Local MCP persistence

In this source revision, journey-mcp creates and uses only the selected user data directory (default ~/.journey/data; set JOURNEY_DATA_PATH to choose a different directory outside the installed package). A first read or valid update bootstraps a missing user roadmap from the bundled starter using exclusive publication; the package starter is never modified. Both roadmap.json and progress_history.json live in that same user directory.

Each JSON replacement is staged and atomic on supported local filesystems. Malformed existing roadmap/history JSON is not replaced with defaults. Incoming requests are processed sequentially within one stdio MCP process. **This is not cross-process or web/MCP transaction isolation:** use a single writer and keep backups until shared storage reconciliation is implemented. Roadmap and progress history are two distinct files, not one transaction; a history write failure after a roadmap commit is explicitly reported as a partial result. First-run exclusive publication requires a local filesystem supporting hard links.

The experimental editor source references roadmap API routes that are not present in this revision and is not mounted in the setup page. IPv4 loopback is not web authentication. Do not expose the portal or expect it to display the selected local data directory.

Run the offline synthetic MCP regression tests with: node --test tests/mcp-persistence.test.cjs — no user files or AI provider credentials required.

Run launcher regressions with `node --test tests/portal-launch.test.cjs` (an isolated synthetic Next CLI fixture, no actual application, provider, or user records).

The `journey`, `journey dev`, legacy `start-roadmap`, and npm start/dev defaults specify loopback explicitly. `PORT` must be a valid integer port; the installed Next dependency is required instead of auto-downloading through npx. A `.next/` directory left by development or an interrupted build is not a production build. `journey start` rebuilds when the `.next/BUILD_ID` marker is missing or empty; the legacy foreground `start-roadmap` instead asks you to run `npm run build`. A launch request is not a readiness confirmation, and this check does not repair other corrupt build artifacts.

### Background portal lifecycle

The launcher manages only the child it started, through a private control file and an authenticated IPv4 loopback control connection. Status confirms the supervisor, not readiness of Next. Stop confirms the owned child has exited; it does not send signals based on saved PIDs or kill arbitrary process groups. If upgrade leaves a legacy `~/.journey/journey.pid`, or a crash leaves `~/.journey/portal-control.json`, launch/stop/status refuse unverified state. Verify and stop any old portal manually before removing that stale file. The control file is not a web authentication mechanism, and same-account processes can access local state.

## MCP Tools Reference

When connected, AI agents automatically discover and execute these 3 tools:

| Tool | Input Parameters | Description |
|---|---|---|
| `get_roadmap` | *None* | Reads the roadmap from the selected local data directory. |
| `add_goal` | `layerId`, `title`, `goal` | Inserts a new goal into a specified roadmap layer. |
| `update_item_status` | `type`, `itemId`, `status` | Updates target item status (`pending` or `done`). |

---

## Journey Roadmap Skill (Hermes Agent)

The skill also documents experimental browser views and routes. Use the three stdio MCP tools for the supported local workflow; the browser editor and PATCH endpoint are not available here.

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
│   ├── app/                # Local MCP setup page (/) and shared layout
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