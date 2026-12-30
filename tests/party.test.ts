import { describe, expect, it } from 'vitest';
import * as party from '../src/core/party';
import type { RoundSetup } from '../src/core/party';

const setup: RoundSetup = {
  board: { size: 4, cells: ['C', 'A', 'X', 'X', 'X', 'T', 'S', 'X', 'QU', 'I', 'X', 'X', 'X', 'X', 'X', 'X'] },
  seconds: 60,
  minLength: 3,
};

function roomOf(...names: string[]) {
  const room = party.emptyRoom();
  const ids = names.map((name, i) => {
    const result = party.join(room, { key: `key-${name}-0000`, name, create: i === 0 });
    return (result as { id: number }).id;
  });
  return { room, ids };
}

describe('joining', () => {
  it('refuses unknown codes and taken codes', () => {
    expect(party.join(party.emptyRoom(), { key: 'abcdefgh', name: 'a', create: false })).toHaveProperty('error');
    const { room } = roomOf('ann');
    expect(party.join(room, { key: 'someone-else', name: 'b', create: true })).toHaveProperty('error');
  });

  it('gives a returning phone the same player, and the host role back', () => {
    const { room, ids: [ann, bo] } = roomOf('ann', 'bo');
    party.disconnect(room, ann);
    expect(party.hostId(room)).toBe(bo);
    expect(party.join(room, { key: 'key-ann-0000', name: 'Ann', create: false })).toEqual({ id: ann });
    expect(party.hostId(room)).toBe(ann);
    expect(room.players).toHaveLength(2);
  });

  it('never sends rejoin keys to players', () => {
    const { room, ids: [ann] } = roomOf('ann', 'bo');
    expect(JSON.stringify(party.view(room, ann, 0))).not.toContain('key-');
  });

  it('has a player limit', () => {
    const { room } = roomOf(...Array.from({ length: party.MAX_PLAYERS }, (_, i) => `p${i}`));
    expect(party.join(room, { key: 'one-too-many', name: 'x', create: false })).toHaveProperty('error');
  });
});

describe('a round', () => {
  it('only lets the host start, with a sensible board', () => {
    const { room, ids: [ann, bo] } = roomOf('ann', 'bo');
    expect(party.start(room, bo, setup, 0)).toBe(false);
    expect(party.start(room, ann, { ...setup, board: { size: 4, cells: ['A'] } }, 0)).toBe(false);
    expect(party.start(room, ann, setup, 0)).toBe(true);
    expect(party.start(room, ann, setup, 0)).toBe(false);
  });

  it('keeps only words that fit the board', () => {
    const { room, ids: [ann] } = roomOf('ann');
    party.start(room, ann, setup, 0);
    party.addWords(room, ann, { round: 1, words: ['cat', 'cat', 'dog', 'at', 'CAT', 42, 'quit'] }, 5000);
    expect(room.round!.words[ann]).toEqual(['cat', 'quit']);
    expect(party.addWords(room, ann, { round: 2, words: ['act'] }, 5000)).toBe(false);
  });

  it('ignores words sent long after the clock ran out', () => {
    const { room, ids: [ann] } = roomOf('ann');
    party.start(room, ann, setup, 0);
    expect(party.addWords(room, ann, { round: 1, words: ['cat'] }, room.round!.endsAt + party.GRACE_MS + 1)).toBe(false);
  });

  it('waits for every connected phone, but not forever', () => {
    const { room, ids: [ann, bo] } = roomOf('ann', 'bo');
    party.start(room, ann, setup, 0);
    const end = room.round!.endsAt;
    party.addWords(room, ann, { round: 1, words: [], done: true }, end);
    expect(party.finishIfReady(room, end)).toBe(false);
    expect(party.finishIfReady(room, end + party.GRACE_MS)).toBe(true);
    expect(party.view(room, bo, end).phase).toBe('results');
  });

  it('doubles words nobody else found, and keeps the words of a phone that dropped', () => {
    const { room, ids: [ann, bo] } = roomOf('ann', 'bo');
    party.start(room, ann, setup, 0);
    party.addWords(room, bo, { round: 1, words: ['cat', 'cats'] }, 10_000);
    party.disconnect(room, bo);
    const end = room.round!.endsAt;
    party.addWords(room, ann, { round: 1, words: ['cat'], done: true }, end);
    expect(party.finishIfReady(room, end)).toBe(true);
    // cat: shared, 1 point. cats: only Bo, 2 doubled.
    expect(room.results!.map((p) => [p.name, p.score])).toEqual([['bo', 5], ['ann', 1]]);
  });

  it('gives no bonus when playing alone', () => {
    expect(party.standings([{ id: 1, name: 'a', words: ['cats'] }])[0].score).toBe(2);
  });
});

