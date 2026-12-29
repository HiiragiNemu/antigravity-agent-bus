#!/usr/bin/env node
/**
 * Zero-dependency MCP Stdio Server for Cross-Window Agent Bus.
 * Implements JSON-RPC 2.0 newline-delimited stdio per MCP spec (2024-11-05 / 2025-03-26).
 */
import readline from 'node:readline';
import {
  listPeers,
  peekTranscript,
  postBoard,
  readBoard,
  readHistory,
  readInbox,
  registerPeer,
  sendMessage,
  waitForMessages,
} from './core.mjs';

const SERVER_INFO = { name: 'agent-bus', version: '1.0.0' };

const TOOLS = [
  {
    name: 'agent_bus_register',
    description:
      'Register the current Antigravity window/conversation on the local cross-window Agent Bus with a human-friendly alias and role so other windows can discover and message it.',
    inputSchema: {
      type: 'object',
      properties: {
        conversation_id: { type: 'string', description: 'Current window Conversation ID (from user_information).' },
        alias: { type: 'string', description: 'Short friendly alias, e.g. "pc-tools" or "frontend".' },
        role: { type: 'string', description: 'Brief role description, e.g. "PC systems & WinRust engineer".' },
        title: { type: 'string', description: 'Optional human-readable window title.' },
      },
      required: ['conversation_id'],
    },
  },
  {
    name: 'agent_bus_list_peers',
    description:
      'List all windows registered on the local Agent Bus, whether each window currently has an active background inbox watcher (online/watching), and its unread count.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'agent_bus_send',
    description:
      'Send a message from this window to another Antigravity window by full Conversation ID, UUID prefix (e.g. "a1b2c3d4"), registered alias, or "all" (broadcast). If the target window is running a background watcher, it wakes up immediately.',
    inputSchema: {
      type: 'object',
      properties: {
        from_conversation_id: { type: 'string', description: 'Sender Conversation ID.' },
        to: { type: 'string', description: 'Recipient Conversation ID, UUID prefix, alias, or "all".' },
        body: { type: 'string', description: 'Message content.' },
        subject: { type: 'string', description: 'Optional short subject line.' },
        reply_to: { type: 'string', description: 'Optional message ID being replied to.' },
        attachments: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional local file paths referenced by this message.',
        },
      },
      required: ['from_conversation_id', 'to', 'body'],
    },
  },
  {
    name: 'agent_bus_read',
    description: 'Read unread messages from the current window inbox on the local Agent Bus.',
    inputSchema: {
      type: 'object',
      properties: {
        conversation_id: { type: 'string', description: 'Current window Conversation ID.' },
        peek: { type: 'boolean', description: 'If true, do not mark messages as read/archived (default false).' },
        limit: { type: 'integer', description: 'Maximum messages to return (default 50).' },
      },
      required: ['conversation_id'],
    },
  },
  {
    name: 'agent_bus_wait',
    description:
      'Wait briefly (up to 60 seconds) for a message to arrive in this window inbox. For long passive waiting with automatic wakeup, run `node ".../bus.mjs" wait --timeout 3600` as a background shell task instead.',
    inputSchema: {
      type: 'object',
      properties: {
        conversation_id: { type: 'string', description: 'Current window Conversation ID.' },
        timeout_seconds: { type: 'integer', description: 'Wait duration in seconds (1..60, default 30).' },
        peek: { type: 'boolean', description: 'If true, keep messages unread.' },
      },
      required: ['conversation_id'],
    },
  },
  {
    name: 'agent_bus_history',
    description: 'Read recent cross-window message history from the local Agent Bus.',
    inputSchema: {
      type: 'object',
      properties: {
        peer: { type: 'string', description: 'Optional peer Conversation ID, prefix, or alias to filter by.' },
        limit: { type: 'integer', description: 'Max messages to return (default 30).' },
      },
    },
  },
  {
    name: 'agent_bus_board_post',
    description: 'Post a shared status update or handoff note to a named project whiteboard channel (e.g. "madeinmagius", "winrust").',
    inputSchema: {
      type: 'object',
      properties: {
        from_conversation_id: { type: 'string', description: 'Sender Conversation ID.' },
        channel: { type: 'string', description: 'Channel name (alphanumeric/dash/underscore).' },
        body: { type: 'string', description: 'Update or handoff note.' },
        key: { type: 'string', description: 'Optional logical tag/topic key.' },
      },
      required: ['from_conversation_id', 'channel', 'body'],
    },
  },
  {
    name: 'agent_bus_board_read',
    description: 'Read recent entries from a shared project whiteboard channel.',
    inputSchema: {
      type: 'object',
      properties: {
        channel: { type: 'string', description: 'Channel name.' },
        limit: { type: 'integer', description: 'Max entries to return (default 30).' },
      },
      required: ['channel'],
    },
  },
  {
    name: 'agent_bus_peek_transcript',
    description: 'Read the latest user and assistant turns from another local Antigravity conversation transcript by ID, prefix, or alias.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target Conversation ID, UUID prefix (e.g. "a1b2c3d4"), or registered alias.' },
        turns: { type: 'integer', description: 'Number of recent turns to fetch (default 8, max 30).' },
        max_chars: { type: 'integer', description: 'Max characters per turn (default 1200).' },
      },
      required: ['target'],
    },
  },
];

