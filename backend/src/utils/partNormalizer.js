export function normalizePartNumber(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function normalizeManufacturer(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

const CATEGORY_SYNONYMS = {
  BEARING: 'BEARINGS',
  BALL_BEARING: 'BEARINGS',
  ROLLER_BEARING: 'BEARINGS',
  MOTOR: 'MOTORS',
  INDUCTION_MOTOR: 'MOTORS',
  SERVO_MOTOR: 'MOTORS',
  SENSOR: 'SENSORS',
  PROXIMITY_SENSOR: 'SENSORS',
  HYDRAULIC: 'HYDRAULICS',
  HYDRAULIC_VALVE: 'HYDRAULICS',
  PNEUMATIC: 'PNEUMATICS',
  DRIVE: 'DRIVES',
  VFD: 'DRIVES',
  BELT: 'BELTS',
  SEAL: 'SEALS',
  CONTROLLER: 'CONTROLLERS',
  VALVE: 'VALVES',
  PUMP: 'PUMPS',
};

export function normalizeCategory(value) {
  const normalized = String(value || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_');
  return CATEGORY_SYNONYMS[normalized] || normalized;
}

export function parseTechnicalSpecsInput(input) {
  if (!input) return {};
  if (typeof input === 'object' && !Array.isArray(input)) {
    const out = {};
    for (const [k, v] of Object.entries(input)) {
      const cleanKey = String(k).trim();
      if (cleanKey && v !== undefined && v !== null && String(v).trim() !== '') {
        out[cleanKey] = typeof v === 'string' ? v.trim() : v;
      }
    }
    return out;
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return {};
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        return parseTechnicalSpecsInput(parsed);
      } catch {
        // Fall through to key:value/semicolon parser
      }
    }
    const out = {};
    for (const segment of trimmed.split(/[;|,]/)) {
      const sepIndex = segment.includes('=') ? segment.indexOf('=') : segment.indexOf(':');
      if (sepIndex > 0) {
        const key = segment.slice(0, sepIndex).trim();
        const val = segment.slice(sepIndex + 1).trim();
        if (key && val) {
          const num = Number(val);
          out[key] = Number.isFinite(num) && val !== '' ? num : val;
        }
      }
    }
    return out;
  }
  return {};
}
