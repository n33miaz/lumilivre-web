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

  it('leaves the shared profile alone in a tab without a token', () => {
    storeSession();
    sessionStorage.clear(); // sessionStorage is per tab, localStorage is shared

    const secondTab = renderHook(() => useAuth(), { wrapper });
    expect(secondTab.result.current.user).toBeNull();
    expect(secondTab.result.current.isLoading).toBe(false);
    secondTab.unmount();

    // The first tab still has its token and reloads.
    sessionStorage.setItem('authToken', 'jwt-token');
    const firstTab = renderHook(() => useAuth(), { wrapper });
    expect(firstTab.result.current.user).toEqual({
      ...PROFILE,
      token: 'jwt-token',
    });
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
