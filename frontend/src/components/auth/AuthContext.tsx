import { createContext, useContext } from 'react';
import type { AuthUser } from '../../types/studio';

export interface AuthContextValue {
  user: AuthUser;
  logout: () => Promise<void>;
  refreshAuth: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}
