// toast.jsx — short notices that drop in from the top, like iPhone banners ("Saved", "Deleted" …)
import { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle, AlertCircle } from './components/Icons.jsx';

const ToastContext = createContext(() => {});
let nextId = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const show = useCallback((text, type = 'info') => {
    const id = nextId++;
    setToasts((list) => [...list.slice(-2), { id, text, type }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), type === 'error' ? 5000 : 2800);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="banners" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`banner banner-${t.type}`}>
            {t.type === 'error' ? <AlertCircle size={20} /> : <CheckCircle size={20} />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** const toast = useToast();  toast('Saved', 'success') */
export function useToast() {
  return useContext(ToastContext);
}
