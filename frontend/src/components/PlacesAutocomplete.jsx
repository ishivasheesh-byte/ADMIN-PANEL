import { useState, useRef, useEffect } from 'react';
import Icon from './Icon';
import api from '../lib/api';

export default function PlacesAutocomplete({ onSelect, placeholder = 'Search location...', center, className = '' }) {
  const [query, setQuery] = useState('');
  const [predictions, setPredictions] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const search = async (value) => {
    if (!value || value.length < 3) {
      setPredictions([]);
      return;
    }
    setLoading(true);
    try {
      const params = { input: value };
      if (center) {
        params.lat = center.lat;
        params.lng = center.lng;
      }
      const { data } = await api.get('/tracking/places', { params });
      setPredictions(data.data?.predictions || []);
      setShowDropdown(true);
    } catch {
      setPredictions([]);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const val = e.target.value;
    setQuery(val);
    clearTimeout(window.__placeSearchTimer);
    window.__placeSearchTimer = setTimeout(() => search(val), 300);
  };

  const handleSelect = async (prediction) => {
    setQuery(prediction.description);
    setShowDropdown(false);

    try {
      const { data } = await api.get('/tracking/geocode', { params: { address: prediction.description } });
      const result = data.data?.results?.[0];
      if (result) {
        onSelect?.({
          address: result.formattedAddress,
          lat: result.lat,
          lng: result.lng,
          placeId: result.placeId,
        });
      }
    } catch {
      onSelect?.({ address: prediction.description, lat: null, lng: null });
    }
  };

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      <div className="relative">
        <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[18px]" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={handleChange}
          onFocus={() => predictions.length > 0 && setShowDropdown(true)}
          placeholder={placeholder}
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-outline-variant rounded-lg text-body-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
        />
        {loading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>

      {showDropdown && predictions.length > 0 && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-outline-variant rounded-lg shadow-xl overflow-hidden max-h-64 overflow-y-auto">
          {predictions.map((p) => (
            <button
              key={p.placeId}
              onClick={() => handleSelect(p)}
              className="w-full text-left px-4 py-3 hover:bg-surface-container-low transition-colors flex items-start gap-3 border-b border-outline-variant/50 last:border-0"
            >
              <Icon name="location_on" className="text-primary text-[18px] mt-0.5 shrink-0" />
              <div>
                <p className="text-body-sm font-medium">{p.description}</p>
                {p.structuredFormatting && (
                  <p className="text-[11px] text-secondary">{p.structuredFormatting.main_text}</p>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
