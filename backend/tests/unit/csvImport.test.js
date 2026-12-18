import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  normalizeCsvHeader,
  parseAndValidateInventoryCsv,
} from '../../src/services/csvImport.service.js';

describe('CSV inventory parser and validator', () => {
  it('normalizes common industrial header aliases', () => {
    expect(normalizeCsvHeader('Part Name')).toBe('partName');
    expect(normalizeCsvHeader('part_number')).toBe('partNumber');
    expect(normalizeCsvHeader('SKU')).toBe('partNumber');
    expect(normalizeCsvHeader('qty')).toBe('quantity');
    expect(normalizeCsvHeader('unit_price')).toBe('unitPrice');
    expect(normalizeCsvHeader('estimated_dispatch_hours')).toBe('estimatedDispatchHours');
  });

  it('validates the provided sample CSV file with zero rejected rows', () => {
    const samplePath = path.resolve(process.cwd(), 'samples/industrial_inventory_sample.csv');
    const csvContent = fs.readFileSync(samplePath, 'utf8');
    const result = parseAndValidateInventoryCsv(csvContent);

    expect(result.totalRows).toBe(6);
    expect(result.validRows.length).toBe(6);
    expect(result.rejectedRows.length).toBe(0);
    expect(result.validRows[0].normalizedPartNumber).toBe('SKF62052Z');
    expect(result.validRows[0].technicalSpecs).toMatchObject({
      boreMm: 25,
      odMm: 52,
      widthMm: 15,
      seal: '2Z',
    });
  });

  it('rejects CSV missing required columns', () => {
    const badCsv = 'part_name,manufacturer,quantity\nBearing,SKF,5';
    expect(() => parseAndValidateInventoryCsv(badCsv)).toThrow(/Missing required CSV columns/);
  });

  it('reports invalid rows with exact row numbers and detects duplicates without silently discarding', () => {
    const csv = [
      'part_name,part_number,manufacturer,category,quantity,unit_price,condition',
      'Bearing 6205,SKF-6205,SKF,BEARINGS,10,450,NEW',
      'Bad Qty Part,SKF-6206,SKF,BEARINGS,-5,450,NEW',
      'Duplicate Bearing,SKF 6205,SKF,BEARINGS,8,460,NEW',
      'Bad Price Part,FAG-7008,FAG,BEARINGS,4,notanumber,NEW',
    ].join('\n');

    const result = parseAndValidateInventoryCsv(csv);
    expect(result.totalRows).toBe(4);
    expect(result.validRows.length).toBe(1);
    expect(result.rejectedRows.length).toBe(3);
    expect(result.rejectedRows.map((r) => r.rowNumber)).toEqual([3, 4, 5]);
    expect(result.rejectedRows[1].errors[0]).toMatch(/Duplicate entry.*row 2/i);
  });
});
