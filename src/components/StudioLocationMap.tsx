/// <reference types="google.maps" />
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Crosshair, ExternalLink, MapPin, Navigation, Search, X } from 'lucide-react';
import type { ContactSettings } from '../shared/types.ts';

interface StudioLocationMapProps {
  contactSettings: ContactSettings;
  compact?: boolean;
  onUserLocationDetected?: (coords: { lat: number; lng: number }) => void;
}

interface SelectedLocation {
  lat: number;
  lng: number;
  title: string;
  address?: string;
}

const DEFAULT_WORLD_CENTER = { lat: 22.54992, lng: 0 };

export function computeHaversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function formatDistanceLabel(km: number): string {
  if (!Number.isFinite(km)) return '';
  if (km < 1) {
    return `${Math.round(km * 1000)} m away`;
  }
  return `${km.toFixed(1)} km away`;
}

export function buildGoogleMapsUrl(params: {
  configuredCoords: { lat: number; lng: number } | null;
  formattedAddress: string;
  userCoords: { lat: number; lng: number } | null;
}): string {
  const { configuredCoords, formattedAddress, userCoords } = params;
  const destination = configuredCoords
    ? `${configuredCoords.lat},${configuredCoords.lng}`
    : formattedAddress;

  if (destination && userCoords) {
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
      `${userCoords.lat},${userCoords.lng}`
    )}&destination=${encodeURIComponent(destination)}&utm_campaign=gmp_mcp_codeassist_v1_aistudio`;
  }

  if (destination) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      destination
    )}&utm_campaign=gmp_mcp_codeassist_v1_aistudio`;
  }

  if (userCoords) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${userCoords.lat},${userCoords.lng}`
    )}&utm_campaign=gmp_mcp_codeassist_v1_aistudio`;
  }

  return 'https://www.google.com/maps?utm_campaign=gmp_mcp_codeassist_v1_aistudio';
}

