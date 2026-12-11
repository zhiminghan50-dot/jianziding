import test from 'node:test';
import assert from 'node:assert/strict';
import type { Server, Socket } from 'socket.io';
import { RoomManager } from '../server/roomManager.ts';
import type { VoiceBroadcastPayload } from '../shared/types.ts';

function makeSampleWavBase64(): string {
  const sampleRate = 12000;
  const numSamples = 6000;
  const buf = Buffer.alloc(44 + numSamples * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + numSamples * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(numSamples * 2, 40);
  for (let i = 0; i < numSamples; i++) {
    const val = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 16000);
    buf.writeInt16LE(val, 44 + i * 2);
  }
  return buf.toString('base64');
}

test('RoomManager broadcasts valid WAV voice payload to the whole room and rejects empty audio', () => {
  const emitted: Array<{ target: string; event: string; payload: unknown }> = [];
  const fakeIo = {
    to(target: string) {
      return {
        emit(event: string, payload: unknown) {
          emitted.push({ target, event, payload });
        },
      };
    },
  } as unknown as Server;

  const makeSocket = (id: string) =>
    ({
      id,
      join: () => {},
      leave: () => {},
    }) as unknown as Socket;

  const rm = new RoomManager(fakeIo);
  const sockA = makeSocket('sock_iphone');
  const sockB = makeSocket('sock_android');

  const createRes = rm.createRoom(sockA, {
    playerId: 'iphone_host',
    name: '苹果房主',
    avatar: '🦁',
    config: {
      playerCount: 4,
      winMode: 'FIRST_OUT',
      teamVisibility: 'HIDDEN',
      allowDoubling: true,
      totalRounds: 8,
    },
  });
  assert.equal(createRes.ok, true);
  if (!createRes.ok) return;

  const joinRes = rm.joinRoom(sockB, {
    roomCode: createRes.roomCode,
    playerId: 'android_friend',
    name: '安卓好友',
    avatar: '🐯',
  });
  assert.equal(joinRes.ok, true);

  // Reject too-short audio
  const badRes = rm.handleVoice(sockA, { audioBase64: 'short', durationMs: 100 });
  assert.equal(badRes.ok, false);

  // Broadcast valid WAV from iPhone host to entire room
  const wavBase64 = makeSampleWavBase64();
  const sendRes = rm.handleVoice(sockA, {
    audioBase64: wavBase64,
    durationMs: 1450,
  });
  assert.equal(sendRes.ok, true);

  const voiceEvents = emitted.filter((e) => e.event === 'room:voice');
  assert.equal(voiceEvents.length, 1);
  assert.equal(voiceEvents[0].target, createRes.roomCode);

  const payload = voiceEvents[0].payload as VoiceBroadcastPayload;
  assert.equal(payload.seatIndex, 0);
  assert.equal(payload.senderName, '苹果房主');
  assert.equal(payload.durationMs, 1450);
  assert.equal(payload.audioBase64, wavBase64);

  const decoded = Buffer.from(payload.audioBase64, 'base64');
  assert.equal(decoded.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(decoded.subarray(8, 12).toString('ascii'), 'WAVE');
});
