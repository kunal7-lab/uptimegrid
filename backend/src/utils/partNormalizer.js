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

export function normalizeCategory(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_');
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
