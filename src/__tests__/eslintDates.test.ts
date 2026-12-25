import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

const eslint = new ESLint();

const dateErrors = async (code: string) => {
  const [result] = await eslint.lintText(code, { filePath: 'src/example.ts' });
  return result.messages.filter((m) => m.ruleId === 'no-restricted-syntax');
};

describe('lint of dates', () => {
  // A primeira análise carrega a configuração e os plugins; numa máquina lenta
  // isso passa do limite de um teste comum.
  beforeAll(async () => {
    await dateErrors('');
  }, 60_000);

  it.each([
    "new Date().toISOString().split('T')",
    'new Date().toISOString().slice(0, 10)',
    'new Date().toISOString().substring(0, 10)',
    "new Date('2026-03-10')",
    "loan.dueAt.split('T')[0]",
    "loan.dueAt?.split('T')[0]",
    "'2026-03-11T01:00:00Z'.split('T')",
  ])('reports %s', async (expression) => {
    expect(await dateErrors(`export const x = ${expression};`)).toHaveLength(1);
  });

  it.each([
    'new Date().toISOString()',
    'new Date().toISOString().substring(0, 16)',
    "new Date('2026-03-10T12:00:00-03:00')",
    'new Date(2026, 2, 10)',
    "loan.dueAt.split('-')",
  ])('accepts %s', async (expression) => {
    expect(await dateErrors(`export const x = ${expression};`)).toHaveLength(0);
  });
});
