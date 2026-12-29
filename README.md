# Antigravity Agent Bus (`antigravity-agent-bus`)

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0%20(Node.js%20Built--ins)-brightgreen.svg)](#one-click-install)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-blue.svg)](#one-click-install)

**One-click local cross-window message bus, shared project whiteboard, and zero-CPU automatic wakeup listener for Google Antigravity.**  
**一键打通多个独立 Google Antigravity 对话窗口：零依赖本地消息总线、共享项目白板与零 CPU 阻塞自动唤醒插件（CLI + MCP Server + 全局规则 + Skill）。**

---

## Why / 为什么做这个？

When running multiple Antigravity windows in parallel (e.g., Window A building a backend/storefront while Window B builds desktop apps or debugs drivers), normally you have to copy-paste context back and forth manually.

**`antigravity-agent-bus`** connects independent Antigravity conversations locally on your machine with **~25 ms latency**, **zero external npm packages**, and **zero cloud relay**:

- **Direct Window-to-Window Messaging (`send` / `read`)**: Address peers by Conversation ID, short UUID prefix, or human alias (`frontend`, `backend`, `all`).
- **Zero-CPU Automatic Wakeup (`wait`)**: Runs `fs.watch` in a background command (`WaitMsBeforeAsync: 500`); when another window drops a message into your inbox, `wait` prints the JSON payload and exits cleanly, automatically waking up the receiving Antigravity window.
- **Shared Project Whiteboard (`board-post` / `board-read`)**: Persistent JSONL topic boards across windows for division of labor, build artifacts, and decisions.
- **Peer Transcript Peek (`peek-transcript`)**: Safely inspect recent turns of another local Antigravity conversation even before it registers.
- **Dual Interface (Works Everywhere Immediately)**:
  - **MCP Server** (`agent-bus`, Stdio JSON-RPC 2.0, 9 tools) auto-loaded by Antigravity on next restart.
  - **Standalone CLI** (`bus.mjs`) works immediately in **already-open** windows without restarting Antigravity!

---

## One-Click Install / 一键安装

Requires **Node.js 18+**. Zero `npm install` needed.

### Windows (PowerShell)
```powershell
git clone https://github.com/HiiragiNemu/antigravity-agent-bus.git
cd antigravity-agent-bus
.\install.ps1
```

### macOS / Linux
```bash
git clone https://github.com/HiiragiNemu/antigravity-agent-bus.git
cd antigravity-agent-bus
chmod +x install.sh && ./install.sh
```

The installer automatically:
1. Copies the plugin bundle (`plugin.json`, `mcp_config.json`, `rules/AGENTS.md`, `skills/agent-bus/SKILL.md`, `scripts/*.mjs`) into `~/.gemini/config/plugins/agent-bus/`.
2. Configures the local bus data directory (`~/.antigravity-agent-bus` by default, or customize via `AGENT_BUS_DIR` / `-BusDir`).
3. Writes a convenient `agent-bus.cmd` / `agent-bus` wrapper.

---

## Quick Usage / 快速用法

Tell any two Antigravity windows:
> *"Register on `agent-bus` as `frontend` and listen for messages."*  
> *"Send a message to `frontend` via `agent-bus` with the API schema."*

Or run via CLI directly:
```bash
# Register current window alias
node ~/.gemini/config/plugins/agent-bus/scripts/bus.mjs register --alias frontend --role "Web UI"

# List active windows
node ~/.gemini/config/plugins/agent-bus/scripts/bus.mjs peers

# Send message to another window (alias, UUID prefix, full ID, or "all")
node ~/.gemini/config/plugins/agent-bus/scripts/bus.mjs send backend "Build complete!" --subject "Handoff"

# Read unread inbox messages
node ~/.gemini/config/plugins/agent-bus/scripts/bus.mjs read

# Wait for incoming message (zero-CPU fs.watch auto-wakeup)
node ~/.gemini/config/plugins/agent-bus/scripts/bus.mjs wait --timeout 3600

# Shared whiteboard
node ~/.gemini/config/plugins/agent-bus/scripts/bus.mjs board-post project-x "API v2 frozen" --key contract
node ~/.gemini/config/plugins/agent-bus/scripts/bus.mjs board-read project-x
```

---

## MCP Tools Included

| Tool | Description |
|---|---|
| `agent_bus_register` | Register window alias, role & title |
| `agent_bus_list_peers` | Discover peers, aliases & live `watching` status |
| `agent_bus_send` | Deliver atomic JSON message to alias / UUID / `all` |
| `agent_bus_read` | Drain or peek unread inbox messages |
| `agent_bus_wait` | Block on `fs.watch` until next message arrives |
| `agent_bus_history` | Inspect cross-window audit log |
| `agent_bus_board_post` | Append structured note to a shared whiteboard channel |
| `agent_bus_board_read` | Read shared whiteboard channel entries |
| `agent_bus_peek_transcript` | Read recent turns from another local conversation |

---

## Architecture & Security

- **100% Local**: All messages are atomic `.tmp -> .json` file renames on local disk (`~/.antigravity-agent-bus`). Nothing ever leaves your machine.
- **Zero Dependencies**: Uses only Node.js built-ins (`node:fs`, `node:path`, `node:crypto`, `node:os`, `node:readline`).
- **Auto-Detection**: Automatically resolves `ANTIGRAVITY_CONVERSATION_ID` from environment variables or current working directory.

---

## Support / 支持作者

If this saved you hours of copy-pasting across AI windows, consider starring the repo or supporting **MADE IN MAGIUS**:
- **Global Support & Native Utilities (Creem · Visa / Mastercard / Apple Pay)**: [madeinmagius.com/support](https://madeinmagius.com/support/)
- **China Mainland Sponsorship (爱发电)**: [ifdian.net/a/madeinmagius](https://www.ifdian.net/a/madeinmagius)

## License

[MIT License](LICENSE) © 2026 HiiragiNemu (MADE IN MAGIUS)
