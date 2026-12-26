/**
 * The player reads American spelling, in the prose as well as on the buttons (docs/voice.md). A word list, not a
 * dictionary: add to it whenever a British spelling slips through. The Plough is a name and keeps its own.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { tables } from '../../src/i18n';

/** Whole words, or beginnings of words where a `*` stands. */
const BRITISH = [
  'afterwards, towards, upwards, downwards, inwards, outwards, backwards, forwards',
  'armour*, behaviour*, clamour, colour*, favour*, flavour*, harbour*, honour*, humour, labour*, neighbour*, odour*, parlour, rumour*, savour*, vapour, vigour',
  'calibre, centre*, fibre, kilometre*, litre*, lustre, manoeuvre*, metre*, millimetre*, centimetre*, sabre, theatre*',
  '(?:anal|paral)ys(?:e|ed|es|ing), (?:apolog|author|critic|emphas|equal|item|memor|mobil|neutral|optim|organ|priorit|real|recogn|steril|stabil|synchron|util)is(?:e|ed|es|ing|ation)',
  'cancelled, cancelling, channelled, dialled, fuelled, fuelling, initialled, jewellery, labelled, labelling, levelled, levelling, marvellous, modelled, modelling, signalled, signalling, stencilled, travelled, travelling, traveller*, tunnelled',
  'aeroplane*, aluminium, ageing, baled out, burnt, catalogue*, cheque*, cosy, defence*, draught*, enrol, enrolment, fulfil, grey*, judgement*, kerb*, learnt, licence*, mould*, offence*, plier, practise*, programme*, pyjamas, sceptic*, spelt, spilt, storey*, sulphur, tonne*, tyre*, whilst, amongst',
]
  .join(', ')
  .split(', ');
const PATTERN = new RegExp(
  `\\b(?:${BRITISH.map((w) => (w.endsWith('*') ? `${w.slice(0, -1)}\\w*` : w)).join('|')})\\b`,
  'gi',
);
const found = (text: string): string[] => text.match(PATTERN) ?? [];

describe('American spelling', () => {
  it('knows a British word when it sees one', () => {
    expect(found('The grey armour, half a metre of it, was itemised.')).toHaveLength(4);
    expect(found('The gray armor lay a meter away from the Plough.')).toEqual([]);
  });

  it('is in every string of the game', () => {
    const bad = Object.entries(tables.en)
      // the old opening's words go when the new opening comes in
      .filter(([key]) => !key.startsWith('ui.prologue.'))
      .flatMap(([key, text]) => found(text).map((word) => `${key}: ${word}`));
    expect(bad).toEqual([]);
  });

  it('is in the script of the opening', () => {
    expect(found(readFileSync('docs/prologue-script.md', 'utf8'))).toEqual([]);
  });
});