function sendRpc(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

async function handleToolCall(name, args = {}) {
  switch (name) {
    case 'agent_bus_register':
      return registerPeer({
        id: args.conversation_id,
        alias: args.alias,
        role: args.role,
        title: args.title,
      });
    case 'agent_bus_list_peers':
      return { peers: listPeers() };
    case 'agent_bus_send':
      return sendMessage({
        from: args.from_conversation_id,
        to: args.to,
        body: args.body,
        subject: args.subject || '',
        replyTo: args.reply_to || '',
        attachments: args.attachments || [],
      });
    case 'agent_bus_read':
      return readInbox({
        me: args.conversation_id,
        peek: Boolean(args.peek),
        limit: args.limit || 50,
      });
    case 'agent_bus_wait': {
      const sec = Math.max(1, Math.min(60, Number(args.timeout_seconds) || 30));
      return await waitForMessages({
        me: args.conversation_id,
        timeoutSec: sec,
        peek: Boolean(args.peek),
      });
    }
    case 'agent_bus_history':
      return { messages: readHistory({ peer: args.peer || '', limit: args.limit || 30 }) };
    case 'agent_bus_board_post':
      return postBoard({
        channel: args.channel,
        from: args.from_conversation_id,
        key: args.key || '',
        body: args.body,
      });
    case 'agent_bus_board_read':
      return readBoard({ channel: args.channel, limit: args.limit || 30 });
    case 'agent_bus_peek_transcript':
      return peekTranscript({
        target: args.target,
        turns: args.turns || 8,
        maxChars: args.max_chars || 1200,
      });
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

async function handleRequest(msg) {
  const { id, method, params } = msg;
  if (id === undefined || id === null) {
    // Notification (e.g. notifications/initialized) — no reply
    return;
  }
  try {
    if (method === 'initialize') {
      const proto = (params && params.protocolVersion) || '2024-11-05';
      sendRpc({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: proto,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      });
      return;
    }
    if (method === 'ping') {
      sendRpc({ jsonrpc: '2.0', id, result: {} });
      return;
    }
    if (method === 'tools/list') {
      sendRpc({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      return;
    }
    if (method === 'tools/call') {
      const result = await handleToolCall(params?.name, params?.arguments || {});
      sendRpc({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        },
      });
      return;
    }
    sendRpc({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  } catch (err) {
    if (method === 'tools/call') {
      sendRpc({
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: String(err?.message || err) }],
        },
      });
    } else {
      sendRpc({
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: String(err?.message || err) },
      });
    }
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const msg = JSON.parse(trimmed);
    handleRequest(msg);
  } catch (err) {
    process.stderr.write(`agent-bus mcp parse error: ${err?.message || err}\n`);
  }
});
