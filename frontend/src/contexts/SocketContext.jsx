import { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { API_BASE_URL } from '../lib/api';
import { playNotificationSound, playCriticalSound } from '../lib/notificationSound';

const SocketContext = createContext(null);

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
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [liveNotifications, setLiveNotifications] = useState([]);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!admin) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setSocket(null);
        setConnected(false);
        setDriverLocations(new Map());
        setRideUpdates(new Map());
        setTelemetryUpdates(new Map());
        setPaymentUpdates([]);
        setSosAlerts([]);
        setUnreadSosCount(0);
        setUnreadNotifCount(0);
        setLiveNotifications([]);
      }
      return;
    }

    const token = localStorage.getItem('accessToken');
    if (!token) return;

    // WS endpoint mirrors the API host (VITE_WS_URL overrides). Never falls back to
    // localhost in production.
    const wsUrl = import.meta.env.VITE_WS_URL || API_BASE_URL.replace(/\/api\/?$/, '').replace(/^http/, 'ws');

    const s = io(wsUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    });

    s.on('connect', () => {
      console.log('Socket.IO connected');
      setConnected(true);
      s.emit('rides:subscribe_live');
    });

    s.on('disconnect', (reason) => {
      console.log('Socket.IO disconnected:', reason);
      setConnected(false);
    });

    s.on('connect_error', (err) => {
      console.error('Socket.IO connection error:', err.message);
      setConnected(false);
    });

    s.on('driver:location_update', (data) => {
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
        });
        return next;
      });
    });

    s.on('ride:update', (data) => {
      setRideUpdates((prev) => {
        const next = new Map(prev);
        next.set(data.rideId, data);
        return next;
      });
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

    s.on('sos:alert', (data) => {
      setSosAlerts((prev) => [data, ...prev]);
      setUnreadSosCount((c) => c + 1);
      setLiveNotifications((prev) => [{
        id: Date.now(),
        type: 'sos',
        title: 'SOS Emergency',
        message: `Emergency on ride #${data.rideId}: ${data.reason}`,
        priority: 'critical',
        timestamp: data.timestamp,
      }, ...prev].slice(0, 20));
      playCriticalSound();
      if (Notification.permission === 'granted') {
        new Notification('SOS Emergency Alert', {
          body: `Emergency on ride #${data.rideId}: ${data.reason}`,
          icon: '/favicon.ico',
        });
      }
    });

    s.on('sos:acknowledged', (data) => {
      setSosAlerts((prev) => prev.map((a) =>
        a.sosId === data.sosId ? { ...a, status: 'acknowledged', acknowledgedBy: data.acknowledgedBy } : a
      ));
    });

    s.on('sos:resolved', (data) => {
      setSosAlerts((prev) => prev.map((a) =>
        a.sosId === data.sosId ? { ...a, status: 'resolved', resolvedBy: data.resolvedBy } : a
      ));
    });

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
      playNotificationSound();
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
        playCriticalSound();
      } else {
        playNotificationSound();
      }
    });

    socketRef.current = s;
    setSocket(s);

    return () => { s.disconnect(); };
  }, [admin]);

  const subscribeToRide = useCallback((rideId) => {
    socketRef.current?.emit('ride:subscribe', rideId);
  }, []);

  const unsubscribeFromRide = useCallback((rideId) => {
    socketRef.current?.emit('ride:unsubscribe', rideId);
  }, []);

  const sendEmergency = useCallback((rideId, message) => {
    socketRef.current?.emit('ride:emergency', { rideId, message });
  }, []);

  const subscribeToCity = useCallback((city) => {
    socketRef.current?.emit('city:subscribe', city);
  }, []);

  const unsubscribeFromCity = useCallback((city) => {
    socketRef.current?.emit('city:unsubscribe', city);
  }, []);

  const clearUnreadSos = useCallback(() => setUnreadSosCount(0), []);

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
