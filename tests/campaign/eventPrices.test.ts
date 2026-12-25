/** Every story event's choice that takes stock says so on its button, in the data's own numbers, and no other does. */
import { describe, expect, it } from 'vitest';
import { ACT_TWO_EVENTS, COURIER_EVENT } from '../../src/data/campaign/actTwo';
import { EVENTS } from '../../src/data/campaign/events';
import { t } from '../../src/i18n';

const WORD = { rations: 'Rations', alloys: 'Alloys', data: 'Data', cryo: 'Cryo' } as const;

describe('the price on an event choice', () => {
  const choices = [...EVENTS, ...ACT_TWO_EVENTS, COURIER_EVENT].flatMap((e) =>
    e.choices.map((c, i) => ({ id: `${e.id}.${i}`, event: e.id, i, effects: c.effects })),
  );

  it.each(choices)('$id', ({ event, i, effects }) => {
    const label = t(`campaign.event.${event}.choice.${i}`);
    const costs = effects.flatMap((f) =>
      f.kind === 'resource' && f.amount < 0 ? [`${-f.amount} ${WORD[f.resource]}`] : [],
    );
    const named = /\(([^)]*)\)$/.exec(label)?.[1]?.split(', ') ?? [];
    expect(named).toEqual(costs);
  });
});
