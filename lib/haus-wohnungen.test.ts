import { parseWohnungenGesamt } from './haus-wohnungen';

describe('parseWohnungenGesamt', () => {
  it.each([[null], [undefined], [''], ['   ']])('treats %p as not set', value => {
    expect(parseWohnungenGesamt(value)).toEqual({ value: null });
  });

  it.each([['1', 1], [' 12 ', 12], ['10000', 10000]])('accepts %p', (value, expected) => {
    expect(parseWohnungenGesamt(value)).toEqual({ value: expected });
  });

  it.each([['0'], ['-3'], ['4,5'], ['4.5'], ['1e3'], ['vier'], ['10001']])('rejects %p', value => {
    expect(parseWohnungenGesamt(value)).toEqual({ error: expect.stringContaining('ganze Zahl') });
  });
});
