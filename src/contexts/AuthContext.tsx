import {
  createContext,
  useState,
  useEffect,
  useContext,
  type ReactNode,
  useCallback,
} from 'react';
import { useTranslation } from 'react-i18next';

import api from '../services/api';
import { useNavigate } from 'react-router-dom';
import { useToast } from './ToastContext';
import { queryClient } from '../services/queryClient';
import { encerrarSessao } from '../services/authService';
import { normalizeRole } from '../utils/roleCapabilities';

interface User {
  id: string;
  email: string;
  role: string;
  token: string;
  isInitialPassword?: boolean;
  guidedTourCompleted?: boolean;
}

type StoredUser = Omit<User, 'token'> & { token?: string };

const USER_STORAGE_KEY = 'user';
const TOKEN_STORAGE_KEY = 'authToken';
const TOUR_STORAGE_PREFIX = 'lumilivre.tour.completed.';

const splitUserForStorage = (userData: User) => {
  const profile: StoredUser = { ...userData };
  delete profile.token;
  return profile;
};

// Perfil e token vivem juntos no sessionStorage: cada aba tem a sua sessão e
// encerrar uma não mexe na outra.
const persistUser = (userData: User) => {
  sessionStorage.setItem(
    USER_STORAGE_KEY,
    JSON.stringify(splitUserForStorage(userData)),
  );
  sessionStorage.setItem(TOKEN_STORAGE_KEY, userData.token);
};

const clearPersistedUser = () => {
  sessionStorage.removeItem(USER_STORAGE_KEY);
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  // Resto de versões antigas: hoje ninguém lê o token daqui.
  localStorage.removeItem(TOKEN_STORAGE_KEY);
};

// Só a marca de tour concluído é comum às abas, uma chave por conta. Perfil e
// token continuam no sessionStorage.
const rememberTourCompleted = (accountId: string) =>
  localStorage.setItem(`${TOUR_STORAGE_PREFIX}${accountId}`, 'true');

const isTourCompleted = (accountId: string) =>
  localStorage.getItem(`${TOUR_STORAGE_PREFIX}${accountId}`) === 'true';

const withLocalState = (userData: User): User => ({
  ...userData,
  role: normalizeRole(userData.role) ?? userData.role,
  ...(isTourCompleted(userData.id) ? { guidedTourCompleted: true } : {}),
});

/** E-mail da conta dona do token (`sub`); `undefined` se não der para ler. */
const readTokenEmail = (token: string): string | undefined => {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(payload), (char) => char.charCodeAt(0));
    const { sub } = JSON.parse(new TextDecoder().decode(bytes));
    return typeof sub === 'string' ? sub : undefined;
  } catch {
    return undefined;
  }
};

const belongsTo = (token: string, profile: StoredUser): boolean => {
  const tokenEmail = readTokenEmail(token);
  return (
    !tokenEmail || tokenEmail.toLowerCase() === profile.email?.toLowerCase()
  );
};

const isStoredUser = (value: unknown): value is StoredUser => {
  if (typeof value !== 'object' || value === null) return false;
  const { id, email, role } = value as Record<string, unknown>;
  return (
    (typeof id === 'string' || typeof id === 'number') &&
    typeof email === 'string' &&
    typeof role === 'string'
  );
};

/** Perfil contido no texto salvo; `null` se for qualquer outra coisa. */
const parseStoredUser = (stored: string): StoredUser | null => {
  try {
    const value: unknown = JSON.parse(stored);
    return isStoredUser(value) ? value : null;
  } catch {
    return null;
  }
};

/**
 * Versões anteriores guardavam o perfil no localStorage, comum a todas as abas.
 * A aba dona do token leva esse perfil para si e apaga a entrada antiga; as
 * outras não tocam nela, porque ainda pode ser de alguém. O que não é um perfil
 * não é de ninguém e sai na primeira leitura.
 */
const takeSharedUser = (tabToken: string | null): User | null => {
  const sharedUser = localStorage.getItem(USER_STORAGE_KEY);
  if (!sharedUser) return null;

  const profile = parseStoredUser(sharedUser);
  if (!profile) {
    localStorage.removeItem(USER_STORAGE_KEY);
    return null;
  }

  const token = tabToken ?? profile.token;
  if (!token || !belongsTo(token, profile)) return null;

  const userData = { ...profile, token };
  persistUser(userData);
  localStorage.removeItem(USER_STORAGE_KEY);
  return userData;
};

const loadPersistedUser = (): User | null => {
  const token = sessionStorage.getItem(TOKEN_STORAGE_KEY);
  const tabUser = sessionStorage.getItem(USER_STORAGE_KEY);

  const userData =
    token && tabUser
      ? { ...(JSON.parse(tabUser) as StoredUser), token }
      : takeSharedUser(token);

  if (!userData) {
    // Token sem perfil não é sessão: não pode seguir nas requisições.
    clearPersistedUser();
    return null;
  }
  return withLocalState(userData);
};

interface AuthContextType {
  isAuthenticated: boolean;
  user: User | null;
  isLoading: boolean;
  isLoggingOut: boolean;
  login: (userData: User) => void;
  logout: () => void;
  logoutWithAnimation: () => void;
  completePasswordChange: (renewedToken?: string | null) => void;
  adoptRenewedToken: (renewedToken: string) => void;
  completeTour: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { t } = useTranslation('common');

