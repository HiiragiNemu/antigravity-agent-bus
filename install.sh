#!/usr/bin/env bash
set -euo pipefail

BUS_DIR="${AGENT_BUS_DIR:-$HOME/.antigravity-agent-bus}"
SCRIPT_ROOT="$(cd "$(dirname "$0")" && pwd)"
PLUGIN_DIR="$HOME/.gemini/config/plugins/agent-bus"

command -v node >/dev/null 2>&1 || { echo "Node.js 18+ is required." >&2; exit 1; }

mkdir -p "$PLUGIN_DIR/scripts" "$PLUGIN_DIR/rules" "$PLUGIN_DIR/skills/agent-bus" "$BUS_DIR"
cp "$SCRIPT_ROOT/scripts/"*.mjs "$PLUGIN_DIR/scripts/"
cp "$SCRIPT_ROOT/plugin.json" "$PLUGIN_DIR/plugin.json"

BUS_SCRIPT="$PLUGIN_DIR/scripts/bus.mjs"
MCP_SCRIPT="$PLUGIN_DIR/scripts/mcp-server.mjs"

cat > "$PLUGIN_DIR/mcp_config.json" <<EOF
{
  "mcpServers": {
    "agent-bus": {
      "command": "node",
      "args": ["$MCP_SCRIPT"],
      "env": {
        "AGENT_BUS_DIR": "$BUS_DIR"
      }
    }
  }
}
EOF

sed -e "s|__BUS_DIR__|$BUS_DIR|g" -e "s|__BUS_SCRIPT__|$BUS_SCRIPT|g" "$SCRIPT_ROOT/templates/AGENTS.md" > "$PLUGIN_DIR/rules/AGENTS.md"
sed -e "s|__BUS_DIR__|$BUS_DIR|g" -e "s|__BUS_SCRIPT__|$BUS_SCRIPT|g" "$SCRIPT_ROOT/templates/SKILL.md" > "$PLUGIN_DIR/skills/agent-bus/SKILL.md"

cat > "$BUS_DIR/agent-bus" <<EOF
#!/usr/bin/env bash
export AGENT_BUS_DIR="$BUS_DIR"
exec node "$BUS_SCRIPT" "\$@"
EOF
chmod +x "$BUS_DIR/agent-bus"

echo "[OK] Antigravity Agent Bus installed!"
echo "  Plugin : $PLUGIN_DIR"
echo "  Data   : $BUS_DIR"
echo "  CLI    : $BUS_DIR/agent-bus peers"
