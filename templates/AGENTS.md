# Cross-Window Agent Bus (`agent-bus`)

A local cross-window communication bus is installed at `__BUS_DIR__` with CLI `node "__BUS_SCRIPT__"` (auto-detects `ANTIGRAVITY_CONVERSATION_ID`) and MCP server `agent-bus`.

When the user asks to message another Antigravity window, receive/watch messages from another window, check a peer window's progress, or coordinate across windows:

1. Read the `agent-bus` skill (`~/.gemini/config/plugins/agent-bus/skills/agent-bus/SKILL.md`) for full commands.
2. Prefer MCP tools (`agent_bus_*`, passing this window's Conversation ID) when loaded; otherwise call `bus.mjs` directly via `run_command` (works immediately in every window, including windows opened before this plugin was installed).
3. For automatic real-time wakeup when waiting for another window's message/reply, start `node "__BUS_SCRIPT__" wait --timeout 3600` as a background command (`WaitMsBeforeAsync: 500`) and end your turn; when a message arrives, the command exits with the JSON payload and automatically wakes this window up.
