export function formatarNome(nome: string | null | undefined): string {
  if (!nome) return '-';

  const preposicoes = ['da', 'de', 'do', 'das', 'dos', 'e'];

  return nome
    .toLowerCase()
    .split(' ')
    .filter((palavra) => palavra.trim() !== '')
    .map((palavra) => {
      if (preposicoes.includes(palavra)) {
        return palavra;
      }
      return palavra.charAt(0).toUpperCase() + palavra.slice(1);
    })
    .join(' ');
}

/** `yyyy-mm-dd` do dia do aparelho. `toISOString()` daria o dia em UTC. */
export function toIsoDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Meia-noite local de `yyyy-mm-dd`. `new Date(iso)` leria meia-noite em UTC. */
export function fromIsoDate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** Dia de uma data do calendário, como a de publicação de um livro. */
export function toCalendarDay(date: string): string {
  return date.split('T')[0]; // eslint-disable-line no-restricted-syntax -- dia do calendário, não um instante
}

/** Fuso da biblioteca: o servidor conta os empréstimos em dias deste fuso. */
export const LIBRARY_TIME_ZONE = 'America/Sao_Paulo';

const libraryDayFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: LIBRARY_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Dia da biblioteca (`yyyy-mm-dd`) de um instante, em qualquer fuso do
 * aparelho. Texto sem `T` já é um dia do calendário e fica como está; vazio
 * continua vazio.
 */
export function toLibraryDay(value: Date | string | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string' && !value.includes('T')) return value;
  const [month, day, year] = libraryDayFormat
    .format(new Date(value))
    .split('/');
  return `${year}-${month}-${day}`;
}

/**
 * Instante enviado ao servidor para um dia da biblioteca. O meio-dia fica longe
 * da virada do dia, então `toLibraryDay` lê de volta o mesmo dia.
 */
export function fromLibraryDay(day: string): string {
  return day ? `${day}T12:00:00-03:00` : '';
}
