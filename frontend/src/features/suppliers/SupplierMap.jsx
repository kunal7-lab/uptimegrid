import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import { Link } from 'react-router-dom';
import { NAGPUR_DEFAULT_COORDS, VERIFICATION_STATUS } from '../../constants';

function createPinIcon(isVerified) {
  const color = isVerified ? '#22C55E' : '#FFC400';
  return L.divIcon({
    className: 'ug-leaflet-pin',
    html: `<div style="width:16px;height:16px;background:${color};border:2px solid #080A0C;box-shadow:0 0 0 2px rgba(255,196,0,0.35);"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

export function SupplierMap({ suppliers = [], centerCoords, heightClass = 'h-[420px]' }) {
  const centerLat = centerCoords?.latitude ?? NAGPUR_DEFAULT_COORDS.latitude;
  const centerLng = centerCoords?.longitude ?? NAGPUR_DEFAULT_COORDS.longitude;

  const mappable = suppliers.filter(
    (s) =>
      Array.isArray(s.location?.coordinates) &&
      s.location.coordinates.length === 2 &&
      Number.isFinite(s.location.coordinates[0]) &&
      Number.isFinite(s.location.coordinates[1])
  );

  return (
    <div className={`relative w-full border border-[var(--ug-border)] bg-[var(--ug-surface)] ${heightClass}`}>
      <MapContainer
        center={[centerLat, centerLng]}
        zoom={11}
        scrollWheelZoom={false}
        className="h-full w-full z-10"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {mappable.map((supplier) => {
          const [lng, lat] = supplier.location.coordinates;
          const verified = supplier.verificationStatus === VERIFICATION_STATUS.VERIFIED;
          return (
            <Marker
              key={supplier._id}
              position={[lat, lng]}
              icon={createPinIcon(verified)}
            >
              <Popup>
                <div className="min-w-[180px] space-y-1 text-xs text-slate-900">
                  <div className="font-bold">{supplier.displayName}</div>
                  <div className="font-mono text-[11px]">
                    {supplier.address?.industrialZone || supplier.address?.city} •{' '}
                    {supplier.verificationStatus}
                  </div>
                  {supplier.straightLineDistanceKm !== undefined &&
                    supplier.straightLineDistanceKm !== null && (
                      <div className="font-mono text-[11px]">
                        ~{supplier.straightLineDistanceKm} km straight-line
                      </div>
                    )}
                  <Link
                    to={`/suppliers/${supplier._id}`}
                    className="inline-block font-semibold text-amber-700 underline"
                  >
                    View Supplier Profile →
                  </Link>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
      <div className="border-t border-[var(--ug-border)] bg-[var(--ug-surface)] px-3 py-1.5 font-mono text-[10px] text-[var(--ug-text-muted)]">
        Markers show GeoJSON coordinates. Distances are straight-line Haversine kilometers (not road travel time).
      </div>
    </div>
  );
}
