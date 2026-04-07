import { createContext } from 'react';
import { AuthUser } from '../types/api';

export interface AuthContextValue {
  currentUser: AuthUser | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
