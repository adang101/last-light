import { it } from 'vitest';
import { actTwoStartTo } from './campaign/actTwoStart';
import { simulate } from '../src/shared/colony/sim';
import { nextCard } from '../src/game/story/storyModel';
it('probe', () => {
  const at = Date.UTC(2030, 0, 15, 12, 0) / 60000;
  for (const seed of [1, 2, 3, 4, 5]) {
    try {
      const s = actTwoStartTo(seed, at);
      const seen = new Set<string>();
      const cards: string[] = [];
      for (let c; (c = nextCard(s, (id) => seen.has(id))) && cards.length < 9; ) { cards.push(c.id); seen.add(c.id); }
      const later: string[] = [];
      let t = s;
      const ev: string[] = [];
      for (let m = 1; m <= 15; m++) {
        const r = simulate(t, at + m); t = r.state;
        ev.push(...r.events.map((e) => `${m}:${e.type}`));
        const c = nextCard(t, (id) => seen.has(id)); if (c) { later.push(`${m}:${c.id}`); seen.add(c.id); }
      }
      console.log(seed, cards, later, ev.filter((e) => !/tick|hour/.test(e)), 'inc', s.vault.incidents.length, s.aegis.attacks.length, JSON.stringify(s.signal?.sweep), s.colonists.length);
    } catch (e) { console.log(seed, String(e)); }
  }
}, 600_000);
