import { beforeEach, describe, expect, it, vi } from 'vitest';

const RESOLVED_KEY = 'lumi.coverResolution';
const BUST_KEY = 'lumi.coverBust';
const COVER = 'https://covers.example/1.jpg';

/** The module keeps the maps in memory; a new copy is what a reload gives. */
const reload = () => {
  vi.resetModules();
  return import('../../utils/coverCache');
};

const stored = (key: string) => JSON.parse(sessionStorage.getItem(key) ?? '');

const BROKEN = [
  ['a cut text', '{"id:1":"https://cov'],
  ['null', 'null'],
  ['a list', '["id:1"]'],
  ['a map with values of another type', '{"id:1":{},"1":{}}'],
];

describe('coverCache', () => {
  beforeEach(() => sessionStorage.clear());

  it.each(BROKEN)('starts the covers empty from %s', async (_, entry) => {
    sessionStorage.setItem(RESOLVED_KEY, entry);

    const cache = await reload();
    expect(cache.getResolvedCover('id:1')).toBeUndefined();

    cache.setResolvedCover('id:1', COVER);
    expect(stored(RESOLVED_KEY)).toEqual({ 'id:1': COVER });
    expect((await reload()).getResolvedCover('id:1')).toBe(COVER);
  });

  it.each(BROKEN)('starts the versions empty from %s', async (_, entry) => {
    sessionStorage.setItem(BUST_KEY, entry);

    const cache = await reload();
    expect(cache.getCoverBustVersion('1')).toBeUndefined();

    cache.bustCover('1');
    expect(stored(BUST_KEY)).toEqual({ '1': expect.any(Number) });
    expect((await reload()).getCoverBustVersion('1')).toEqual(
      expect.any(Number),
    );
  });

  it('reads the stored covers, "no cover" included', async () => {
    sessionStorage.setItem(
      RESOLVED_KEY,
      JSON.stringify({ 'id:1': COVER, 'id:2': '' }),
    );

    const cache = await reload();

    expect(cache.getResolvedCover('id:1')).toBe(COVER);
    expect(cache.getResolvedCover('id:2')).toBe('');
  });

  it('reads the stored versions', async () => {
    sessionStorage.setItem(BUST_KEY, '{"1":1700000000000}');

    expect((await reload()).getCoverBustVersion('1')).toBe(1700000000000);
  });
});