describe('round options', () => {
  it('belong to the room, so a new host keeps them', () => {
    const room = party.emptyRoom();
    const { id: ann } = party.join(room, { key: 'key-ann-0000', name: 'Ann', create: true, settings: { size: 5, seconds: 60, minLength: 4 } }) as { id: number };
    const { id: bo } = party.join(room, { key: 'key-bo-00000', name: 'Bo', create: false, settings: { size: 6, seconds: 120, minLength: 3 } }) as { id: number };
    expect(party.view(room, bo, 0).settings).toEqual({ size: 5, seconds: 60, minLength: 4 });
    party.disconnect(room, ann);
    expect(party.hostId(room)).toBe(bo);
    expect(party.view(room, bo, 0).settings).toEqual({ size: 5, seconds: 60, minLength: 4 });
  });

  it('start with the defaults when nothing valid is sent', () => {
    const room = party.emptyRoom();
    party.join(room, { key: 'key-ann-0000', name: 'Ann', create: true, settings: { size: 9, seconds: 'x', minLength: 6 } });
    expect(room.settings).toEqual(party.DEFAULT_SETTINGS);
  });

  it('can only be changed by the host, between rounds, one valid part at a time', () => {
    const { room, ids: [ann, bo] } = roomOf('ann', 'bo');
    expect(party.setSettings(room, bo, { minLength: 4 })).toBe(false);
    expect(party.setSettings(room, ann, { minLength: 4, size: 5, seconds: 5, extra: 1 })).toBe(true);
    expect(room.settings).toEqual({ ...party.DEFAULT_SETTINGS, minLength: 4, size: 5 });
    party.start(room, ann, setup, 0);
    expect(party.setSettings(room, ann, { size: 6 })).toBe(false);
  });

  it('follow the round that was started', () => {
    const { room, ids: [ann] } = roomOf('ann');
    party.start(room, ann, { ...setup, seconds: 120, minLength: 4 }, 0);
    expect(room.settings).toEqual({ size: 4, seconds: 120, minLength: 4 });
  });

  it('allow rounds of 5+ letter words', () => {
    const { room, ids: [ann] } = roomOf('ann');
    expect(party.setSettings(room, ann, { minLength: 5 })).toBe(true);
    expect(party.start(room, ann, { ...setup, minLength: 5 }, 0)).toBe(true);
    expect(room.round!.setup.minLength).toBe(5);
  });

  it('are not changed by someone rejoining', () => {
    const { room, ids: [ann] } = roomOf('ann', 'bo');
    party.setSettings(room, ann, { minLength: 4 });
    party.join(room, { key: 'key-bo-0000', name: 'Bo', create: false, settings: { minLength: 3 } });
    expect(room.settings.minLength).toBe(4);
  });
});

describe('running score', () => {
  const play = (room: party.RoomState, host: number, words: Record<number, string[]>) => {
    party.start(room, host, setup, 0);
    for (const [id, list] of Object.entries(words)) party.addWords(room, +id, { round: room.round!.number, words: list, done: true }, 5000);
    party.finishIfReady(room, room.round!.endsAt + party.GRACE_MS);
  };
  const wins = (room: party.RoomState) => party.view(room, 1, 0).players.map((p) => p.wins);

  it('counts rounds won, and every winner of a tie', () => {
    const { room, ids: [ann, bo] } = roomOf('ann', 'bo');
    play(room, ann, { [ann]: ['cat'], [bo]: [] });
    expect(wins(room)).toEqual([1, 0]);
    play(room, ann, { [ann]: ['cat'], [bo]: ['cat'] });
    expect(wins(room)).toEqual([2, 1]);
    // Scoring the same round again changes nothing.
    party.finishIfReady(room, room.round!.endsAt + party.GRACE_MS);
    expect(wins(room)).toEqual([2, 1]);
  });

  it('gives nothing for an empty round or for playing alone', () => {
    const both = roomOf('ann', 'bo');
    play(both.room, both.ids[0], {});
    expect(wins(both.room)).toEqual([0, 0]);
    const solo = roomOf('ann');
    play(solo.room, solo.ids[0], { [solo.ids[0]]: ['cat'] });
    expect(wins(solo.room)).toEqual([0]);
  });
});

describe('removing a player', () => {
  it('is for the host only, and keeps that phone out', () => {
    const { room, ids: [ann, bo, cy] } = roomOf('ann', 'bo', 'cy');
    expect(party.remove(room, bo, cy)).toBe(false);
    expect(party.remove(room, ann, ann)).toBe(false);
    expect(party.remove(room, ann, 99)).toBe(false);
    expect(party.remove(room, ann, bo)).toBe(true);
    expect(room.players.map((p) => p.id)).toEqual([ann, cy]);
    expect(party.join(room, { key: 'key-bo-0000', name: 'bo', create: false })).toEqual({ error: party.REMOVED });
    expect(party.join(room, { key: 'key-dee-0000', name: 'dee', create: false })).toHaveProperty('id');
    expect(JSON.stringify(party.view(room, ann, 0))).not.toContain('key-');
  });
});

describe('reactions', () => {
  it('are for the lobby and the results, not the round', () => {
    const { room, ids: [ann] } = roomOf('ann', 'bo');
    expect(party.canReact(room, '🔥')).toBe(true);
    party.start(room, ann, setup, 0);
    expect(party.canReact(room, '🔥')).toBe(false);
    party.finishIfReady(room, 1e9);
    expect(party.canReact(room, '🔥')).toBe(true);
  });

  it('only come from the list', () => {
    const { room } = roomOf('ann', 'bo');
    for (const bad of ['💩', 'hello', '', undefined, 5, ['🔥']]) expect(party.canReact(room, bad)).toBe(false);
  });
});
