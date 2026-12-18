import { describe, expect, it } from 'vitest';
import { sanitizeObjectInPlace } from '../../src/middlewares/sanitize.js';

describe('sanitizeObjectInPlace', () => {
  it('strips operator keys ($-prefixed) and dotted keys recursively', () => {
    const payload = {
      email: 'ops@nagpur-plant.in',
      $gt: '',
      nested: {
        $ne: null,
        'profile.role': 'ADMINISTRATOR',
        safe: 42,
      },
      items: [{ $where: '1==1', qty: 2 }],
    };

    sanitizeObjectInPlace(payload);

    expect(payload).toEqual({
      email: 'ops@nagpur-plant.in',
      nested: { safe: 42 },
      items: [{ qty: 2 }],
    });
  });

  it('strips prototype pollution keys', () => {
    const payload = JSON.parse('{"__proto__":{"polluted":true},"name":"SKF"}');
    sanitizeObjectInPlace(payload);
    expect(Object.prototype.hasOwnProperty.call(payload, '__proto__')).toBe(false);
    expect(payload.name).toBe('SKF');
  });
});
