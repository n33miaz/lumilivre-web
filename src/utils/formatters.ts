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

/** `yyyy-mm-dd` do dia local. `toISOString()` daria o dia em UTC. */
export function toIsoDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Dia local de um valor da API. Com `T` é um instante e vira o dia local; sem
 * `T` já é um dia do calendário e fica como está; vazio continua vazio.
 */
export function toLocalDay(value: string | null | undefined): string {
  if (!value) return '';
  return value.includes('T') ? toIsoDate(new Date(value)) : value;
}

/** Meia-noite local de `yyyy-mm-dd`. `new Date(iso)` leria meia-noite em UTC. */
export function fromIsoDate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}
