import { describe, expect, it } from 'vitest';
import { build, emptyRow, parse, type Row } from './grammar';

const row = (p: Partial<Row>): Row => ({ ...emptyRow('WTS', ''), ...p });
const pick = (rows: Row[]) => rows.map(({ kind, qty, item, price, unit, forQty, forItem }) => ({ kind, qty, item, price, unit, forQty, forItem }));

describe('build', () => {
  it('groups items under one prefix', () => {
    const rows = [row({ kind: 'WTB', qty: '10k', item: 'Green Dye' }), row({ kind: 'WTB', qty: '10k', item: 'Snowball' })];
    expect(build(rows)).toEqual(['[WTB] 10k ((Green Dye)) | 10k ((Snowball))']);
  });

  it('mixes kinds in order of first appearance', () => {
    const rows = [
      row({ kind: 'WTS', qty: '5k', item: 'Orange Juice', price: '35', unit: 'g' }),
      row({ kind: 'WTB', qty: '2k', item: 'Iron', price: '10', unit: 'g/k' }),
      row({ kind: 'WTS', item: 'Apple', unit: 'nyp' }),
    ];
    expect(build(rows)).toEqual(['[WTS] 5k ((Orange Juice)) 35g | ((Apple)) nyp | [WTB] 2k ((Iron)) 10g/k']);
  });

  it('formats WTT pairs', () => {
    expect(build([row({ kind: 'WTT', qty: '5', item: 'Snowball', forQty: '1', forItem: 'Green Dye' })])).toEqual([
      '[WTT] 5 ((Snowball)) for 1 ((Green Dye))',
    ]);
  });

  it('repeats the prefix and uses a custom separator', () => {
    const rows = [row({ kind: 'WTB', item: 'A' }), row({ kind: 'WTB', item: 'B' })];
    expect(build(rows, { sep: ', ', repeatPrefix: true, maxChars: 0 })).toEqual(['[WTB] ((A)), [WTB] ((B))']);
  });

  it('splits by max characters, each message keeping its prefix', () => {
    const rows = ['Aaaa', 'Bbbb', 'Cccc'].map((item) => row({ kind: 'WTB', item }));
    expect(build(rows, { sep: ' | ', repeatPrefix: false, maxChars: 25 })).toEqual(['[WTB] ((Aaaa)) | ((Bbbb))', '[WTB] ((Cccc))']);
    expect(build(rows, { sep: ' | ', repeatPrefix: false, maxChars: 24 })).toEqual(['[WTB] ((Aaaa))', '[WTB] ((Bbbb))', '[WTB] ((Cccc))']);
  });

  it('skips rows without an item name', () => {
    expect(build([row({ qty: '5' })])).toEqual([]);
  });
});

describe('parse', () => {
  it('reads the example from chat', () => {
    expect(pick(parse('WTB 10k ((Green Dye)) | 10k ((Snowball))').rows)).toEqual([
      row({ kind: 'WTB', qty: '10k', item: 'Green Dye' }),
      row({ kind: 'WTB', qty: '10k', item: 'Snowball' }),
    ]);
  });

  it('reads WTB and WTS in the same message with prices', () => {
    const { rows } = parse('WTS 5k ((Orange Juice)) 35g | 2k ((Apple)) nyp WTB 2k ((Iron)) 10g/k, ((Wood)) 3ap');
    expect(pick(rows)).toEqual([
      row({ kind: 'WTS', qty: '5k', item: 'Orange Juice', price: '35', unit: 'g' }),
      row({ kind: 'WTS', qty: '2k', item: 'Apple', unit: 'nyp' }),
      row({ kind: 'WTB', qty: '2k', item: 'Iron', price: '10', unit: 'g/k' }),
      row({ kind: 'WTB', item: 'Wood', price: '3', unit: 'ap' }),
    ]);
  });

  it('treats a bare number before a separator as the previous price', () => {
    expect(pick(parse('WTS ((A)) 35 | ((B))').rows)).toEqual([row({ item: 'A', price: '35' }), row({ item: 'B' })]);
  });

  it('reads WTT pairs', () => {
    expect(pick(parse('WTT 5 ((Snowball)) for 1 ((Green Dye)) | ((Iron)) for ((Wood))').rows)).toEqual([
      row({ kind: 'WTT', qty: '5', item: 'Snowball', forQty: '1', forItem: 'Green Dye' }),
      row({ kind: 'WTT', item: 'Iron', forItem: 'Wood' }),
    ]);
  });

  it('is case-insensitive and ignores prefix words inside item names', () => {
    expect(pick(parse('wtb ((Wts Thing)) 5G/K').rows)).toEqual([row({ kind: 'WTB', item: 'Wts Thing', price: '5', unit: 'g/k' })]);
  });

  it('handles repeated prefixes and several lines', () => {
    expect(pick(parse('WTB ((A)) | WTB ((B))\nWTS 3 ((C))').rows)).toEqual([
      row({ kind: 'WTB', item: 'A' }),
      row({ kind: 'WTB', item: 'B' }),
      row({ kind: 'WTS', qty: '3', item: 'C' }),
    ]);
  });

  it('reads bracketed prefixes, with or without spaces', () => {
    expect(pick(parse('[WTS] 5 ((A)) 10g | [wtb]((B)) nyp').rows)).toEqual([
      row({ kind: 'WTS', qty: '5', item: 'A', price: '10', unit: 'g' }),
      row({ kind: 'WTB', item: 'B', unit: 'nyp' }),
    ]);
  });

  it('reads item names that contain brackets', () => {
    expect(pick(parse('[WTS] 2 ((Pot of Gold (Large))) 500g | ((Iron)) 5g').rows)).toEqual([
      row({ qty: '2', item: 'Pot of Gold (Large)', price: '500', unit: 'g' }),
      row({ item: 'Iron', price: '5', unit: 'g' }),
    ]);
    expect(pick(parse('WTT ((Pot of Gold (Small))) for 2 ((Pot of Gold (Medium)))').rows)).toEqual([
      row({ kind: 'WTT', item: 'Pot of Gold (Small)', forQty: '2', forItem: 'Pot of Gold (Medium)' }),
    ]);
  });

  it('warns when there are no (( )) items', () => {
    expect(parse('WTB green dye').warnings[0]).toMatch(/\(\( \)\)/);
  });

  it('round-trips build -> parse', () => {
    const rows = [
      row({ kind: 'WTS', qty: '5k', item: 'Orange Juice', price: '35', unit: 'g' }),
      row({ kind: 'WTS', qty: '1', item: 'Apple', unit: 'nyp' }),
      row({ kind: 'WTB', qty: '2k', item: 'Iron', price: '1.5', unit: 'ap/k' }),
      row({ kind: 'WTB', qty: '2', item: 'Pot of Gold (Medium)', price: '900', unit: 'g' }),
      row({ kind: 'WTT', qty: '5', item: 'Snowball', forQty: '1', forItem: 'Green Dye' }),
      row({ kind: 'WTT', qty: '1', item: 'Pot of Gold (Large)', forQty: '3', forItem: 'Pot of Gold (Small)' }),
    ];
    for (const opts of [
      { sep: ' | ', repeatPrefix: false, maxChars: 0 },
      { sep: ', ', repeatPrefix: true, maxChars: 0 },
      { sep: ' - ', repeatPrefix: false, maxChars: 0 },
      { sep: ' ', repeatPrefix: true, maxChars: 0 },
    ]) {
      expect(pick(parse(build(rows, opts).join('\n')).rows), JSON.stringify(opts)).toEqual(rows);
    }
  });
});
