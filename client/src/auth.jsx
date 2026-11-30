// auth.jsx — remembers whether we are logged in (token saved on the phone).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => tokenStore.get());

  // The server said "session expired" → go back to the login screen.
  useEffect(() => {
    const onExpired = () => setToken(null);
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, []);

  const login = useCallback(async (username, password) => {
    const data = await api('/auth/login', { method: 'POST', body: { username, password } });
    tokenStore.set(data.token);
    setToken(data.token);
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    setToken(null);
  }, []);

  const replaceToken = useCallback((newToken) => {
    tokenStore.set(newToken);
    setToken(newToken);
  }, []);

  const value = useMemo(() => ({ loggedIn: Boolean(token), login, logout, replaceToken }), [token, login, logout, replaceToken]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
