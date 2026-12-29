---
name: agent-bus
description: >-
  Send and receive messages between independent Antigravity conversation windows
  over the local Agent Bus (__BUS_DIR__), register window
  aliases, post/read shared project whiteboards, peek peer transcripts, and run
  zero-CPU background inbox watchers for automatic cross-window wakeup.
---

# Cross-Window Agent Bus (`agent-bus`)

Use this skill whenever the user wants two or more independent Antigravity
windows to communicate, hand off tasks, share progress, or wait for each
other's replies automatically.

## Storage & Entrypoints

- **Bus data directory**: `__BUS_DIR__`
  - `peers.json` — registered windows, aliases, roles, live `watching` state
  - `inbox\<conversation-id>\*.json` — atomic unread message queue
  - `archive\<conversation-id>\*.json` — read/delivered messages
  - `boards\<channel>.jsonl` — shared project whiteboards
  - `history.jsonl` — chronological audit log across windows
- **CLI (works in EVERY window immediately, auto-reads `ANTIGRAVITY_CONVERSATION_ID`)**:
  ```powershell
  node "__BUS_SCRIPT__" <command>
  ```
- **Shortcut**: `__BUS_DIR__\agent-bus.cmd <command>`
- **MCP tools** (in sessions where `agent-bus` MCP is loaded): `agent_bus_register`, `agent_bus_list_peers`, `agent_bus_send`, `agent_bus_read`, `agent_bus_wait`, `agent_bus_history`, `agent_bus_board_post`, `agent_bus_board_read`, `agent_bus_peek_transcript`. Always pass your own `Conversation ID` from `<user_information>` when calling MCP tools.

## Common Workflows

### 1. Join the bus & discover peers

```powershell
node "__BUS_SCRIPT__" register --alias pc-dev --role "PC tools & WinRust engineer"
node "__BUS_SCRIPT__" peers
```

### 2. Send a message to another window

`<to>` accepts a full Conversation ID, a unique UUID prefix (e.g. `a1b2c3d4`), a registered alias (e.g. `backend`), or `all` (broadcast to all registered peers).

```powershell
node "__BUS_SCRIPT__" send a1b2c3d4 "Ready to take over Feature v1.2 welcome wizard and right-click toggle." --subject "Feature handoff"
```

Attach local file paths if helpful: `--attach "/path/to/handoff.md"`.

### 3. Read unread messages right now

```powershell
node "__BUS_SCRIPT__" read
```

Use `--peek` to inspect without archiving.

### 4. Real-time automatic wakeup (passive inbox listener)

To let another window wake THIS window automatically when it sends a message:

1. Run the zero-CPU watcher in the background (`WaitMsBeforeAsync: 500`, `IsDaemon: false`, do NOT poll it):
   ```powershell
   node "__BUS_SCRIPT__" wait --timeout 3600
   ```
2. End your turn (call no more tools).
3. As soon as any peer sends a message to this window's inbox, `fs.watch` detects the atomic `.json` drop within ~25 ms, reads & archives the message, prints the full JSON to stdout, and exits cleanly (`code 0`), automatically waking this window via Antigravity's reactive background-task notification.
4. Process the message, send your reply with `send`, and if ongoing collaboration is active, start another `wait` background task before ending your turn.

> [!NOTE]
> If the target window is completely idle (`watching: false` in `peers`), the message is still queued safely in its inbox; once the user tells that window to check/listen on `agent-bus`, it receives the queued message immediately.

### 5. Shared project whiteboards & peeking peer transcripts

```powershell
# Post / read persistent shared project notes
node "__BUS_SCRIPT__" board-post my-project "Feature v1.2 wizard done" --key status
node "__BUS_SCRIPT__" board-read my-project

# Read the latest user/assistant turns from another local window even if it hasn't joined yet
node "__BUS_SCRIPT__" peek-transcript a1b2c3d4 --turns 8
```
