export const LOCATIONS = [
  { id: 'alpharetta', label: 'Alpharetta' },
  { id: 'sandy_springs', label: 'Sandy Springs' },
];

/** View filter: one shop or every shop */
export const LOCATION_FILTER_ALL = 'all';

const STORAGE_FILTER = 'callTriageLocationFilter';
const STORAGE_UPLOAD = 'callTriageUploadLocation';

export function locationLabel(locationId) {
  if (!locationId) return 'Unassigned';
  const found = LOCATIONS.find((l) => l.id === locationId);
  return found ? found.label : locationId;
}

export function loadStoredLocationFilter() {
  try {
    const v = localStorage.getItem(STORAGE_FILTER);
    if (v === LOCATION_FILTER_ALL) return LOCATION_FILTER_ALL;
    if (LOCATIONS.some((l) => l.id === v)) return v;
  } catch {
    /* ignore */
  }
  return 'alpharetta';
}

export function loadStoredUploadLocation() {
  try {
    const v = localStorage.getItem(STORAGE_UPLOAD);
    if (LOCATIONS.some((l) => l.id === v)) return v;
  } catch {
    /* ignore */
  }
  return 'alpharetta';
}

export function persistLocationFilter(value) {
  try {
    localStorage.setItem(STORAGE_FILTER, value);
  } catch {
    /* ignore */
  }
}

export function persistUploadLocation(value) {
  try {
    localStorage.setItem(STORAGE_UPLOAD, value);
  } catch {
    /* ignore */
  }
}

export function filterCallsByLocation(calls, locationFilter) {
  if (locationFilter === LOCATION_FILTER_ALL) return calls;
  return calls.filter((c) => (c.location || '') === locationFilter);
}