  // Só o lado local da saída. Separado do `logout` porque a expulsão por 401
  // não deve chamar a rota de logout: o token que ela usaria já é o inválido.
  const clearSession = useCallback(() => {
    setUser(null);
    clearPersistedUser();
    delete api.defaults.headers.common['Authorization'];
    // Limpa o cache do TanStack para que dados/PII do usuário anterior não
    // vazem para o próximo login numa máquina compartilhada.
    queryClient.clear();
    navigate('/login');
  }, [navigate]);

  const logout = useCallback(() => {
    // Quem revoga de verdade é o servidor. A limpeza local só apaga o token
    // desta aba — sem esta chamada, um JWT copiado antes da saída continuaria
    // valendo até expirar.
    const token = user?.token;
    if (token) {
      encerrarSessao(token).catch(() => {
        // Falha de rede não pode prender ninguém dentro do painel: a sessão
        // local cai de qualquer jeito e o token morre no vencimento.
        console.warn('Falha ao revogar a sessão no servidor');
      });
    }
    clearSession();
  }, [clearSession, user]);

  // Adota o token devolvido pela troca de senha. A troca revoga os tokens
  // anteriores, então guardar o novo é o que evita o logout imediato.
  const adoptRenewedToken = useCallback((renewedToken: string) => {
    setUser((current) => {
      if (!current) return current;
      const updatedUser = { ...current, token: renewedToken };
      persistUser(updatedUser);
      return updatedUser;
    });
    api.defaults.headers.common['Authorization'] = `Bearer ${renewedToken}`;
  }, []);

  const completePasswordChange = useCallback(
    (renewedToken?: string | null) => {
      setUser((current) => {
        if (!current) return current;
        const updatedUser = {
          ...current,
          isInitialPassword: false,
          ...(renewedToken ? { token: renewedToken } : {}),
        };
        persistUser(updatedUser);
        return updatedUser;
      });
      if (renewedToken) {
        api.defaults.headers.common['Authorization'] = `Bearer ${renewedToken}`;
      }
    },
    [],
  );

  const completeTour = useCallback(() => {
    // Best-effort: registra a conclusão no backend (idempotente). Se falhar,
    // a marca local abaixo ainda evita reabrir o tour neste navegador; em outro,
    // o backend volta a informar guidedTourCompleted=false no login.
    api.post('/api/users/me/complete-tour').catch((error) => {
      console.warn('Falha ao registrar a conclusão do tour guiado:', error);
    });
    if (user) {
      const updatedUser = { ...user, guidedTourCompleted: true };
      setUser(updatedUser);
      persistUser(updatedUser);
      rememberTourCompleted(user.id);
    }
  }, [user]);

  useEffect(() => {
    const carregarUsuarioStorage = () => {
      try {
        const parsedUser = loadPersistedUser();
        if (parsedUser) {
          setUser(parsedUser);
          api.defaults.headers.common['Authorization'] =
            `Bearer ${parsedUser.token}`;
        }
      } catch (error) {
        console.error('Falha ao carregar dados do usuário', error);
        clearPersistedUser();
      } finally {
        setIsLoading(false);
      }
    };

    carregarUsuarioStorage();
  }, []);

  useEffect(() => {
    const isAuthEndpoint = (url?: string) => {
      // As rotas reais são `/api/auth/**`; o prefixo curto continua aceito
      // porque o padrão antigo nunca casava com elas e um 400 de "senha atual
      // errada" na troca de senha derrubava a sessão inteira.
      const matches = (path: string) =>
        path.startsWith('/auth/') ||
        path === '/auth' ||
        path.startsWith('/api/auth/');

      if (!url) return false;
      try {
        return matches(
          new URL(url, api.defaults.baseURL ?? window.location.origin).pathname,
        );
      } catch {
        return matches(url) || url.includes('/auth/');
      }
    };

    const interceptorId = api.interceptors.response.use(
      (response) => response,
      (error) => {
        const requestUrl: string | undefined = error.config?.url;
        const onAuthRoute = isAuthEndpoint(requestUrl);
        const status = error.response?.status;

        // Só 401 encerra a sessão: é o que a API responde para token ausente ou
        // vencido. 403 é "logado, mas sem permissão" (ou o gate de primeira
        // senha) — a pessoa fica onde está e quem fez a chamada mostra o erro
        // (o QueryErrorBridge nas consultas, o onError nas mutações).
        if (status === 401 && user && !onAuthRoute) {
          console.warn('Sessão expirada ou inválida. Realizando logout...');

          addToast({
            type: 'info',
            title: t('session.expired.title'),
            description: t('session.expired.description'),
          });

          clearSession();
        }
        // Erro de rede / 5xx NÃO desloga mais — é indisponibilidade
        // (cold start do Render). O ApiHealthContext detecta, exibe o modal
        // "reativando o servidor" e retoma as chamadas quando a API volta.
        return Promise.reject(error);
      },
    );

    return () => {
      api.interceptors.response.eject(interceptorId);
    };
  }, [user, clearSession, addToast, t]);

  const login = (userData: User) => {
    const signedInUser = withLocalState(userData);
    setUser(signedInUser);
    persistUser(signedInUser);
    api.defaults.headers.common['Authorization'] =
      `Bearer ${signedInUser.token}`;
  };

  const logoutWithAnimation = () => {
    setIsLoggingOut(true);
    setTimeout(() => {
      logout();
      setIsLoggingOut(false);
    }, 300);
  };

  const isAuthenticated = !!user;

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        user,
        isLoading,
        isLoggingOut,
        login,
        logout,
        logoutWithAnimation,
        completePasswordChange,
        adoptRenewedToken,
        completeTour,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
