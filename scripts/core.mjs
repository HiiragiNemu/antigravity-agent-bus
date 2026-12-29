import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';

export const DEFAULT_BUS_DIR = process.env.AGENT_BUS_DIR || path.join(os.homedir(), '.antigravity-agent-bus');
export const DEFAULT_BRAIN_DIR =
  process.env.AGENT_BUS_BRAIN_DIR ||
  path.join(os.homedir(), '.gemini', 'antigravity', 'brain');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

export function getBusPaths(busDir = DEFAULT_BUS_DIR) {
  return {
    root: busDir,
    peersFile: path.join(busDir, 'peers.json'),
    inboxRoot: path.join(busDir, 'inbox'),
    archiveRoot: path.join(busDir, 'archive'),
    boardsRoot: path.join(busDir, 'boards'),
    historyFile: path.join(busDir, 'history.jsonl'),
  };
}

function safeId(raw) {
  const s = String(raw || '').trim();
  if (!s) throw new Error('Conversation ID or alias cannot be empty');
  if (!/^[a-zA-Z0-9._-]+$/.test(s)) {
    throw new Error(`Invalid identifier "${s}" (allowed: a-z, A-Z, 0-9, ., _, -)`);
  }
  return s;
}

function atomicWriteJson(filePath, data) {
  ensureDir(path.dirname(filePath));
  const tmp = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, filePath);
}

