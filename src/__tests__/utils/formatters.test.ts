import { afterEach, describe, it, expect, vi } from 'vitest';
import {
  formatarNome,
  fromIsoDate,
  toIsoDate,
  toLocalDay,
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

describe('toLocalDay', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['America/Sao_Paulo', '2026-03-25T01:00:00Z', '2026-03-24'],
    ['America/Sao_Paulo', '2026-03-25T12:00:00-03:00', '2026-03-25'],
    ['America/Sao_Paulo', '2026-03-25', '2026-03-25'],
    ['Asia/Tokyo', '2026-03-24T16:00:00Z', '2026-03-25'],
    ['Asia/Tokyo', '2026-03-25', '2026-03-25'],
  ])('in %s, reads %s as %s', (zone, value, day) => {
    vi.stubEnv('TZ', zone);
    expect(toLocalDay(value)).toBe(day);
  });

  it.each(['', null, undefined])('keeps %j empty', (value) => {
    expect(toLocalDay(value)).toBe('');
  });
});
