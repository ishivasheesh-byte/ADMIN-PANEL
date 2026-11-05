import { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { API_BASE_URL, getAccessToken, refreshAuthToken } from '../lib/api';
import { playNotificationSoundOnce } from '../lib/notificationSound';

const SocketContext = createContext(null);

function notificationSoundKey(namespace, data) {
  const id = data?.notificationId ?? data?.alertId ?? data?.id;
  const fallback = [data?.title, data?.message, data?.timestamp ?? data?.sentAt].filter(Boolean).join('|');
  return `${namespace}:${id ?? (fallback || Date.now())}`;
}

export function SocketProvider({ children }) {
  const { admin } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [driverLocations, setDriverLocations] = useState(new Map());
  const [rideUpdates, setRideUpdates] = useState(new Map());
  const [telemetryUpdates, setTelemetryUpdates] = useState(new Map());
  const [paymentUpdates, setPaymentUpdates] = useState([]);
  const [sosAlerts, setSosAlerts] = useState([]);
  const [unreadSosCount, setUnreadSosCount] = useState(0);
  const [aiAlerts, setAiAlerts] = useState([]);
  const [unreadAiAlertCount, setUnreadAiAlertCount] = useState(0);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [liveNotifications, setLiveNotifications] = useState([]);
  const socketRef = useRef(null);
  const subscriptionsRef = useRef({ rides: new Set(), cities: new Set() });

  useEffect(() => {
    if (!admin) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        subscriptionsRef.current = { rides: new Set(), cities: new Set() };
        setSocket(null);
        setConnected(false);
        setDriverLocations(new Map());
        setRideUpdates(new Map());
        setTelemetryUpdates(new Map());
        setPaymentUpdates([]);
        setSosAlerts([]);
        setUnreadSosCount(0);
        setAiAlerts([]);
        setUnreadAiAlertCount(0);
        setUnreadNotifCount(0);
        setLiveNotifications([]);
      }
      return;
    }

    const token = getAccessToken();
    if (!token) return;

    // WS endpoint mirrors the API host (VITE_WS_URL overrides). Never falls back to
    // localhost in production.
    const wsUrl = import.meta.env.VITE_WS_URL || API_BASE_URL.replace(/\/api\/?$/, '').replace(/^http/, 'ws');

    const s = io(wsUrl, {
      auth: (callback) => callback({ token: getAccessToken() }),
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 30000,
    });

    s.on('connect', () => {
      console.log('Socket.IO connected');
      setConnected(true);
      s.emit('rides:subscribe_live');
      subscriptionsRef.current.rides.forEach((rideId) => s.emit('ride:subscribe', rideId));
      subscriptionsRef.current.cities.forEach((city) => s.emit('city:subscribe', city));
    });

    s.on('disconnect', (reason) => {
      console.log('Socket.IO disconnected:', reason);
      setConnected(false);
      // The server closes authenticated sockets at JWT expiry. Refresh through
      // the secure cookie and reconnect with the new in-memory access token.
      if (reason === 'io server disconnect' && admin && socketRef.current === s) {
        refreshAuthToken()
          .then(() => {
            if (socketRef.current === s) s.connect();
          })
          .catch(() => {});
      }
    });

    s.on('connect_error', (err) => {
      console.error('Socket.IO connection error:', err.message);
      setConnected(false);
    });

    const handleDriverLocation = (data) => {
      if (!data?.driverId) return;
      setDriverLocations((prev) => {
        const next = new Map(prev);
        const existing = next.get(data.driverId) || {};
        next.set(data.driverId, {
          lat: data.lat, lng: data.lng,
          speed: data.speed ?? existing.speed,
          heading: data.heading ?? existing.heading,
          accuracy: data.accuracy ?? existing.accuracy,
          battery: existing.battery,
          network: existing.network,
          timestamp: data.timestamp ?? Date.now(),
          rideId: data.rideId ?? existing.rideId,
        });
        return next;
      });
    };

    s.on('driver:location_update', handleDriverLocation);
    s.on('driver.location_updated', handleDriverLocation);

    const handleRideUpdate = (data) => {
      const rideId = data.rideId || data.id;
      if (!rideId) return;
      setRideUpdates((prev) => {
        const next = new Map(prev);
        next.set(rideId, { ...(next.get(rideId) || {}), ...data });
        return next;
      });
    };

    s.on('ride:update', handleRideUpdate);
    s.on('ride.created', handleRideUpdate);
    s.on('ride.updated', handleRideUpdate);
    s.on('ride.status_changed', handleRideUpdate);
    s.on('ride.eta_updated', handleRideUpdate);

    // AI Safety Anomaly Alerts
    const handleAlertCreated = (data) => {
      const alert = data.alert || data;
      if (!alert?.id) return;
      setAiAlerts((prev) => {
        if (prev.some((a) => a.id === alert.id)) return prev;
        return [alert, ...prev];
      });
      setUnreadAiAlertCount((c) => c + 1);

      const isHighPriority = alert.severity === 'critical' || alert.severity === 'high';
      setLiveNotifications((prev) => [{
        id: Date.now(),
        type: 'ai_alert',
        title: `AI Safety Alert: ${alert.title || alert.type?.replace(/_/g, ' ')}`,
        message: alert.explanation || alert.summary || `Alert on ride #${alert.ride_id}`,
        priority: alert.severity || 'warning',
        timestamp: alert.created_at || Date.now(),
        alertId: alert.id,
        rideId: alert.ride_id,
      }, ...prev].slice(0, 30));

      if (isHighPriority) {
        playNotificationSoundOnce(notificationSoundKey('ai-alert', alert), true);
      } else {
        playNotificationSoundOnce(notificationSoundKey('ai-alert', alert));
      }

      if (Notification.permission === 'granted') {
        new Notification(`AI Safety Alert: ${alert.title || alert.type}`, {
          body: alert.explanation || alert.summary || `Ride #${alert.ride_id}`,
          icon: '/favicon.ico',
        });
      }
    };

    s.on('ride.alert_created', handleAlertCreated);
    s.on('ai:anomaly_alert', handleAlertCreated);

    s.on('ride.alert_updated', (data) => {
      const alert = data.alert || data;
      if (!alert?.id) return;
      setAiAlerts((prev) => prev.map((a) => (a.id === alert.id ? { ...a, ...alert } : a)));
    });

    s.on('driver:telemetry_update', (data) => {
      setTelemetryUpdates((prev) => {
        const next = new Map(prev);
        next.set(data.driverId, {
          driverId: data.driverId,
          battery: data.battery,
          speed: data.speed,
          accuracy: data.accuracy,
          heading: data.heading,
          network: data.network,
          lat: data.lat,
          lng: data.lng,
          timestamp: data.timestamp,
        });
        return next;
      });

      setDriverLocations((prev) => {
        const next = new Map(prev);
        const existing = next.get(data.driverId) || {};
        next.set(data.driverId, {
          ...existing,
          lat: data.lat ?? existing.lat,
          lng: data.lng ?? existing.lng,
          speed: data.speed ?? existing.speed,
          heading: data.heading ?? existing.heading,
          accuracy: data.accuracy ?? existing.accuracy,
          battery: data.battery ?? existing.battery,
          network: data.network ?? existing.network,
          timestamp: data.timestamp ?? existing.timestamp,
        });
        return next;
      });
    });

    s.on('payment:completed', (data) => {
      setPaymentUpdates((prev) => [data, ...prev].slice(0, 50));
      setLiveNotifications((prev) => [{
        id: Date.now(),
        type: 'payment',
        title: 'Payment Completed',
        message: `₹${data.amount} received for ride #${data.rideNumber}`,
        timestamp: data.timestamp,
      }, ...prev].slice(0, 20));
    });

    const handleSosAlert = (data) => {
      setSosAlerts((prev) => {
        if (prev.some((a) => (a.sosId || a.id) === (data.sosId || data.id))) return prev;
        return [data, ...prev];
      });
      setUnreadSosCount((c) => c + 1);
      setLiveNotifications((prev) => [{
        id: Date.now(),
        type: 'sos',
        title: 'SOS Emergency',
        message: `Emergency on ride #${data.rideId || data.rideNumber}: ${data.reason || 'SOS Triggered'}`,
        priority: 'critical',
        timestamp: data.timestamp || Date.now(),
      }, ...prev].slice(0, 20));
      // SosContext owns the repeating SOS alarm; avoid layering a second one-shot beep here.
      if (Notification.permission === 'granted') {
        new Notification('SOS Emergency Alert', {
          body: `Emergency on ride #${data.rideId || data.rideNumber}: ${data.reason || 'SOS Triggered'}`,
          icon: '/favicon.ico',
        });
      }
    };

    s.on('sos:alert', handleSosAlert);
    s.on('ride.sos_triggered', handleSosAlert);

    s.on('sos:acknowledged', (data) => {
      setSosAlerts((prev) => prev.map((a) =>
        (a.sosId || a.id) === (data.sosId || data.id) ? { ...a, status: 'acknowledged', acknowledgedBy: data.acknowledgedBy } : a
      ));
    });

    const handleSosResolved = (data) => {
      setSosAlerts((prev) => prev.map((a) =>
        (a.sosId || a.id) === (data.sosId || data.id) || a.rideId === data.rideId
          ? { ...a, status: 'resolved', resolvedBy: data.resolvedBy }
          : a
      ));
    };

    s.on('sos:resolved', handleSosResolved);
    s.on('ride.sos_resolved', handleSosResolved);

    s.on('sos:response', (data) => {
      setLiveNotifications((prev) => [{
        id: Date.now(),
        type: 'sos_response',
        title: `SOS ${data.action.replace(/_/g, ' ')}`,
        message: `${data.respondedBy} responded to SOS on ride #${data.rideNumber}`,
        timestamp: data.timestamp,
      }, ...prev].slice(0, 20));
    });

    s.on('notification', (data) => {
      setLiveNotifications((prev) => [{ ...data, id: Date.now() }, ...prev].slice(0, 20));
    });

    s.on('notification:new', (data) => {
      setLiveNotifications((prev) => [{
        id: data.id || Date.now(),
        type: 'broadcast',
        title: data.title,
        message: data.message,
        channel: data.channel,
        targetAudience: data.targetAudience,
        totalSent: data.totalSent,
        timestamp: data.sentAt || Date.now(),
      }, ...prev].slice(0, 50));
      setUnreadNotifCount((c) => c + 1);
      playNotificationSoundOnce(notificationSoundKey('broadcast', data));
      if (Notification.permission === 'granted') {
        new Notification(data.title, {
          body: data.message,
          icon: '/favicon.ico',
        });
      }
    });

    s.on('admin:notification:new', (data) => {
      setLiveNotifications((prev) => [{
        id: data.id || Date.now(),
        type: data.type || 'system_alert',
        title: data.title,
        message: data.message,
        targetUrl: data.targetUrl,
        priority: data.priority,
        icon: data.icon,
        color: data.color,
        timestamp: data.timestamp || Date.now(),
      }, ...prev].slice(0, 50));
      setUnreadNotifCount((c) => c + 1);
      if (data.priority === 'critical') {
        playNotificationSoundOnce(notificationSoundKey('admin', data), true);
      } else {
        playNotificationSoundOnce(notificationSoundKey('admin', data));
      }
    });

    socketRef.current = s;
    setSocket(s);

    return () => { s.disconnect(); };
  }, [admin]);

  const subscribeToRide = useCallback((rideId) => {
    if (rideId == null) return;
    subscriptionsRef.current.rides.add(rideId);
    if (socketRef.current?.connected) socketRef.current.emit('ride:subscribe', rideId);
  }, []);

  const unsubscribeFromRide = useCallback((rideId) => {
    subscriptionsRef.current.rides.delete(rideId);
    if (socketRef.current?.connected) socketRef.current.emit('ride:unsubscribe', rideId);
  }, []);

  const sendEmergency = useCallback((rideId, message) => {
    socketRef.current?.emit('ride:emergency', { rideId, message });
  }, []);

  const subscribeToCity = useCallback((city) => {
    if (!city) return;
    subscriptionsRef.current.cities.add(city);
    if (socketRef.current?.connected) socketRef.current.emit('city:subscribe', city);
  }, []);

  const unsubscribeFromCity = useCallback((city) => {
    subscriptionsRef.current.cities.delete(city);
    if (socketRef.current?.connected) socketRef.current.emit('city:unsubscribe', city);
  }, []);

  const clearUnreadSos = useCallback(() => setUnreadSosCount(0), []);

  const clearUnreadAiAlerts = useCallback(() => setUnreadAiAlertCount(0), []);

  const clearUnreadNotifs = useCallback(() => setUnreadNotifCount(0), []);

  const dismissNotification = useCallback((id) => {
    setLiveNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const requestDriverLocations = useCallback((callback) => {
    socketRef.current?.emit('drivers:locations', callback);
  }, []);

  const requestNearbyDrivers = useCallback((data, callback) => {
    socketRef.current?.emit('drivers:nearby', data, callback);
  }, []);

  return (
    <SocketContext.Provider
      value={{
        socket, connected, driverLocations, rideUpdates,
        telemetryUpdates, paymentUpdates,
        sosAlerts, unreadSosCount, clearUnreadSos,
        aiAlerts, unreadAiAlertCount, clearUnreadAiAlerts,
        unreadNotifCount, clearUnreadNotifs,
        liveNotifications, dismissNotification,
        subscribeToRide, unsubscribeFromRide,
        subscribeToCity, unsubscribeFromCity,
        sendEmergency,
        requestDriverLocations, requestNearbyDrivers,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used within SocketProvider');
  return ctx;
}
