import { describe, expect, it } from 'vitest';
import { buildColonyReport } from '../../src/shared/colony/report';
import { simulate } from '../../src/shared/colony/sim';
import { eventText } from '../../src/game/colony/colonyText';
import { entryText, lookupFrom } from '../../src/game/colony/reportText';
import { baseWithSquad, launch, mission, must, soldier, target } from './helpers';

describe('mission text', () => {
  it('every mission event and report line reads as a sentence, with no key or brace left over', () => {
    const { s, ids } = baseWithSquad(1);
    for (const id of ids) soldier(s, id).weaponMark = 40;
    const key = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', key, ids.slice(0, 4)));
    const m = mission(out);
    const sim = simulate(out, m.completeAt! + m.travelBack + 1);
    const lines = [
      ...[
        { type: 'mission_launched', minute: 0, missionId: m.id, kind: 'gather', hex: key },
        { type: 'mission_contact', minute: 1, missionId: m.id },
        ...sim.events,
      ].map((e) => eventText(e as never, out)),
    ].filter((l) => /squad|Gather|home/i.test(l));
    expect(lines.length).toBeGreaterThanOrEqual(3);
    const report = buildColonyReport(out, sim.state, sim.events);
    const entry = report.entries.find((e) => e.kind === 'mission')!;
    lines.push(entryText(entry, lookupFrom(out, sim.state)).text);
    for (const line of lines) {
      expect(line).not.toMatch(/[{}]|colony\.|mission\./);
      expect(line.length).toBeGreaterThan(8);
    }
  });
});
