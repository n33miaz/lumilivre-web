import { describe, expect, it } from 'vitest';

import {
  getDefaultRouteForRole,
  getRolesWith,
  hasCapability,
  normalizeRole,
} from '../../utils/roleCapabilities';

describe('roleCapabilities', () => {
  it.each([
    ['ADMIN', 'ADMIN'],
    ['LIBRARIAN', 'LIBRARIAN'],
    ['READER', 'READER'],
    ['BIBLIOTECARIO', 'LIBRARIAN'],
    ['LEITOR', 'READER'],
  ])('resolves %s to %s', (stored, expected) => {
    expect(normalizeRole(stored)).toBe(expected);
  });

  it.each([undefined, '', 'GUEST', 'toString', 'constructor'])(
    'gives no capability to the unknown role %s',
    (role) => {
      expect(normalizeRole(role)).toBeUndefined();
      expect(hasCapability(role, 'canViewSettings')).toBe(false);
    },
  );

  it.each(['LIBRARIAN', 'BIBLIOTECARIO'])(
    'lets %s manage the library but not the users',
    (role) => {
      expect(hasCapability(role, 'canManageLoans')).toBe(true);
      expect(hasCapability(role, 'canManageUsers')).toBe(false);
      expect(getDefaultRouteForRole(role)).toBe('/admin/dashboard');
    },
  );

  it.each(['READER', 'LEITOR'])('sends %s to the ranking', (role) => {
    expect(hasCapability(role, 'canViewDashboard')).toBe(false);
    expect(getDefaultRouteForRole(role)).toBe('/admin/ranking');
  });

  it('lists the roles that hold a capability', () => {
    expect(getRolesWith('canManageUsers')).toEqual(['ADMIN']);
    expect(getRolesWith('canManageBooks')).toEqual(['ADMIN', 'LIBRARIAN']);
    expect(getRolesWith('canViewRanking')).toEqual([
      'ADMIN',
      'LIBRARIAN',
      'READER',
    ]);
  });
});
