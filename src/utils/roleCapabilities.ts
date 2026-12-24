/**
 * Mapa de capacidades por role, com os nomes que a API devolve no login. Usado
 * para ocultar menus e rotas não autorizadas.
 */
export const ROLE_CAPABILITIES = {
  ADMIN: {
    canManageUsers: true,
    canManageReaders: true,
    canManageBooks: true,
    canManageLoans: true,
    canManageContents: true,
    canViewReports: true,
    canViewDashboard: true,
    canViewRanking: true,
    canViewSettings: true,
  },
  LIBRARIAN: {
    canManageUsers: false,
    canManageReaders: true,
    canManageBooks: true,
    canManageLoans: true,
    canManageContents: true,
    canViewReports: true,
    canViewDashboard: true,
    canViewRanking: true,
    canViewSettings: true,
  },
  READER: {
    canManageUsers: false,
    canManageReaders: false,
    canManageBooks: false,
    canManageLoans: false,
    canManageContents: false,
    canViewReports: false,
    canViewDashboard: false,
    canViewRanking: true,
    canViewSettings: true,
  },
} as const;

export type UserRole = keyof typeof ROLE_CAPABILITIES;
export type Capability = keyof (typeof ROLE_CAPABILITIES)[UserRole];

/** Nomes antigos que ainda podem estar em perfis salvos no navegador. */
const LEGACY_ROLES = new Map<string, UserRole>([
  ['BIBLIOTECARIO', 'LIBRARIAN'],
  ['LEITOR', 'READER'],
]);

const ROLES = Object.keys(ROLE_CAPABILITIES) as UserRole[];

/** Converte o role recebido no nome da API; `undefined` se for desconhecido. */
export function normalizeRole(role: string | undefined): UserRole | undefined {
  if (!role) return undefined;
  return ROLES.find((known) => known === role) ?? LEGACY_ROLES.get(role);
}

export function hasCapability(
  role: string | undefined,
  capability: Capability,
): boolean {
  const knownRole = normalizeRole(role);
  return !!knownRole && ROLE_CAPABILITIES[knownRole][capability];
}

/** Roles que têm a capacidade, para o `allowedRoles` das rotas. */
export function getRolesWith(capability: Capability): UserRole[] {
  return ROLES.filter((role) => ROLE_CAPABILITIES[role][capability]);
}

export function getDefaultRouteForRole(role: string | undefined): string {
  if (hasCapability(role, 'canViewDashboard')) return '/admin/dashboard';
  if (hasCapability(role, 'canViewRanking')) return '/admin/ranking';
  return '/admin/settings';
}
