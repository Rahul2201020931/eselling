// The visitor's chosen location, kept in this browser only.
// { mode: 'near', lat, lng, label } or { mode: 'all' } for "all of Nepal".
const KEY = 'myLocation';

export function loadLocation() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}

export function saveLocation(loc) {
  try {
    localStorage.setItem(KEY, JSON.stringify(loc));
  } catch {
    // storage blocked: the choice lasts until the page closes
  }
}

// Closest district centre to a point, for a friendly "near Lalitpur" label.
export function nearestDistrict(lat, lng, centers) {
  if (!centers) return null;
  let best = null;
  let bestD = Infinity;
  for (const [name, [dlat, dlng]] of Object.entries(centers)) {
    const d = (dlat - lat) ** 2 + ((dlng - lng) * Math.cos((lat * Math.PI) / 180)) ** 2;
    if (d < bestD) {
      bestD = d;
      best = name;
    }
  }
  return best;
}

// Ask the browser for the current position. Resolves { lat, lng } or rejects with a readable message.
export function detectPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Your browser cannot share its location. Pick your district instead.'));
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: +pos.coords.latitude.toFixed(4), lng: +pos.coords.longitude.toFixed(4) }),
      () => reject(new Error('Location is blocked for this site. Pick your district instead.')),
      { timeout: 10000, maximumAge: 10 * 60 * 1000 }
    );
  });
}

export const formatDistance = (km) => {
  if (km === undefined || km === null) return '';
  if (km < 1) return '< 1 km';
  return km < 10 ? `${km.toFixed(1).replace(/\.0$/, '')} km` : `${Math.round(km)} km`;
};
