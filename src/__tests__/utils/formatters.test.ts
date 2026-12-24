import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import {
  formatarNome,
  fromIsoDate,
  fromLibraryDay,
  toCalendarDay,
  toIsoDate,
  toLibraryDay,
} from '../../utils/formatters';

describe('formatarNome', () => {
  it('deve formatar um nome simples corretamente', () => {
    const nome = 'joão da silva';
    const resultado = formatarNome(nome);
    expect(resultado).toBe('João da Silva');
  });

  it('deve lidar com nomes completamente em maiúsculas', () => {
    const nome = 'MARIA OLIVEIRA';
    const resultado = formatarNome(nome);
    expect(resultado).toBe('Maria Oliveira');
  });

  it('deve manter preposições comuns em minúsculas', () => {
    const nome = 'carlos de souza e santos';
    const resultado = formatarNome(nome);
    expect(resultado).toBe('Carlos de Souza e Santos');
  });

  it('deve retornar "-" para entradas nulas ou indefinidas', () => {
    expect(formatarNome(null)).toBe('-');
    expect(formatarNome(undefined)).toBe('-');
  });

  it('deve lidar com strings vazias retornando "-"', () => {
    expect(formatarNome('')).toBe('-');
  });

  it('deve lidar com espaços extras entre os nomes', () => {
    const nome = '  pedro   dos   reis  ';
    const resultado = formatarNome(nome);
    expect(resultado).toBe('Pedro dos Reis');
  });
});

describe.each(['America/Sao_Paulo', 'Asia/Tokyo'])(
  'toIsoDate and fromIsoDate in %s',
  (zone) => {
    afterEach(() => vi.unstubAllEnvs());

    it('keep the local day from the first to the last minute', () => {
      vi.stubEnv('TZ', zone);
      expect(toIsoDate(new Date(2026, 2, 5, 0, 0))).toBe('2026-03-05');
      expect(toIsoDate(new Date(2026, 2, 5, 23, 59))).toBe('2026-03-05');
    });

    it.each(['2026-02-28', '2028-02-29', '2026-04-30', '2026-12-31'])(
      'read %s as local midnight and write it back',
      (iso) => {
        vi.stubEnv('TZ', zone);
        const date = fromIsoDate(iso);
        expect(date.getHours()).toBe(0);
        expect(date.getDate()).toBe(Number(iso.slice(8)));
        expect(toIsoDate(date)).toBe(iso);
      },
    );
  },
);

describe.each([
  'America/Sao_Paulo',
  'Europe/Lisbon',
  'Asia/Tokyo',
  'Pacific/Kiritimati',
])('toLibraryDay and fromLibraryDay in %s', (zone) => {
  beforeEach(() => void vi.stubEnv('TZ', zone));
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['2026-03-25T01:00:00Z', '2026-03-24'],
    ['2026-03-25T02:59:59Z', '2026-03-24'],
    ['2026-03-25T03:00:00Z', '2026-03-25'],
    ['2026-03-25T12:00:00-03:00', '2026-03-25'],
    ['2027-01-01T08:00:00+09:00', '2026-12-31'],
    ['2026-03-25', '2026-03-25'],
  ])('reads %s as %s', (value, day) => {
    expect(toLibraryDay(value)).toBe(day);
  });

  it('reads a Date as the library day', () => {
    expect(toLibraryDay(new Date('2026-03-25T01:00:00Z'))).toBe('2026-03-24');
  });

  // 2018-11-04 e 2019-02-16: começo e fim do horário de verão da biblioteca.
  it.each(['2018-11-04', '2019-02-16', '2028-02-29', '2026-12-31'])(
    'reads back %s after writing it',
    (day) => {
      const instant = fromLibraryDay(day);
      expect(instant).toBe(`${day}T12:00:00-03:00`);
      expect(toLibraryDay(instant)).toBe(day);
    },
  );
});

describe('empty library days', () => {
  it.each(['', null, undefined])('keeps %j empty', (value) => {
    expect(toLibraryDay(value)).toBe('');
  });

  it('writes no instant for an empty day', () => {
    expect(fromLibraryDay('')).toBe('');
  });
});

describe('toCalendarDay', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each(['America/Sao_Paulo', 'Asia/Tokyo'])(
    'in %s, keeps the written day',
    (zone) => {
      vi.stubEnv('TZ', zone);
      expect(toCalendarDay('2020-05-20')).toBe('2020-05-20');
      expect(toCalendarDay('2020-05-20T00:00:00Z')).toBe('2020-05-20');
    },
  );
});