function buildOsmEmbedUrl(lat: number, lng: number, delta = 0.015): string {
  const minLng = (lng - delta).toFixed(6);
  const minLat = (lat - delta).toFixed(6);
  const maxLng = (lng + delta).toFixed(6);
  const maxLat = (lat + delta).toFixed(6);
  return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(
    `${minLng},${minLat},${maxLng},${maxLat}`
  )}&layer=mapnik&marker=${encodeURIComponent(`${lat.toFixed(6)},${lng.toFixed(6)}`)}`;
}

function useAutocompleteSuggestions(inputString: string) {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const trimmed = inputString.trim();

  useEffect(() => {
    if (!placesLib) return;

    if (!trimmed) {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setSearchError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      setIsLoading(true);
      setSearchError(null);
      try {
        const response = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          sessionToken: sessionTokenRef.current,
        });
        if (!cancelled) {
          completed = true;
          setSuggestions(response.suggestions || []);
        }
      } catch (err) {
        if (!cancelled) {
          completed = true;
          const message = err instanceof Error ? err.message : 'Unable to fetch place suggestions.';
          if (
            message.includes('OverQuota') ||
            message.includes('QuotaExceeded') ||
            message.includes('429')
          ) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setSuggestions([]);
          setSearchError('Place suggestions are temporarily unavailable.');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (!completed && lastFetchedKeyRef.current === requestKey) {
        lastFetchedKeyRef.current = null;
      }
    };
  }, [placesLib, trimmed, retryCount]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setSearchError(null);
    setRetryCount((c) => c + 1);
  }, []);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setSuggestions([]);
  }, []);

  return { suggestions, isLoading, searchError, retry, resetSession };
}

function PlaceSearchControl({
  showSearchInput,
  locating,
  geoMessage,
  onLocateMe,
  onSelectLocation,
}: {
  showSearchInput: boolean;
  locating: boolean;
  geoMessage: string | null;
  onLocateMe: () => void;
  onSelectLocation: (loc: SelectedLocation, viewport?: google.maps.LatLngBounds | null) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const { suggestions, isLoading, searchError, retry, resetSession } = useAutocompleteSuggestions(query);

  const handleInput = useCallback((event: FormEvent<HTMLInputElement>) => {
    setQuery((event.target as HTMLInputElement).value);
    setOpen(true);
    setPlaceError(null);
  }, []);

  const handlePickSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
        });
        if (place.location) {
          const lat = place.location.lat();
          const lng = place.location.lng();
          onSelectLocation(
            {
              lat,
              lng,
              title: place.displayName || suggestion.placePrediction.text.text,
              address: place.formattedAddress || undefined,
            },
            place.viewport ?? null
          );
        }
        setQuery(suggestion.placePrediction.text.text);
        setOpen(false);
        resetSession();
      } catch (err) {
        const message = err instanceof Error ? err.message : '';
        if (message.includes('OverQuota') || message.includes('QuotaExceeded')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setPlaceError('Unable to load selected place details.');
      }
    },
    [placesLib, onSelectLocation, resetSession]
  );

  return (
    <div className="bg-[#FAF7F0] dark:bg-[#0F1315] px-3.5 py-2.5 border-b border-[#E5DEC9]/70 dark:border-[#D4AF37]/15">
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        {showSearchInput ? (
          <div className="relative flex-1 min-w-[180px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E685D] dark:text-[#B5AFA4]" />
            <input
              type="text"
              value={query}
              onInput={handleInput}
              onFocus={() => setOpen(true)}
              placeholder="Search city, street, or landmark..."
              aria-label="Search map location"
              className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/25 bg-white dark:bg-[#0A0D0E] py-1.5 pl-8 pr-7 text-xs text-[#14181A] dark:text-[#F5F0E6] placeholder:text-[#7A746C] focus:border-[#D4AF37] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setOpen(false);
                  resetSession();
                }}
                aria-label="Clear location search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6E685D] hover:text-[#14181A] dark:text-[#B5AFA4] dark:hover:text-[#F5F0E6] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#4B463D] dark:text-[#DFD9CE]">
            <MapPin className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
            <span>Live Studio Pin</span>
          </span>
        )}
        <button
          type="button"
          onClick={onLocateMe}
          disabled={locating}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#121719] px-2.5 py-1.5 text-[11px] font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] disabled:opacity-60 cursor-pointer"
        >
          <Crosshair className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
          <span>{locating ? 'Locating...' : 'My Live Location'}</span>
        </button>

        {showSearchInput && open && suggestions.length > 0 && (
          <ul className="absolute left-0 right-0 top-full z-20 mt-1.5 max-h-52 overflow-y-auto rounded-md border border-[#E5DEC9] dark:border-[#D4AF37]/30 bg-white dark:bg-[#121719] py-1 shadow-lg">
            {suggestions.map((suggestion, idx) => (
              <li key={suggestion.placePrediction?.placeId || idx}>
                <button
                  type="button"
                  onClick={() => handlePickSuggestion(suggestion)}
                  className="flex w-full items-start gap-2 px-3 py-2 text-left text-xs text-[#14181A] dark:text-[#F5F0E6] hover:bg-[#EFE9DA] dark:hover:bg-[#171D20] cursor-pointer"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8E6822] dark:text-[#D4AF37]" />
                  <span>{suggestion.placePrediction?.text.text}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {(isLoading || searchError || placeError || geoMessage) && (
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
          <span>
            {isLoading ? 'Searching Google Places...' : placeError || searchError || geoMessage}
          </span>
          {searchError && (
            <button
              type="button"
              onClick={retry}
              className="font-medium text-[#8E6822] dark:text-[#D4AF37] underline cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function StudioMapInner({
  contactSettings,
  configuredCoords,
  userCoords,
  activeLocation,
  pendingViewport,
  heightClass,
  onViewportApplied,
}: {
  contactSettings: ContactSettings;
  configuredCoords: { lat: number; lng: number } | null;
  userCoords: { lat: number; lng: number } | null;
  activeLocation: SelectedLocation | null;
  pendingViewport: google.maps.LatLngBounds | null;
  heightClass: string;
  onViewportApplied: () => void;
}) {
  const map = useMap();
  const status = useApiLoadingStatus();
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [userMarkerRef, userMarker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);
  const [userInfoOpen, setUserInfoOpen] = useState(false);

  useEffect(() => {
    if (status === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  }, [status]);

  useEffect(() => {
    if (!map) return;
    if (pendingViewport) {
      map.fitBounds(pendingViewport);
      onViewportApplied();
      setInfoOpen(true);
      return;
    }

    if (configuredCoords && userCoords && typeof google !== 'undefined' && google.maps?.LatLngBounds) {
      const bounds = new google.maps.LatLngBounds();
      bounds.extend(configuredCoords);
      bounds.extend(userCoords);
      map.fitBounds(bounds, 48);
      setInfoOpen(true);
      setUserInfoOpen(true);
      return;
    }

    if (activeLocation) {
      map.panTo({ lat: activeLocation.lat, lng: activeLocation.lng });
      if ((map.getZoom() ?? 0) < 12) {
        map.setZoom(14);
      }
      setInfoOpen(true);
    }
  }, [map, configuredCoords, userCoords, activeLocation, pendingViewport, onViewportApplied]);

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className={`flex ${heightClass} flex-col items-center justify-center bg-[#FAF7F0] dark:bg-[#0F1315] p-6 text-center`}>
        <MapPin className="h-6 w-6 text-[#8E6822] dark:text-[#D4AF37]" />
        <p className="mt-3 font-display text-lg font-semibold text-[#14181A] dark:text-[#F5F0E6]">
          Interactive Map Temporarily Unavailable
        </p>
        <p className="mt-1 max-w-sm text-xs text-[#4B463D] dark:text-[#B5AFA4]">
          You can still open live directions using the Google Maps link below.
        </p>
      </div>
    );
  }

  const markerLocation: SelectedLocation | null = configuredCoords
    ? {
        lat: configuredCoords.lat,
        lng: configuredCoords.lng,
        title: contactSettings.businessName || 'BookCraft Studio by GurucraftPro',
        address: [contactSettings.address, contactSettings.cityCountry].filter(Boolean).join(', '),
      }
    : activeLocation;

  const initialCenter = configuredCoords ?? userCoords ?? DEFAULT_WORLD_CENTER;
  const initialZoom = configuredCoords || userCoords ? contactSettings.zoom || 14 : 2;

  const handleClose = () => setInfoOpen(false);

  return (
    <GoogleMap
      defaultCenter={initialCenter}
      defaultZoom={initialZoom}
      mapId="DEMO_MAP_ID"
      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
      className={`${heightClass} w-full`}
      gestureHandling="cooperative"
    >
      {markerLocation && (
        <AdvancedMarker
          ref={markerRef}
          position={{ lat: markerLocation.lat, lng: markerLocation.lng }}
          title={markerLocation.title}
          onClick={() => setInfoOpen(true)}
        >
          <Pin background="#121719" borderColor="#D4AF37" glyphColor="#F5F0E6" />
        </AdvancedMarker>
      )}

      {userCoords && (
        <AdvancedMarker
          ref={userMarkerRef}
          position={userCoords}
          title="Your Live Location"
          onClick={() => setUserInfoOpen(true)}
        >
          <Pin background="#047857" borderColor="#D4AF37" glyphColor="#FFFFFF" />
        </AdvancedMarker>
      )}

      {markerLocation && infoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={handleClose}>
          <div className="p-1 text-[#14181A]">
            <p className="font-semibold text-sm">{markerLocation.title}</p>
            {markerLocation.address && (
              <p className="mt-1 text-xs text-[#4B463D] leading-relaxed">{markerLocation.address}</p>
            )}
            {configuredCoords && contactSettings.businessHours && (
              <p className="mt-1 text-[11px] text-[#6E685D]">{contactSettings.businessHours}</p>
            )}
          </div>
        </InfoWindow>
      )}

      {userCoords && userInfoOpen && userMarker && (
        <InfoWindow anchor={userMarker} maxWidth={220} onCloseClick={() => setUserInfoOpen(false)}>
          <div className="p-1 text-[#14181A]">
            <p className="font-semibold text-xs">Your Live Location</p>
            <p className="mt-0.5 font-mono text-[11px] text-[#4B463D]">
              {userCoords.lat.toFixed(5)}, {userCoords.lng.toFixed(5)}
            </p>
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
}

export function StudioLocationMap({
  contactSettings,
  compact = false,
  onUserLocationDetected,
}: StudioLocationMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const [selectedLocation, setSelectedLocation] = useState<SelectedLocation | null>(null);
  const [pendingViewport, setPendingViewport] = useState<google.maps.LatLngBounds | null>(null);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const heightClass = compact ? 'h-[250px]' : 'h-[380px]';

  const hasCoords =
    typeof contactSettings.lat === 'number' &&
    Number.isFinite(contactSettings.lat) &&
    typeof contactSettings.lng === 'number' &&
    Number.isFinite(contactSettings.lng);

  const configuredCoords = hasCoords
    ? { lat: Number(contactSettings.lat), lng: Number(contactSettings.lng) }
    : null;

  const formattedAddress = [contactSettings.address, contactSettings.cityCountry]
    .map((part) => (part || '').trim())
    .filter(Boolean)
    .join(', ');

  const handleSelectLocation = useCallback(
    (loc: SelectedLocation, viewport?: google.maps.LatLngBounds | null) => {
      setSelectedLocation(loc);
      setPendingViewport(viewport ?? null);
    },
    []
  );

  const clearViewport = useCallback(() => {
    setPendingViewport(null);
  }, []);

  const handleLocateMe = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoMessage('Live GPS location is unavailable in this browser.');
      return;
    }
    setLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextCoords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setLocating(false);
        setUserCoords(nextCoords);
        onUserLocationDetected?.(nextCoords);
        if (!configuredCoords) {
          setSelectedLocation({
            lat: nextCoords.lat,
            lng: nextCoords.lng,
            title: 'Your Live Location',
          });
        }
        setGeoMessage(
          `Live location active (${nextCoords.lat.toFixed(4)}, ${nextCoords.lng.toFixed(4)})`
        );
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoMessage('Location permission declined. Allow location access in browser settings.');
        } else {
          setGeoMessage('Unable to detect live location right now.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, [configuredCoords, onUserLocationDetected]);

  const distanceKm =
    configuredCoords && userCoords ? computeHaversineKm(userCoords, configuredCoords) : null;

  const mapsDirectionsUrl = buildGoogleMapsUrl({
    configuredCoords,
    formattedAddress,
    userCoords,
  });

  if (!contactSettings.mapEnabled) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] p-6 text-center min-h-[180px]">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white dark:bg-[#171D20] text-[#8E6822] dark:text-[#D4AF37]">
          <MapPin className="h-5 w-5" />
        </div>
        <p className="mt-2.5 font-display text-lg font-semibold text-[#14181A] dark:text-[#F5F0E6]">
          Studio Map Disabled
        </p>
        <p className="mt-1 max-w-md text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
          The interactive map can be enabled in Admin Control Center under Contact &amp; Map Settings.
        </p>
      </div>
    );
  }

  // Fallback Live Location & Map Preview when VITE_GOOGLE_MAPS_API_KEY is not configured
  if (!apiKey) {
    const previewCoords = configuredCoords ?? userCoords;
    return (
      <div className="overflow-hidden rounded-xl border border-[#D8CEB8]/80 dark:border-[#D4AF37]/25 bg-[#FAF7F0] dark:bg-[#0A0D0E]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DEC9]/80 dark:border-[#D4AF37]/15 bg-white/80 dark:bg-[#121719] px-3.5 py-2.5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6]">
            <span
              className={`h-2 w-2 rounded-full ${
                previewCoords ? 'bg-emerald-500' : 'bg-[#C89D54]'
              }`}
              aria-hidden="true"
            />
            <span>
              {configuredCoords
                ? 'Company Location Live'
                : userCoords
                  ? 'Your Live GPS Active'
                  : 'Live Location Tracker'}
            </span>
          </div>
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-2.5 py-1.5 text-[11px] font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] disabled:opacity-60 cursor-pointer"
          >
            <Crosshair className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
            <span>{locating ? 'Detecting GPS...' : 'Use My Live Location'}</span>
          </button>
        </div>

        {previewCoords ? (
          <div className="relative">
            <iframe
              title="Store Live Location Map"
              src={buildOsmEmbedUrl(previewCoords.lat, previewCoords.lng)}
              className={`${heightClass} w-full border-0`}
              loading="lazy"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DEC9]/80 dark:border-[#D4AF37]/15 bg-white/90 dark:bg-[#121719] px-3.5 py-2 text-[11px]">
              <span className="font-mono text-[#4B463D] dark:text-[#B5AFA4]">
                {configuredCoords
                  ? `Studio: ${configuredCoords.lat.toFixed(5)}, ${configuredCoords.lng.toFixed(5)}`
                  : `Live GPS: ${previewCoords.lat.toFixed(5)}, ${previewCoords.lng.toFixed(5)}`}
              </span>
              {distanceKm !== null && (
                <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-700 dark:text-emerald-300">
                  <Navigation className="h-3 w-3" />
                  <span>{formatDistanceLabel(distanceKm)}</span>
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center px-5 py-7 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EFE9DA] dark:bg-[#171D20] text-[#8E6822] dark:text-[#D4AF37]">
              <MapPin className="h-5 w-5" />
            </div>
            <p className="mt-2.5 font-display text-base font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Ready for Live Store Pin
            </p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
              Save your studio coordinates in Admin Contact &amp; Map Settings to show your pinned company map here, or click &ldquo;Use My Live Location&rdquo; above to check GPS live.
            </p>
          </div>
        )}

        {(geoMessage || userCoords) && (
          <div className="border-t border-[#E5DEC9]/60 dark:border-[#D4AF37]/15 bg-[#FAF7F0] dark:bg-[#0F1315] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-[#4B463D] dark:text-[#B5AFA4]">
              {geoMessage ||
                (userCoords
                  ? `Your GPS: ${userCoords.lat.toFixed(5)}, ${userCoords.lng.toFixed(5)}`
                  : '')}
            </span>
            <a
              href={mapsDirectionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline"
            >
              <span>{userCoords && configuredCoords ? 'Live Route on Google Maps' : 'Open in Google Maps'}</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}
      </div>
    );
  }

  const activeCoords =
    configuredCoords ?? (selectedLocation ? { lat: selectedLocation.lat, lng: selectedLocation.lng } : null);

  const footerLabel = configuredCoords
    ? [contactSettings.address || contactSettings.businessName, contactSettings.cityCountry]
        .filter(Boolean)
        .join(' · ')
    : selectedLocation
      ? selectedLocation.address || selectedLocation.title
      : 'Search any location or check your live location';

  return (
    <div className="overflow-hidden rounded-xl border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-white/95 dark:bg-[#121719]">
      <APIProvider apiKey={apiKey} libraries={['marker', 'places']}>
        <PlaceSearchControl
          showSearchInput={!configuredCoords}
          locating={locating}
          geoMessage={geoMessage}
          onLocateMe={handleLocateMe}
          onSelectLocation={handleSelectLocation}
        />
        <StudioMapInner
          contactSettings={contactSettings}
          configuredCoords={configuredCoords}
          userCoords={userCoords}
          activeLocation={selectedLocation}
          pendingViewport={pendingViewport}
          heightClass={heightClass}
          onViewportApplied={clearViewport}
        />
      </APIProvider>
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#FAF7F0] dark:bg-[#0F1315] px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-[#4B463D] dark:text-[#B5AFA4]">
          <span>{footerLabel}</span>
          {activeCoords && distanceKm !== null && (
            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <Navigation className="h-3 w-3" />
              <span>{formatDistanceLabel(distanceKm)}</span>
            </span>
          )}
        </div>
        <a
          href={mapsDirectionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline"
        >
          <span>
            {userCoords && activeCoords
              ? 'Live Route Directions'
              : contactSettings.directionsLabel || 'Open in Google Maps'}
          </span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}
