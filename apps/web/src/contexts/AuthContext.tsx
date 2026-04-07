import React, { useState, useEffect, useCallback, ReactNode } from 'react';
import { apiClient } from '../services/api';
import { AuthUser } from '../types/api';
import { AuthContext } from './AuthContextInternal';

export const AuthProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchUser = useCallback(async () => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      setCurrentUser(null);
      setError(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const user = await apiClient.getCurrentUser();
      setCurrentUser(user);
      setError(null);
    } catch {
      setError('Failed to verify user');
      setCurrentUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  return (
    <AuthContext.Provider
      value={{ currentUser, loading, error, refetch: fetchUser }}
    >
      {children}
    </AuthContext.Provider>
  );
};
