import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import api from '../lib/api';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';
import {
  startAlarm,
  stopAlarm,
  unlockAudio,
  setAlarmMuted,
  subscribeToAlarm,
  getAlarmState,
} from '../lib/sosAlarm';

const SosContext = createContext(null);

export function SosProvider({ children }) {
  const { admin, hasPermission } = useAuth();
  const { socket } = useSocket();

  const [activeCount, setActiveCount] = useState(0);
  const [activeAlerts, setActiveAlerts] = useState([]);
  const [lastAlert, setLastAlert] = useState(null);
  const [alarmState, setAlarmState] = useState(getAlarmState);
  const [loading, setLoading] = useState(false);

  // Subscribe to audio alarm controller state changes (autoplay block, running, mute)
  useEffect(() => {
    const unsubscribe = subscribeToAlarm((state) => {
      setAlarmState(state);
    });
    return unsubscribe;
  }, []);

  const isFetchingRef = useRef(false);

  const refetchSos = useCallback(async () => {
    if (!admin || !hasPermission('sos.manage') || isFetchingRef.current) return;
    isFetchingRef.current = true;
    try {
      setLoading(true);
      const [statsRes, activeRes] = await Promise.all([
        api.get('/sos/stats').catch(() => ({ data: { success: false } })),
        api.get('/sos', { params: { status: 'active', limit: 10 } }).catch(() => ({ data: { success: false } })),
      ]);

      let count = 0;
      if (statsRes.data?.success && statsRes.data.data?.active != null) {
        count = Number(statsRes.data.data.active) || 0;
      } else if (activeRes.data?.success && activeRes.data.pagination?.total != null) {
        count = Number(activeRes.data.pagination.total) || 0;
      } else if (activeRes.data?.success && Array.isArray(activeRes.data.data)) {
        count = activeRes.data.data.length;
      }

      setActiveCount(count);

      if (activeRes.data?.success && Array.isArray(activeRes.data.data)) {
        setActiveAlerts(activeRes.data.data);
        if (activeRes.data.data.length > 0) {
          setLastAlert(activeRes.data.data[0]);
        }
      }

      if (count > 0) {
        startAlarm();
      } else {
        stopAlarm();
      }
    } catch (err) {
      console.error('[SosContext] Failed to fetch active SOS stats:', err);
    } finally {
      isFetchingRef.current = false;
      setLoading(false);
    }
  }, [admin, hasPermission]);

  // Initial fetch and fallback sync on mount
  useEffect(() => {
    if (!admin || !hasPermission('sos.manage')) {
      stopAlarm();
      setActiveCount(0);
      setActiveAlerts([]);
      setLastAlert(null);
      return;
    }

    refetchSos();

    // Socket.IO delivers real-time events; 60s fallback prevents missed alerts without flooding the backend
    const interval = setInterval(refetchSos, 60000);
    return () => clearInterval(interval);
  }, [admin, hasPermission, refetchSos]);

  // Real-time Socket.IO synchronization using existing socket connection
  useEffect(() => {
    if (!socket || !hasPermission('sos.manage')) return;

    const handleSosAlert = (data) => {
      console.warn('🚨 [SosContext] Global SOS Alert Received:', data);
      setActiveAlerts((prev) => {
        const exists = prev.some((a) => (a.id || a.sosId) === (data.sosId || data.id));
        if (exists) return prev;
        return [data, ...prev];
      });
      setLastAlert(data);
      setActiveCount((prev) => {
        const next = prev + 1;
        if (next > 0) {
          startAlarm();
        }
        return next;
      });

      // Synchronize with database
      refetchSos();
    };

    const handleSosAcknowledged = (data) => {
      console.log('🛡️ [SosContext] Global SOS Acknowledged:', data);
      refetchSos();
    };

    const handleSosResolved = (data) => {
      console.log('✅ [SosContext] Global SOS Resolved:', data);
      refetchSos();
    };

    const handleSosResponse = (data) => {
      refetchSos();
    };

    const handleDbChange = (data) => {
      if (data && data.table === 'sos_events') {
        refetchSos();
      }
    };

    socket.on('sos:alert', handleSosAlert);
    socket.on('sos:acknowledged', handleSosAcknowledged);
    socket.on('sos:resolved', handleSosResolved);
    socket.on('sos:response', handleSosResponse);
    socket.on('db:change', handleDbChange);

    return () => {
      socket.off('sos:alert', handleSosAlert);
      socket.off('sos:acknowledged', handleSosAcknowledged);
      socket.off('sos:resolved', handleSosResolved);
      socket.off('sos:response', handleSosResponse);
      socket.off('db:change', handleDbChange);
    };
  }, [socket, hasPermission, refetchSos]);

  const toggleMute = useCallback(() => {
    setAlarmMuted(!alarmState.isMuted);
  }, [alarmState.isMuted]);

  const value = {
    activeCount,
    activeAlerts,
    lastAlert,
    isEmergency: activeCount > 0,
    alarmState,
    loading,
    unlockAudio,
    setAlarmMuted,
    toggleMute,
    refetchSos,
  };

  return <SosContext.Provider value={value}>{children}</SosContext.Provider>;
}

export function useSos() {
  const ctx = useContext(SosContext);
  if (!ctx) {
    throw new Error('useSos must be used within an SosProvider');
  }
  return ctx;
}
