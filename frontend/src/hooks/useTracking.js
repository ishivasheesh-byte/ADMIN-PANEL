import { useState, useEffect, useCallback, useRef } from 'react';
import api from '../lib/api';

export function useTracking() {
  const [onlineDrivers, setOnlineDrivers] = useState([]);
  const [liveRides, setLiveRides] = useState([]);
  const [loading, setLoading] = useState(true);
  const lastParamsRef = useRef({});

  const fetchOnlineDrivers = useCallback(async () => {
    try {
      const { data } = await api.get('/tracking/drivers/online');
      setOnlineDrivers(data.data || []);
    } catch (err) {
      console.error('Failed to fetch online drivers:', err);
    }
  }, []);

  const fetchLiveRides = useCallback(async (params) => {
    if (params !== undefined) {
      lastParamsRef.current = params;
    }
    const activeParams = params !== undefined ? params : lastParamsRef.current;
    try {
      const { data } = await api.get('/rides/live', { params: activeParams });
      setLiveRides(data.data || []);
    } catch (err) {
      console.error('Failed to fetch live rides:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchRideById = useCallback(async (rideId) => {
    try {
      const { data } = await api.get(`/rides/${rideId}`);
      return data.data;
    } catch {
      return null;
    }
  }, []);

  const fetchRideTimeline = useCallback(async (rideId) => {
    try {
      const { data } = await api.get(`/rides/${rideId}/timeline`);
      return data.data;
    } catch {
      return null;
    }
  }, []);

  const fetchDriverLocation = useCallback(async (driverId) => {
    try {
      const { data } = await api.get(`/tracking/driver/${driverId}`);
      return data.data;
    } catch {
      return null;
    }
  }, []);

  const fetchDriverTelemetry = useCallback(async (driverId) => {
    try {
      const { data } = await api.get(`/tracking/driver/${driverId}/telemetry`);
      return data.data;
    } catch {
      return null;
    }
  }, []);

  const fetchNearbyDrivers = useCallback(async (lat, lng, radiusKm = 10) => {
    try {
      const { data } = await api.get('/tracking/drivers/nearby', {
        params: { lat, lng, radiusKm },
      });
      return data.data || [];
    } catch {
      return [];
    }
  }, []);

  const fetchLiveData = useCallback(async () => {
    try {
      const { data } = await api.get('/analytics/live');
      return data.data;
    } catch {
      return null;
    }
  }, []);

  const fetchSafetyStatus = useCallback(async () => {
    try {
      const { data } = await api.get('/sos/stats');
      return data.data;
    } catch {
      return null;
    }
  }, []);

  const searchRides = useCallback(async (query) => {
    try {
      const { data } = await api.get('/rides/search', { params: { q: query } });
      return data.data;
    } catch {
      return { rides: [], drivers: [], customers: [] };
    }
  }, []);

  const geocode = useCallback(async (address) => {
    try {
      const { data } = await api.get('/tracking/geocode', { params: { address } });
      return data.data;
    } catch {
      return null;
    }
  }, []);

  const reverseGeocode = useCallback(async (lat, lng) => {
    try {
      const { data } = await api.get('/tracking/reverse-geocode', { params: { lat, lng } });
      return data.data;
    } catch {
      return null;
    }
  }, []);

  const searchPlaces = useCallback(async (input, lat, lng) => {
    try {
      const { data } = await api.get('/tracking/places', { params: { input, lat, lng } });
      return data.data;
    } catch {
      return null;
    }
  }, []);

  const getRoute = useCallback(async (originLat, originLng, destLat, destLng) => {
    try {
      const { data } = await api.get('/tracking/route', {
        params: { originLat, originLng, destLat, destLng },
      });
      return data.data;
    } catch {
      return null;
    }
  }, []);

  const startTracking = useCallback(async (rideId) => {
    try {
      await api.post(`/tracking/ride/${rideId}/start`);
    } catch (err) {
      console.error('Failed to start tracking:', err);
    }
  }, []);

  const stopTracking = useCallback(async (rideId) => {
    try {
      await api.post(`/tracking/ride/${rideId}/stop`);
    } catch (err) {
      console.error('Failed to stop tracking:', err);
    }
  }, []);

  const respondToSos = useCallback(async (sosId, action, data = {}) => {
    try {
      const { data: result } = await api.post(`/sos/${sosId}/respond`, { action, ...data });
      return result;
    } catch (err) {
      return { success: false, message: err.response?.data?.message || 'Failed' };
    }
  }, []);

  useEffect(() => {
    fetchOnlineDrivers();
    fetchLiveRides();

    const onlineInterval = setInterval(fetchOnlineDrivers, 10000);
    const liveInterval = setInterval(() => fetchLiveRides(), 8000);

    return () => {
      clearInterval(onlineInterval);
      clearInterval(liveInterval);
    };
  }, [fetchOnlineDrivers, fetchLiveRides]);

  const fetchOperationalLocation = useCallback(async () => {
    try {
      const { data } = await api.get('/tracking/operational-location');
      return data.data;
    } catch (err) {
      console.error('Failed to fetch operational location:', err);
      return null;
    }
  }, []);

  return {
    onlineDrivers,
    liveRides,
    loading,
    fetchOnlineDrivers,
    fetchLiveRides,
    fetchRideById,
    fetchRideTimeline,
    fetchDriverLocation,
    fetchDriverTelemetry,
    fetchNearbyDrivers,
    fetchLiveData,
    fetchSafetyStatus,
    fetchOperationalLocation,
    searchRides,
    geocode,
    reverseGeocode,
    searchPlaces,
    getRoute,
    startTracking,
    stopTracking,
    respondToSos,
  };
}
