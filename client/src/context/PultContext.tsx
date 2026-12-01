import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiGet } from '../lib/api';

export type UserRole = 'Владелец' | 'РОП' | 'Мастер' | 'Маркетолог';

export interface BootstrapData {
  settings: {
    business_name: string;
    business_city: string;
    ai_enabled: number;
    compliance_152fz: number;
    current_release_version: number;
  };
  site?: {
    site_url: string;
    site_name: string;
    readiness: {
      connectedCount: number;
      totalCount: number;
    };
  };
  sidebar: {
    allLeads: number;
    formLeads: number;
    telegramLeads: number;
    maxLeads: number;
    chatLeads: number;
    bookings: number;
    dialogs: number;
    scripts: number;
    prices: number;
    blogPublished: number;
    blogTotal: number;
    metaOpen: number;
  };
}

interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'info' | 'warning';
}

interface PultContextValue {
  bootstrap: BootstrapData | null;
  refreshBootstrap: () => Promise<void>;
  hidePii: boolean;
  setHidePii: (v: boolean) => void;
  role: UserRole;
  setRole: (r: UserRole) => void;
  sseConnected: boolean;
  lastEventTick: number;
  lastEventPayload: { event: string; data: unknown } | null;
  toasts: ToastItem[];
  showToast: (message: string, tone?: 'success' | 'info' | 'warning') => void;
  widgetOpen: boolean;
  setWidgetOpen: (v: boolean) => void;
  commandOpen: boolean;
  setCommandOpen: (v: boolean) => void;
}

const PultContext = createContext<PultContextValue | null>(null);

export function PultProvider({ children }: { children: React.ReactNode }) {
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [hidePii, setHidePii] = useState(false);
  const [role, setRole] = useState<UserRole>('Владелец');
  const [sseConnected, setSseConnected] = useState(false);
  const [lastEventTick, setLastEventTick] = useState(0);
  const [lastEventPayload, setLastEventPayload] = useState<{ event: string; data: unknown } | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [widgetOpen, setWidgetOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const showToast = useCallback((message: string, tone: 'success' | 'info' | 'warning' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiGet<BootstrapData>('/api/bootstrap');
      setBootstrap(data);
    } catch {
      // ignore initial error
    }
  }, []);

  useEffect(() => {
    void refreshBootstrap();
  }, [refreshBootstrap]);

  // Global Ctrl+K listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // SSE stream subscription
  useEffect(() => {
    const es = new EventSource('/api/events/stream');
    const handleEvent = (event: string) => (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        setLastEventPayload({ event, data });
        setLastEventTick((t) => t + 1);
        void refreshBootstrap();
      } catch {
        // ignore malformed
      }
    };

    es.addEventListener('connected', () => setSseConnected(true));
    es.addEventListener('lead_created', handleEvent('lead_created'));
    es.addEventListener('message_received', handleEvent('message_received'));
    es.addEventListener('booking_created', handleEvent('booking_created'));
    es.addEventListener('agent_action', handleEvent('agent_action'));
    es.addEventListener('settings_updated', handleEvent('settings_updated'));
    es.addEventListener('site_connection_updated', handleEvent('site_connection_updated'));
    es.addEventListener('meta_insight_applied', handleEvent('meta_insight_applied'));
    es.onerror = () => setSseConnected(false);

    return () => {
      es.close();
    };
  }, [refreshBootstrap]);

  return (
    <PultContext.Provider
      value={{
        bootstrap,
        refreshBootstrap,
        hidePii,
        setHidePii,
        role,
        setRole,
        sseConnected,
        lastEventTick,
        lastEventPayload,
        toasts,
        showToast,
        widgetOpen,
        setWidgetOpen,
        commandOpen,
        setCommandOpen,
      }}
    >
      {children}
    </PultContext.Provider>
  );
}

export function usePult() {
  const ctx = useContext(PultContext);
  if (!ctx) throw new Error('usePult must be used within PultProvider');
  return ctx;
}
