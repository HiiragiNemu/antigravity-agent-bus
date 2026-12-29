#!/usr/bin/env node
import {
  DEFAULT_BUS_DIR,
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

function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq !== -1) {
        flags[a.slice(2, eq)] = a.slice(eq + 1);
      } else {
        const key = a.slice(2);
        const next = argv[i + 1];
        if (next === undefined || next.startsWith('--')) {
          flags[key] = true;
        } else {
          flags[key] = next;
          i++;
        }
      }
    } else {
      pos.push(a);
    }
  }
  return { pos, flags };
}

function out(obj) {
  process.stdout.write(JSON.stringify(obj, null, 2) + '\n');
}

async function main() {
  const { pos, flags } = parseArgs(process.argv.slice(2));
  const cmd = pos[0] || 'help';
  const busDir = flags['bus-dir'] || DEFAULT_BUS_DIR;

  switch (cmd) {
    case 'register': {
      const peer = registerPeer(
        {
          id: flags.me || flags.id,
          alias: flags.alias,
          role: flags.role,
          title: flags.title,
        },
        busDir,
      );
      out({ ok: true, peer });
      return;
    }
    case 'peers': {
      out({ ok: true, busDir, peers: listPeers(busDir) });
      return;
    }
    case 'send': {
      const to = flags.to || pos[1];
      const body = flags.body || flags.message || pos.slice(flags.to ? 1 : 2).join(' ');
      const attachments = flags.attach ? String(flags.attach).split(',').map((s) => s.trim()).filter(Boolean) : [];
      const res = sendMessage(
        {
          from: flags.from || flags.me,
          to,
          body,
          subject: flags.subject || '',
          replyTo: flags['reply-to'] || '',
          attachments,
        },
        busDir,
      );
      if (flags['wait-reply']) {
        const sec = Number(flags['wait-reply']) || 120;
        const reply = await waitForMessages({ me: flags.from || flags.me, timeoutSec: sec }, busDir);
        out({ ...res, reply });
      } else {
        out(res);
      }
      return;
    }
    case 'read': {
      const res = readInbox(
        { me: flags.me || flags.id, peek: Boolean(flags.peek), limit: flags.limit || 50 },
        busDir,
      );
      out({ ok: true, ...res });
      return;
    }
    case 'wait': {
      const timeoutSec = flags.timeout !== undefined ? Number(flags.timeout) : 3600;
      const res = await waitForMessages(
        { me: flags.me || flags.id, timeoutSec, peek: Boolean(flags.peek) },
        busDir,
      );
      out({ ok: true, ...res });
      return;
    }
    case 'history': {
      const items = readHistory({ peer: flags.peer || pos[1] || '', limit: flags.limit || 30 }, busDir);
      out({ ok: true, count: items.length, messages: items });
      return;
    }
    case 'board-post': {
      const channel = flags.channel || pos[1] || 'default';
      const body = flags.body || pos.slice(flags.channel ? 1 : 2).join(' ');
      const entry = postBoard({ channel, from: flags.from || flags.me, key: flags.key || '', body }, busDir);
      out({ ok: true, entry });
      return;
    }
    case 'board-read': {
      const channel = flags.channel || pos[1] || 'default';
      out({ ok: true, ...readBoard({ channel, limit: flags.limit || 30 }, busDir) });
      return;
    }
    case 'peek-transcript': {
      const target = flags.target || pos[1];
      const turns = flags.turns || 8;
      const maxChars = flags['max-chars'] || 1200;
      out({ ok: true, ...peekTranscript({ target, turns, maxChars }, busDir) });
      return;
    }
    default: {
      out({
        ok: true,
        usage: [
          'bus.mjs register [--alias NAME] [--role DESC] [--title TITLE]',
          'bus.mjs peers',
          'bus.mjs send <to-id|prefix|alias|all> <message> [--subject SUBJ] [--attach f1,f2] [--wait-reply SEC]',
          'bus.mjs read [--peek] [--limit N]',
          'bus.mjs wait [--timeout SEC]',
          'bus.mjs history [peer] [--limit N]',
          'bus.mjs board-post <channel> <message> [--key KEY]',
          'bus.mjs board-read <channel> [--limit N]',
          'bus.mjs peek-transcript <conv-id|prefix|alias> [--turns N]',
        ],
      });
    }
  }
}

main().catch((err) => {
  process.stderr.write(`agent-bus error: ${err?.message || err}\n`);
  process.exit(1);
});
