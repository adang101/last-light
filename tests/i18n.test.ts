import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatNumber, getLocale, hasKey, onLocaleChange, setLocale, t, tables } from '../src/i18n';
import { pseudoLocalize } from '../src/i18n/pseudo';

afterEach(() => {
  setLocale('en');
  vi.restoreAllMocks();
});

describe('i18n', () => {
  it('translates plain keys', () => {
    expect(t('ui.title.start')).toBe('Start');
  });

  it('handles ICU plurals', () => {
    expect(t('ui.title.version', { count: 1, enemies: 2, weapons: 12 })).toContain(
      '1 soldier class ',
    );
    expect(t('ui.title.version', { count: 6, enemies: 1, weapons: 12 })).toContain(
      '6 soldier classes',
    );
    expect(t('ui.title.version', { count: 6, enemies: 1, weapons: 12 })).toContain('1 enemy type ');
  });

  it('substitutes placeholder names from the table', () => {
    expect(t('ui.title.tagline')).toBe(
      `Grow on ${tables.en['name.cinder']}. Stay quiet. The Pale are listening.`,
    );
    expect(t('class.engineer.role')).toContain(tables.en['name.vael']);
  });

  it('caller variables are applied', () => {
    expect(t('ui.title.version', { count: 2, enemies: 2, weapons: 2 })).toContain('Ashes of Eden');
  });

  it('switches locale at runtime and notifies subscribers', () => {
    const seen: string[] = [];
    const off = onLocaleChange((l) => seen.push(l));
    setLocale('en-XA');
    expect(getLocale()).toBe('en-XA');
    expect(t('ui.title.start')).toBe('[Šţàŕţ~~]');
    expect(t('ui.title.start')).not.toBe('Start');
    setLocale('en');
    expect(t('ui.title.start')).toBe('Start');
    off();
    setLocale('en-XA');
    expect(seen).toEqual(['en-XA', 'en']);
  });

  it('pseudo-locale keeps variables and plural syntax intact', () => {
    setLocale('en-XA');
    const s = t('ui.title.version', { count: 3, enemies: 1, weapons: 12 });
    expect(s).toContain('3 ');
    expect(s).not.toContain('{');
    expect(pseudoLocalize('Hello {name}')).toMatch(/\{name\}/);
  });

  it('placeholder names stay unmodified in the pseudo-locale', () => {
    setLocale('en-XA');
    expect(t('ui.title.tagline')).toContain(tables.en['name.cinder']);
  });

  it('warns loudly and returns the key when missing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(t('does.not.exist')).toBe('does.not.exist');
    expect(warn).toHaveBeenCalledOnce();
    expect(hasKey('does.not.exist')).toBe(false);
  });

  it('rejects unknown locales', () => {
    // @ts-expect-error deliberately invalid
    expect(() => setLocale('xx')).toThrow();
  });

  it('formats numbers with Intl', () => {
    expect(formatNumber(1234567.5)).toBe('1,234,567.5');
  });

  it('every english message compiles as ICU', () => {
    const VARS = {
      // the screen reader mirror (M4h)
      reason: 'Reason',
      x: 1,
      y: 1,
      deck: 1,
      column: 1,
      section: 'upper bow',
      count: 1,
      survivors: 1,
      officers: 1,
      officersOf: 1,
      // Act II's screens (M4g)
      passed: 1,
      ambushes: 1,
      // the ship battle (M4k)
      speed: 1,
      seconds: 1,
      layers: 1,
      pips: 1,
      craft: 1,
      crew: 1,
      role: 'Role',
      hull: 1,
      posts: 1,
      systems: 'Guns',
      said: 'Words',
      arrow: '>',
      more: '',
      // the probe wreck (M4g)
      trust: 1,
      of: 1,
      people: 1,
      sent: 1,
      enemies: 1,
      weapons: 1,
      turn: 1,
      tiles: 1,
      amount: 1,
      remaining: 1,
      damage: 1,
      chance: 1,
      band: 'good',
      shield: 1,
      health: 1,
      unit: 'Unit',
      target: 'Target',
      // battle HUD
      level: 1,
      phase: 'Phase',
      name: 'Name',
      class: 'Class',
      hp: 1,
      max: 1,
      cur: 1,
      n: 1,
      ap: 1,
      value: '+1',
      list: 'a, b',
      hit: 1,
      graze: 1,
      crit: 1,
      min: 1,
      turns: 1,
      alive: 1,
      total: 1,
      killed: 1,
      // calls (M4k)
      call: 'Call',
      colonists: 1,
      hexes: 1,
      gear: 'yes',
      lead: 'yes',
      // colony report
      room: 'Room',
      rooms: 'Rooms',
      layer: 1,
      resource: 'Rations',
      duration: '1h',
      days: 7,
      d: 1,
      h: 1,
      m: 1,
      a: 'A',
      b: 'B',
      names: 'A',
      time: '12:00',
      before: 1,
      after: 1,
      // eden
      settlement: 'Base',
      improvement: 'Farm',
      down: 1,
      up: 1,
      // eden view
      q: 1,
      r: 1,
      cost: 1,
      desc: 'Desc',
      item: 'Item',
      ability: 'Ability',
      mark: 1,
      hours: 1,
      limit: 1,
      pop: 1,
      housing: 1,
      age: '1h',
      need: 2,
      rank: 1,
      crewed: 1,
      built: 1,
      free: 1,
      rate: 1,
      risk: 1,
      text: 'Text',
      detail: 'Detail',
      done: 1,
      s: 1,
      // colony view
      cap: 1,
      supply: 1,
      demand: 1,
      beds: 1,
      percent: 1,
      minutes: 1,
      tier: 1,
      cells: 1,
      skill: 'Skill',
      fit: '1.0',
      // colony people
      why: 'Fed +10',
      staffed: 1,
      morale: 50,
      job: 'Idle',
      // missions
      kind: 'Scout',
      hex: '1,0',
      outcome: 'success',
      injured: 1,
      dead: 0,
      xp: 10,
      loot: 'Alloys',
      // squads and briefings
      armor: 1,
      back: '30 min',
      doctrine: 'Standard',
      each: 20,
      full: 20,
      gain: 10,
      garrison: 60,
      mode: 'Auto-resolve',
      out: '45 min',
      partial: 10,
      ready: 3,
      roll: 40,
      skills: 'Combat 5',
      state: 'Heading out',
      status: 'Ready',
      strength: 90,
      weapon: 1,
      place: 'Flats, 2 hexes E of Landfall Base',
      what: 'Flats',
      from: 'Landfall Base',
      dir: 'E',
      odds: 'Odds 60%',
      now: 'full',
      then: 'partial',
      wounded: 1,
      wait: '1 h',
      loss: 'no output lost',
      // the Aegis screens (M3d)
      footprint: 34,
      next: 45,
      points: 12,
      per: 2,
      pressure: 3,
      radius: 3,
      tierName: 'Watchful',
      countdown: 'Shuttle in 1 h',
      manifest: 'Down 1, up 1',
      force: 30,
      units: 9,
      span: '1 h 23 min',
      alloys: 120,
      have: 80,
      salvage: 2,
      order: 'Burn hard',
      parts: 'base 10, vigil +5',
      // mission battles
      pct: 50,
      arrived: 20,
      waves: 2,
      elapsed: 30,
      attempts: 1,
      id: '1',
      kills: 1,
      // research and trust (M4a)
      node: 'Node',
      who: 'Wren',
      change: '+5',
      detection: 2,
      to: 55,
      // research screens (M4a)
      officer: 'Wren',
      data: 50,
      other: 'Node',
      queued: 1,
      running: 1,
      // soldier screens (M4b)
      busy: 1,
      waiting: 1,
      left: '1 h',
      slot: 'Weapon',
      branch: 1,
      used: 1,
      label: 1,
      // ship defense screens (M4c)
      stop: 20,
      mult: 1.5,
      injury: 3,
      base: 5,
      window: '14:00 to 22:00',
      given: 'Ana',
      family: 'Bo',
      note: 'Point Defense offline',
      region: 'Ashfall Canyon',
      combat: 3,
      // the opening (M4k)
      marine1: 'Ana Bo',
      // prologue screens (M4j)
      grade: 'A',
      rating: 1,
      load: 'Spares',
      no: 1,
      post: 'Escort',
      banked: 0,
      wakes: 6,
      cryo: 50,
      pilot: 'Vale',
      // the Signal (M4d)
      added: 2,
      signature: 18,
      floor: 8,
      source: 'a Capture landing',
      until: '14:00',
      // the Act II regions (M4f)
      t1: 300,
      t2: 800,
      t3: 2000,
      // the ground war (M4e)
      event: 'Ambush',
      choice: 'dug in',
      option: 'an orbital strike',
      held: 2,
      spike: 4,
      ammo: 1,
      tag: 1,
      // the calls' screens (M4k)
      pay: '40 Alloys.',
      real: 70,
      trap: 40,
    };
    for (const key of Object.keys(tables.en)) {
      expect(() => t(key, VARS), key).not.toThrow();
    }
  });
});
