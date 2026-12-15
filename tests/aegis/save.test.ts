import { describe, expect, it } from 'vitest';
import { migrateColony } from '../../src/shared/colony/migrate';
import { SyncError, parseSyncRequest } from '../../src/shared/colony/sync';
import { founded } from '../eden/helpers';

const request = (action: unknown) => ({
  slot: 0,
  op: 'actions',
  baseSeq: 0,
  actions: [{ seq: 1, minute: 1, action }],
});

describe('v4 saves from before the Aegis', () => {
  it('load with Aegis state and shuttle defaults, and serialize the same way twice', () => {
    const { s } = founded(5);
    const old = JSON.parse(JSON.stringify(s)) as {
      eden: { shuttle: Record<string, unknown> };
    } & Record<string, unknown>;
    delete old.aegis;
    for (const k of ['order', 'chaffNext', 'flyAt', 'readyAt', 'destroyed', 'upgrades']) {
      delete old.eden.shuttle[k];
    }
    const loaded = migrateColony(JSON.stringify(old));
    expect(loaded.aegis.tier).toBe(1);
    expect(loaded.aegis.attacks).toEqual([]);
    expect(loaded.eden.shuttle.order).toBe('standard');
    expect(loaded.eden.shuttle.upgrades).toEqual([]);
    expect(loaded.eden.shuttle.destroyed).toBe(false);
    const again = migrateColony(JSON.stringify(loaded));
    expect(JSON.stringify(again)).toBe(JSON.stringify(loaded));
  });
});

describe('sync accepts the Aegis actions only when well-formed', () => {
  it('parses the five new actions', () => {
    for (const a of [
      { type: 'station', settlementId: 's1', soldierIds: ['c1'] },
      { type: 'relieve', soldierIds: ['c1'] },
      { type: 'respond', attackId: 'a1', response: 'auto' },
      { type: 'runOrder', order: 'burn' },
      { type: 'upgradeShuttle', upgrade: 'armor_plating' },
    ]) {
      expect(() => parseSyncRequest(request(a)), a.type).not.toThrow();
    }
  });

  it('rejects malformed ones', () => {
    for (const a of [
      { type: 'station', settlementId: 1, soldierIds: ['c1'] },
      { type: 'station', settlementId: 's1', soldierIds: 'c1' },
      { type: 'relieve', soldierIds: [3] },
      { type: 'respond', attackId: 'a1', response: 'flee' },
      { type: 'respond', attackId: 4, response: 'auto' },
      { type: 'runOrder', order: 5 },
      { type: 'upgradeShuttle' },
    ]) {
      expect(() => parseSyncRequest(request(a)), JSON.stringify(a)).toThrow(SyncError);
    }
  });
});