export function loadPeers(busDir = DEFAULT_BUS_DIR) {
  const { peersFile } = getBusPaths(busDir);
  try {
    const parsed = JSON.parse(fs.readFileSync(peersFile, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function savePeers(peers, busDir = DEFAULT_BUS_DIR) {
  const { peersFile } = getBusPaths(busDir);
  atomicWriteJson(peersFile, peers);
}

function listBrainIds() {
  try {
    return fs
      .readdirSync(DEFAULT_BRAIN_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
  } catch {
    return [];
  }
}

/**
 * Resolves a target by exact ID, case-insensitive alias, or unique ID prefix
 * (checking both registered peers and local Antigravity brain directories).
 */
export function resolvePeerId(target, busDir = DEFAULT_BUS_DIR) {
  const raw = String(target || '').trim();
  if (!raw) throw new Error('Target peer ID or alias is required');
  if (raw.toLowerCase() === 'all' || raw.toLowerCase() === 'broadcast') {
    return 'broadcast';
  }
  const peers = loadPeers(busDir);
  if (peers[raw]) return raw;

  const low = raw.toLowerCase();
  for (const [id, info] of Object.entries(peers)) {
    if (info && typeof info.alias === 'string' && info.alias.toLowerCase() === low) {
      return id;
    }
  }

  const peerPrefix = Object.keys(peers).filter((id) => id.toLowerCase().startsWith(low));
  if (peerPrefix.length === 1) return peerPrefix[0];
  if (peerPrefix.length > 1) {
    throw new Error(`Ambiguous peer prefix "${raw}": matches ${peerPrefix.join(', ')}`);
  }

  const brainIds = listBrainIds();
  if (brainIds.includes(raw)) return raw;
  const brainPrefix = brainIds.filter((id) => id.toLowerCase().startsWith(low));
  if (brainPrefix.length === 1) return brainPrefix[0];
  if (brainPrefix.length > 1) {
    throw new Error(`Ambiguous conversation prefix "${raw}": matches ${brainPrefix.join(', ')}`);
  }

  return safeId(raw);
}

export function registerPeer(
  { id, alias, role, title, watching } = {},
  busDir = DEFAULT_BUS_DIR,
) {
  const convId = safeId(id || process.env.ANTIGRAVITY_CONVERSATION_ID);
  const peers = loadPeers(busDir);
  const prev = peers[convId] || {};
  const now = new Date().toISOString();
  const next = {
    id: convId,
    alias: alias !== undefined ? String(alias).trim() : prev.alias || '',
    role: role !== undefined ? String(role).trim() : prev.role || '',
    title: title !== undefined ? String(title).trim() : prev.title || '',
    watching: watching !== undefined ? Boolean(watching) : Boolean(prev.watching),
    watchPid: watching === true ? process.pid : watching === false ? null : prev.watchPid || null,
    registeredAt: prev.registeredAt || now,
    lastSeen: now,
  };
  peers[convId] = next;
  savePeers(peers, busDir);
  ensureDir(path.join(getBusPaths(busDir).inboxRoot, convId));
  return next;
}

export function setWatching(convId, watching, busDir = DEFAULT_BUS_DIR) {
  const id = safeId(convId);
  const peers = loadPeers(busDir);
  const prev = peers[id] || { id, alias: '', role: '', title: '', registeredAt: new Date().toISOString() };
  peers[id] = {
    ...prev,
    watching: Boolean(watching),
    watchPid: watching ? process.pid : null,
    lastSeen: new Date().toISOString(),
  };
  savePeers(peers, busDir);
}

function isPidAlive(pid) {
  if (!pid || typeof pid !== 'number') return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function unreadCount(convId, busDir = DEFAULT_BUS_DIR) {
  const dir = path.join(getBusPaths(busDir).inboxRoot, safeId(convId));
  try {
    return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).length;
  } catch {
    return 0;
  }
}

export function listPeers(busDir = DEFAULT_BUS_DIR) {
  const peers = loadPeers(busDir);
  let dirty = false;
  const out = [];
  for (const [id, info] of Object.entries(peers)) {
    let watching = Boolean(info.watching);
    if (watching && info.watchPid && !isPidAlive(info.watchPid)) {
      watching = false;
      info.watching = false;
      info.watchPid = null;
      dirty = true;
    }
    out.push({
      ...info,
      id,
      watching,
      unread: unreadCount(id, busDir),
    });
  }
  if (dirty) {
    try { savePeers(peers, busDir); } catch { /* ignore concurrent save */ }
  }
  out.sort((a, b) => String(b.lastSeen || '').localeCompare(String(a.lastSeen || '')));
  return out;
}

export function sendMessage(
  { from, to, body, subject = '', replyTo = '', attachments = [] } = {},
  busDir = DEFAULT_BUS_DIR,
) {
  const senderId = safeId(from || process.env.ANTIGRAVITY_CONVERSATION_ID);
  const text = String(body || '').trim();
  if (!text) throw new Error('Message body cannot be empty');

  const peers = loadPeers(busDir);
  if (!peers[senderId]) {
    registerPeer({ id: senderId }, busDir);
  }
  const senderAlias = (loadPeers(busDir)[senderId] || {}).alias || '';

  const resolvedTo = resolvePeerId(to, busDir);
  const recipients =
    resolvedTo === 'broadcast'
      ? Object.keys(loadPeers(busDir)).filter((id) => id !== senderId)
      : [resolvedTo];

  if (recipients.length === 0) {
    throw new Error('No registered recipient peers available for broadcast');
  }

  const paths = getBusPaths(busDir);
  ensureDir(paths.root);
  const delivered = [];
  const now = new Date();
  const ts = now.getTime();

  for (const recId of recipients) {
    const msgId = `msg_${ts}_${crypto.randomBytes(4).toString('hex')}`;
    const msg = {
      id: msgId,
      from: senderId,
      fromAlias: senderAlias,
      to: recId,
      subject: String(subject || '').trim(),
      body: text,
      replyTo: String(replyTo || '').trim(),
      attachments: Array.isArray(attachments) ? attachments.filter(Boolean).map(String) : [],
      createdAt: now.toISOString(),
    };
    const inboxDir = path.join(paths.inboxRoot, recId);
    ensureDir(inboxDir);
    const fname = `${String(ts).padStart(15, '0')}_${msgId}.json`;
    atomicWriteJson(path.join(inboxDir, fname), msg);
    fs.appendFileSync(paths.historyFile, JSON.stringify(msg) + '\n', 'utf8');
    delivered.push({
      id: msgId,
      to: recId,
      toWatching: listPeers(busDir).some((p) => p.id === recId && p.watching),
      createdAt: msg.createdAt,
    });
  }

  return {
    ok: true,
    from: senderId,
    fromAlias: senderAlias,
    delivered,
  };
}

export function readInbox(
  { me, peek = false, limit = 50 } = {},
  busDir = DEFAULT_BUS_DIR,
) {
  const myId = safeId(me || process.env.ANTIGRAVITY_CONVERSATION_ID);
  const paths = getBusPaths(busDir);
  const inboxDir = path.join(paths.inboxRoot, myId);
  const archiveDir = path.join(paths.archiveRoot, myId);
  ensureDir(inboxDir);

  const files = fs
    .readdirSync(inboxDir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .slice(0, Math.max(1, Number(limit) || 50));

  const messages = [];
  for (const f of files) {
    const full = path.join(inboxDir, f);
    try {
      const msg = JSON.parse(fs.readFileSync(full, 'utf8'));
      messages.push(msg);
      if (!peek) {
        ensureDir(archiveDir);
        const archived = { ...msg, readAt: new Date().toISOString() };
        atomicWriteJson(path.join(archiveDir, f), archived);
        try { fs.unlinkSync(full); } catch { /* already moved */ }
      }
    } catch {
      // Skip partial/corrupted files cleanly
    }
  }
  return { me: myId, count: messages.length, peek: Boolean(peek), messages };
}

/**
 * Waits until at least one message arrives in `inbox/<me>/`, then reads and returns it.
 * Uses fs.watch (zero-CPU event notification) plus a 1s fallback poll for Windows safety.
 */
export function waitForMessages(
  { me, timeoutSec = 3600, peek = false } = {},
  busDir = DEFAULT_BUS_DIR,
) {
  const myId = safeId(me || process.env.ANTIGRAVITY_CONVERSATION_ID);
  const paths = getBusPaths(busDir);
  const inboxDir = path.join(paths.inboxRoot, myId);
  ensureDir(inboxDir);

  const immediate = readInbox({ me: myId, peek }, busDir);
  if (immediate.count > 0) {
    return Promise.resolve({ ...immediate, timedOut: false });
  }

  setWatching(myId, true, busDir);

  return new Promise((resolve) => {
    let done = false;
    let watcher = null;
    let pollTimer = null;
    let deadlineTimer = null;

    const cleanup = () => {
      if (watcher) { try { watcher.close(); } catch {} watcher = null; }
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      if (deadlineTimer) { clearTimeout(deadlineTimer); deadlineTimer = null; }
      try { setWatching(myId, false, busDir); } catch {}
    };

    const finish = (result) => {
      if (done) return;
      done = true;
      cleanup();
      resolve(result);
    };

    const check = () => {
      if (done) return;
      const res = readInbox({ me: myId, peek }, busDir);
      if (res.count > 0) {
        finish({ ...res, timedOut: false });
      }
    };

    const onSignal = () => finish({ me: myId, count: 0, peek: Boolean(peek), messages: [], timedOut: true, interrupted: true });
    process.once('SIGINT', onSignal);
    process.once('SIGTERM', onSignal);

    try {
      watcher = fs.watch(inboxDir, { persistent: true }, (_evt, filename) => {
        if (!filename || String(filename).endsWith('.json')) {
          setTimeout(check, 25);
        }
      });
      watcher.on('error', () => { /* fallback poll continues */ });
    } catch {
      // Fallback poll handles it
    }

    pollTimer = setInterval(check, 1000);
    const ms = Number(timeoutSec) > 0 ? Number(timeoutSec) * 1000 : 0;
    if (ms > 0) {
      deadlineTimer = setTimeout(() => {
        finish({ me: myId, count: 0, peek: Boolean(peek), messages: [], timedOut: true });
      }, ms);
    }
  });
}

export function readHistory(
  { peer = '', limit = 30 } = {},
  busDir = DEFAULT_BUS_DIR,
) {
  const { historyFile } = getBusPaths(busDir);
  if (!fs.existsSync(historyFile)) return [];
  const filterId = peer ? resolvePeerId(peer, busDir) : '';
  const lines = fs.readFileSync(historyFile, 'utf8').split(/\r?\n/).filter(Boolean);
  const items = [];
  for (let i = lines.length - 1; i >= 0 && items.length < (Number(limit) || 30); i--) {
    try {
      const m = JSON.parse(lines[i]);
      if (!filterId || m.from === filterId || m.to === filterId) {
        items.push(m);
      }
    } catch {
      // ignore malformed line
    }
  }
  return items.reverse();
}

export function postBoard(
  { channel = 'default', from, key = '', body } = {},
  busDir = DEFAULT_BUS_DIR,
) {
  const ch = safeId(channel);
  const senderId = safeId(from || process.env.ANTIGRAVITY_CONVERSATION_ID);
  const text = String(body || '').trim();
  if (!text) throw new Error('Board post body cannot be empty');
  const { boardsRoot } = getBusPaths(busDir);
  ensureDir(boardsRoot);
  const file = path.join(boardsRoot, `${ch}.jsonl`);
  const entry = {
    id: `post_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    channel: ch,
    key: String(key || '').trim(),
    from: senderId,
    fromAlias: (loadPeers(busDir)[senderId] || {}).alias || '',
    body: text,
    createdAt: new Date().toISOString(),
  };
  fs.appendFileSync(file, JSON.stringify(entry) + '\n', 'utf8');
  return entry;
}

export function readBoard(
  { channel = 'default', limit = 30 } = {},
  busDir = DEFAULT_BUS_DIR,
) {
  const ch = safeId(channel);
  const file = path.join(getBusPaths(busDir).boardsRoot, `${ch}.jsonl`);
  if (!fs.existsSync(file)) return { channel: ch, count: 0, entries: [] };
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
  const slice = lines.slice(-Math.max(1, Number(limit) || 30));
  const entries = [];
  for (const l of slice) {
    try { entries.push(JSON.parse(l)); } catch {}
  }
  return { channel: ch, count: entries.length, entries };
}

export function peekTranscript(
  { target, turns = 8, maxChars = 1200 } = {},
  busDir = DEFAULT_BUS_DIR,
) {
  const convId = resolvePeerId(target, busDir);
  const tpath = path.join(DEFAULT_BRAIN_DIR, convId, '.system_generated', 'logs', 'transcript.jsonl');
  if (!fs.existsSync(tpath)) {
    throw new Error(`Transcript not found for conversation "${convId}"`);
  }
  const lines = fs.readFileSync(tpath, 'utf8').split(/\r?\n/).filter(Boolean);
  const picked = [];
  const want = Math.max(1, Math.min(30, Number(turns) || 8));
  const cap = Math.max(100, Math.min(4000, Number(maxChars) || 1200));

  for (let i = lines.length - 1; i >= 0 && picked.length < want; i--) {
    try {
      const obj = JSON.parse(lines[i]);
      if (obj.type !== 'USER_INPUT' && obj.type !== 'PLANNER_RESPONSE') continue;
      let text = '';
      if (typeof obj.content === 'string') text = obj.content;
      else if (Array.isArray(obj.content)) {
        text = obj.content.map((p) => (p && typeof p.text === 'string' ? p.text : '')).join('\n');
      }
      text = text.trim();
      if (!text) continue;
      picked.push({
        line: i + 1,
        type: obj.type,
        createdAt: obj.created_at || '',
        text: text.length > cap ? text.slice(0, cap) + '…' : text,
      });
    } catch {
      // skip
    }
  }
  return { conversationId: convId, totalLines: lines.length, turns: picked.reverse() };
}
