import { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Restore session from localStorage on page load
    const stored = localStorage.getItem('kd_user');
    const token = localStorage.getItem('kd_token');
    if (stored && token) {
      try { setUser(JSON.parse(stored)); } catch {}
    }
    setLoading(false);
  }, []);

  function login(userData, token) {
    localStorage.setItem('kd_user', JSON.stringify(userData));
    localStorage.setItem('kd_token', token);
    setUser(userData);
  }

  function logout() {
    localStorage.removeItem('kd_user');
    localStorage.removeItem('kd_token');
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
