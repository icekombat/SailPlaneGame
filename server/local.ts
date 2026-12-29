import { createHash, randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { MAX_BYTES, readCode } from '../src/net/protocol.ts';
import { Room, type Line } from './room.ts';

/**
 * Derselbe Lobbyserver für den eigenen Rechner, er läuft in „npm run dev“ und „npm run preview“ mit (scripts/vite-plugins.ts).
 * Spricht gerade so viel WebSocket, wie das Spiel braucht, damit nichts installiert werden muss.
 */

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const TEXT = 1;
const CLOSE = 8;
const PING = 9;
const PONG = 10;

function frame(kind: number, body: Buffer): Buffer {
  const long = body.length > 125;
  const head = Buffer.alloc(long ? (body.length > 65535 ? 10 : 4) : 2);
  head[0] = 0x80 | kind;
  if (!long) head[1] = body.length;
  else if (head.length === 4) {
    head[1] = 126;
    head.writeUInt16BE(body.length, 2);
  } else {
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(body.length), 2);
  }
  return Buffer.concat([head, body]);
}

const rooms = new Map<string, Room>();

function roomOf(code: string): Room {
  let room = rooms.get(code);
  if (!room) {
    rooms.set(code, (room = new Room(Date.now, Math.random, randomUUID)));
    const timer = setInterval(() => {
      room!.tick();
      if (!room!.deserted) return;
      clearInterval(timer);
      rooms.delete(code);
    }, 1000);
    timer.unref();
  }
  return room;
}

/** Nimmt Verbindungen unter /lobby/CODE an, alles andere gehört Vite. */
export function upgrade(request: IncomingMessage, socket: Duplex): void {
  const path = /^\/lobby\/(\w+)/.exec(request.url ?? '');
  if (!path) return;
  const code = readCode(path[1]);
  const key = request.headers['sec-websocket-key'];
  // Nur die eigene Seite: Sonst könnte jede fremde Seite im selben Browser mitreden.
  const origin = request.headers.origin;
  if (!code || !key || (origin && new URL(origin).host !== request.headers.host)) return void socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(key + GUID).digest('base64')}\r\n\r\n`);
  const room = roomOf(code);
  const write = (kind: number, body: Buffer) => { if (socket.writable) socket.write(frame(kind, body)); };
  const line: Line = {
    send: (text) => write(TEXT, Buffer.from(text)),
    close: () => {
      write(CLOSE, Buffer.from([0x03, 0xe8]));
      socket.end();
    },
  };
  room.open(line);
  let rest: Buffer = Buffer.alloc(0);
  socket.on('data', (chunk: Buffer) => {
    rest = Buffer.concat([rest, chunk]);
    while (rest.length >= 2) {
      const kind = rest[0] & 15;
      let size = rest[1] & 127;
      let at = 2;
      if (size === 126) {
        if (rest.length < 4) return;
        size = rest.readUInt16BE(2);
        at = 4;
      }
      // Browser verschlüsseln jede Nachricht mit einer Maske, und längere als erlaubt gibt es nicht.
      if (!(rest[1] & 128) || size > MAX_BYTES * 2) return void socket.destroy();
      if (rest.length < at + 4 + size) return;
      const mask = rest.subarray(at, at + 4);
      const body = Buffer.from(rest.subarray(at + 4, at + 4 + size));
      for (let i = 0; i < size; i++) body[i] ^= mask[i % 4];
      rest = rest.subarray(at + 4 + size);
      if (kind === TEXT) room.receive(line, body.toString('utf8'));
      else if (kind === PING) write(PONG, body);
      else if (kind === CLOSE) line.close();
    }
  });
  socket.on('error', () => socket.destroy());
  socket.on('close', () => room.lost(line));
}
