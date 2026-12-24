import type { ReactNode } from 'react';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import type { AxiosAdapter, AxiosError } from 'axios';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

import { QueryErrorBridge } from '../../components/QueryErrorBridge';
import { AuthProvider, useAuth } from '../../contexts/AuthContext';
import { ToastProvider } from '../../contexts/ToastContext';
import api from '../../services/api';
import { queryClient } from '../../services/queryClient';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>
    <MemoryRouter>
      <ToastProvider>
        <QueryErrorBridge />
        <AuthProvider>{children}</AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  </QueryClientProvider>
);

const rejectWith =
  (status: number, data: object = {}): AxiosAdapter =>
  (config) =>
    Promise.reject({
      isAxiosError: true,
      name: 'AxiosError',
      message: 'Request failed',
      config,
      response: { status, data, statusText: '', headers: {}, config },
    } satisfies Partial<AxiosError> as unknown as AxiosError);

const PROFILE = { id: '1', email: 'reader@test.com', role: 'READER' };

const storeSession = (role = PROFILE.role) => {
  localStorage.setItem('user', JSON.stringify({ ...PROFILE, role }));
  sessionStorage.setItem('authToken', 'jwt-token');
};

const ADMIN = { id: '2', email: 'admin@test.com', role: 'ADMIN' };

/** Unsigned token with the subject the API puts in it: the account e-mail. */
const tokenFor = (email: string) => {
  const encode = (value: object) =>
    btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  return `${encode({ alg: 'none' })}.${encode({ sub: email })}.signature`;
};

/** What each tab keeps while the test looks at another one. */
const leaveTab = () => {
  const kept = { ...sessionStorage };
  sessionStorage.clear();
  return () => {
    sessionStorage.clear();
    Object.entries(kept).forEach(([key, value]) =>
      sessionStorage.setItem(key, value),
    );
  };
};

const openTab = () => renderHook(() => useAuth(), { wrapper });

describe('AuthContext session', () => {
  const originalAdapter = api.defaults.adapter;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    queryClient.clear();
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
  });

  it('keeps the session and shows one message on 403', async () => {
    storeSession();
    api.defaults.adapter = rejectWith(403, { message: 'Sem permissão aqui' });

    const { result } = renderHook(
      () => ({
        auth: useAuth(),
        query: useQuery({
          queryKey: ['forbidden'],
          queryFn: () => api.get('/api/dashboard/stats'),
          enabled: false,
        }),
      }),
      { wrapper },
    );
    expect(result.current.auth.isAuthenticated).toBe(true);

    await act(() => result.current.query.refetch());

    expect(await screen.findAllByText('Sem permissão aqui')).toHaveLength(1);
    expect(screen.queryByText('Sessão Expirada')).not.toBeInTheDocument();
    expect(result.current.auth.isAuthenticated).toBe(true);
    expect(sessionStorage.getItem('authToken')).toBe('jwt-token');
  });

  it('ends the session on 401', async () => {
    storeSession();
    api.defaults.adapter = rejectWith(401);

    const { result } = renderHook(() => useAuth(), { wrapper });
    expect(result.current.isAuthenticated).toBe(true);

    await act(() => api.get('/api/readers/ranking').catch(() => undefined));

    await waitFor(() => expect(result.current.isAuthenticated).toBe(false));
    expect(localStorage.getItem('user')).toBeNull();
    expect(sessionStorage.getItem('authToken')).toBeNull();
  });

  it('keeps the other tab signed in when one tab expires', async () => {
    const tabA = openTab();
    act(() =>
      tabA.result.current.login({ ...PROFILE, token: tokenFor(PROFILE.email) }),
    );
    tabA.unmount();
    const returnToA = leaveTab();

    const tabB = openTab();
    act(() =>
      tabB.result.current.login({ ...ADMIN, token: tokenFor(ADMIN.email) }),
    );
    tabB.unmount();
    const returnToB = leaveTab();

    returnToA();
    api.defaults.adapter = rejectWith(401);
    const expired = openTab();
    expect(expired.result.current.user?.email).toBe(PROFILE.email);
    await act(() => api.get('/api/readers/ranking').catch(() => undefined));
    await waitFor(() => expect(expired.result.current.user).toBeNull());
    expired.unmount();

    returnToB();
    const reloaded = openTab();
    expect(reloaded.result.current.user).toEqual({
      ...ADMIN,
      token: tokenFor(ADMIN.email),
    });
  });

  it('reloads each tab with its own profile', () => {
    const tabA = openTab();
    act(() => tabA.result.current.login({ ...PROFILE, token: 'token-a' }));
    tabA.unmount();
    const returnToA = leaveTab();

    const tabB = openTab();
    act(() => tabB.result.current.login({ ...ADMIN, token: 'token-b' }));
    tabB.unmount();

    returnToA();
    expect(openTab().result.current.user).toEqual({
      ...PROFILE,
      token: 'token-a',
    });
  });

  it('moves the old shared profile into the tab once', () => {
    storeSession();

    const first = openTab();
    expect(first.result.current.user).toEqual({ ...PROFILE, token: 'jwt-token' });
    first.unmount();
    expect(localStorage.getItem('user')).toBeNull();

    const second = openTab();
    expect(second.result.current.user).toEqual({
      ...PROFILE,
      token: 'jwt-token',
    });
  });

  it('moves an old shared profile that still carries its token', () => {
    localStorage.setItem(
      'user',
      JSON.stringify({ ...PROFILE, token: 'jwt-token' }),
    );

    expect(openTab().result.current.user).toEqual({
      ...PROFILE,
      token: 'jwt-token',
    });
    expect(localStorage.getItem('user')).toBeNull();
    expect(sessionStorage.getItem('authToken')).toBe('jwt-token');
  });

  it('does not join a token with the shared profile of another account', () => {
    localStorage.setItem('user', JSON.stringify(ADMIN));
    sessionStorage.setItem('authToken', tokenFor(PROFILE.email));

    const other = openTab();
    expect(other.result.current.user).toBeNull();
    expect(sessionStorage.getItem('authToken')).toBeNull();
    other.unmount();

    // The tab that owns the profile still finds it.
    sessionStorage.setItem('authToken', tokenFor(ADMIN.email));
    expect(openTab().result.current.user?.email).toBe(ADMIN.email);
  });

  it('leaves the old shared profile alone in a tab without a token', () => {
    localStorage.setItem('user', JSON.stringify(PROFILE));

    const { result } = openTab();

    expect(result.current.user).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(localStorage.getItem('user')).not.toBeNull();
  });

  it.each([
    ['BIBLIOTECARIO', 'LIBRARIAN'],
    ['LEITOR', 'READER'],
    ['UNKNOWN', 'UNKNOWN'],
  ])('signs in a %s profile as %s', (received, expected) => {
    const { result } = openTab();

    act(() =>
      result.current.login({ ...PROFILE, role: received, token: 'jwt-token' }),
    );

    expect(result.current.user?.role).toBe(expected);
  });

  it.each([
    ['BIBLIOTECARIO', 'LIBRARIAN'],
    ['LEITOR', 'READER'],
  ])('reads a stored %s profile as %s', (stored, expected) => {
    storeSession(stored);

    const { result } = renderHook(() => useAuth(), { wrapper });

    expect(result.current.user?.role).toBe(expected);
  });
});
