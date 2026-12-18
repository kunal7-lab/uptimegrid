import Papa from 'papaparse';
import { z } from 'zod';
import { prisma, runInTransaction } from '../config/database.js';
import { ERROR_CODES, INVENTORY_SOURCE_TYPES, PART_CONDITIONS } from '../constants/index.js';
import { AppError } from '../utils/AppError.js';
import {
  normalizeCategory,
  normalizeManufacturer,
  normalizePartNumber,
  parseTechnicalSpecsInput,
} from '../utils/partNormalizer.js';
import { recordAuditLog } from './audit.service.js';
import { findOrCreateSparePart } from './part.service.js';

const HEADER_ALIASES = {
  partname: 'partName',
  name: 'partName',
  title: 'partName',
  partnumber: 'partNumber',
  partno: 'partNumber',
  sku: 'partNumber',
  manufacturer: 'manufacturer',
  brand: 'manufacturer',
  make: 'manufacturer',
  category: 'category',
  machinemodel: 'machineModels',
  machinemodels: 'machineModels',
  machine: 'machineModels',
  technicalspecs: 'technicalSpecs',
  specs: 'technicalSpecs',
  specifications: 'technicalSpecs',
  quantity: 'quantity',
  qty: 'quantity',
  stock: 'quantity',
  lowstockthreshold: 'lowStockThreshold',
  minstock: 'lowStockThreshold',
  unitprice: 'unitPrice',
  price: 'unitPrice',
  rate: 'unitPrice',
  currency: 'currency',
  condition: 'condition',
  warehousename: 'warehouseName',
  warehouse: 'warehouseName',
  city: 'city',
  state: 'state',
  industrialzone: 'industrialZone',
  zone: 'industrialZone',
  longitude: 'longitude',
  lng: 'longitude',
  latitude: 'latitude',
  lat: 'latitude',
  estimateddispatchhours: 'estimatedDispatchHours',
  dispatchhours: 'estimatedDispatchHours',
  leadtimehours: 'estimatedDispatchHours',
};

const REQUIRED_COLUMNS = [
  'partName',
  'partNumber',
  'manufacturer',
  'category',
  'quantity',
  'unitPrice',
];

export function normalizeCsvHeader(header) {
  const key = String(header || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
  return HEADER_ALIASES[key] || String(header || '').trim();
}

const csvRowSchema = z.object({
  partName: z.string().trim().min(2, 'partName must be at least 2 characters').max(160),
  partNumber: z.string().trim().min(1, 'partNumber is required').max(80),
  manufacturer: z.string().trim().min(1, 'manufacturer is required').max(100),
  category: z.string().trim().min(1, 'category is required').max(80),
  machineModels: z.string().optional().default(''),
  technicalSpecs: z.string().optional().default(''),
  quantity: z
    .string()
    .trim()
    .refine((v) => /^\d+$/.test(v), 'quantity must be a non-negative integer')
    .transform((v) => Number(v)),
  lowStockThreshold: z
    .string()
    .trim()
    .optional()
    .default('2')
    .refine((v) => v === '' || /^\d+$/.test(v), 'lowStockThreshold must be a non-negative integer')
    .transform((v) => (v === '' ? 2 : Number(v))),
  unitPrice: z
    .string()
    .trim()
    .refine((v) => v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0, 'unitPrice must be a non-negative number')
    .transform((v) => Number(v)),
  currency: z
    .string()
    .trim()
    .optional()
    .default('INR')
    .transform((v) => (v || 'INR').toUpperCase()),
  condition: z
    .string()
    .trim()
    .optional()
    .default(PART_CONDITIONS.NEW)
    .transform((v) => (v || PART_CONDITIONS.NEW).toUpperCase())
    .refine(
      (v) => Object.values(PART_CONDITIONS).includes(v),
      `condition must be one of ${Object.values(PART_CONDITIONS).join(', ')}`
    ),
  warehouseName: z.string().trim().max(120).optional().default(''),
  city: z.string().trim().max(80).optional().default(''),
  state: z.string().trim().max(80).optional().default(''),
  industrialZone: z.string().trim().max(100).optional().default(''),
  longitude: z
    .string()
    .trim()
    .optional()
    .default('')
    .refine((v) => v === '' || (Number.isFinite(Number(v)) && Number(v) >= -180 && Number(v) <= 180), 'longitude must be between -180 and 180'),
  latitude: z
    .string()
    .trim()
    .optional()
    .default('')
    .refine((v) => v === '' || (Number.isFinite(Number(v)) && Number(v) >= -90 && Number(v) <= 90), 'latitude must be between -90 and 90'),
  estimatedDispatchHours: z
    .string()
    .trim()
    .optional()
    .default('3')
    .refine(
      (v) => v === '' || (Number.isFinite(Number(v)) && Number(v) >= 0.25 && Number(v) <= 720),
      'estimatedDispatchHours must be between 0.25 and 720'
    )
    .transform((v) => (v === '' ? 3 : Number(v))),
});

export function parseAndValidateInventoryCsv(csvText) {
  const cleaned = String(csvText || '').replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    throw new AppError('CSV file is empty', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  const parsed = Papa.parse(cleaned, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: normalizeCsvHeader,
  });

  const headers = parsed.meta?.fields || [];
  const missingColumns = REQUIRED_COLUMNS.filter((col) => !headers.includes(col));
  if (missingColumns.length > 0) {
    throw new AppError(
      `Missing required CSV columns: ${missingColumns.join(', ')}`,
      400,
      ERROR_CODES.VALIDATION_ERROR,
      missingColumns.map((col) => ({ field: col, message: 'Required column missing' }))
    );
  }

  if (!parsed.data || parsed.data.length === 0) {
    throw new AppError('CSV file contains no data rows', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  if (parsed.data.length > 2000) {
    throw new AppError('CSV file exceeds maximum limit of 2000 rows per import', 400, ERROR_CODES.BAD_REQUEST);
  }

  const parseErrorByRow = new Map();
  for (const err of parsed.errors || []) {
    if (typeof err.row === 'number') {
      const list = parseErrorByRow.get(err.row) || [];
      list.push(err.message);
      parseErrorByRow.set(err.row, list);
    }
  }

  const validRows = [];
  const rejectedRows = [];
  const seenKeys = new Map();

  parsed.data.forEach((rawRow, index) => {
    const rowNumber = index + 2;
    const parserErrors = parseErrorByRow.get(index);
    if (parserErrors?.length) {
      rejectedRows.push({
        rowNumber,
        partNumber: rawRow?.partNumber || null,
        errors: parserErrors,
      });
      return;
    }

    const stringifiedRow = {};
    for (const [k, v] of Object.entries(rawRow || {})) {
      stringifiedRow[k] = v === null || v === undefined ? '' : String(v);
    }

    const validation = csvRowSchema.safeParse(stringifiedRow);
    if (!validation.success) {
      rejectedRows.push({
        rowNumber,
        partNumber: stringifiedRow.partNumber || null,
        errors: validation.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }

    const row = validation.data;
    if ((row.longitude && !row.latitude) || (!row.longitude && row.latitude)) {
      rejectedRows.push({
        rowNumber,
        partNumber: row.partNumber,
        errors: ['Both longitude and latitude must be provided together'],
      });
      return;
    }

    const normalizedPartNumber = normalizePartNumber(row.partNumber);
    const normalizedManufacturer = normalizeManufacturer(row.manufacturer);
    const dedupeKey = `${normalizedPartNumber}::${normalizedManufacturer}::${row.condition}`;

    if (seenKeys.has(dedupeKey)) {
      rejectedRows.push({
        rowNumber,
        partNumber: row.partNumber,
        errors: [
          `Duplicate entry for ${row.partNumber} (${row.manufacturer}, ${row.condition}) previously seen at row ${seenKeys.get(dedupeKey)}`,
        ],
      });
      return;
    }
    seenKeys.set(dedupeKey, rowNumber);

    validRows.push({
      rowNumber,
      partName: row.partName,
      partNumber: row.partNumber,
      normalizedPartNumber,
      manufacturer: row.manufacturer,
      normalizedManufacturer,
      category: normalizeCategory(row.category),
      machineModels: row.machineModels
        ? row.machineModels.split(/[;|]/).map((m) => m.trim()).filter(Boolean)
        : [],
      technicalSpecs: parseTechnicalSpecsInput(row.technicalSpecs),
      quantity: row.quantity,
      lowStockThreshold: row.lowStockThreshold,
      unitPrice: row.unitPrice,
      currency: row.currency,
      condition: row.condition,
      warehouseName: row.warehouseName || null,
      address:
        row.city || row.state || row.industrialZone
          ? { city: row.city || '', state: row.state || '', industrialZone: row.industrialZone || '' }
          : null,
      longitude: row.longitude ? Number(row.longitude) : null,
      latitude: row.latitude ? Number(row.latitude) : null,
      estimatedDispatchHours: row.estimatedDispatchHours,
    });
  });

  return {
    totalRows: parsed.data.length,
    validRows,
    rejectedRows,
  };
}

export async function importInventoryFromCsv(user, fileBuffer, options = {}, context = {}) {
  if (!user.organizationId) {
    throw new AppError('Organization membership is required for CSV import', 403, ERROR_CODES.FORBIDDEN);
  }

  const mode = ['upsert', 'insert_only', 'update_only'].includes(options.mode)
    ? options.mode
    : 'upsert';

  const csvText = Buffer.isBuffer(fileBuffer) ? fileBuffer.toString('utf8') : String(fileBuffer || '');
  const { totalRows, validRows, rejectedRows } = parseAndValidateInventoryCsv(csvText);

  const [org, supplierProfile] = await Promise.all([
    prisma.organization.findUnique({ where: { id: user.organizationId } }),
    prisma.supplierProfile.findUnique({ where: { organizationId: user.organizationId } }),
  ]);

  if (!org) {
    throw new AppError('Organization not found', 404, ERROR_CODES.NOT_FOUND);
  }

  let insertedCount = 0;
  let updatedCount = 0;
  const importedIds = [];

  for (const row of validRows) {
    try {
      const sparePart = await findOrCreateSparePart({
        partName: row.partName,
        partNumber: row.partNumber,
        manufacturer: row.manufacturer,
        category: row.category,
        machineModels: row.machineModels,
        technicalSpecs: row.technicalSpecs,
        userId: user.id,
        organizationId: user.organizationId,
      });

      const existing = await prisma.inventory.findUnique({
        where: {
          organizationId_sparePartId_condition_isSharedResource: {
            organizationId: user.organizationId,
            sparePartId: sparePart.id,
            condition: row.condition,
            isSharedResource: false,
          },
        },
      });

      if (existing) {
        if (mode === 'insert_only') {
          rejectedRows.push({
            rowNumber: row.rowNumber,
            partNumber: row.partNumber,
            errors: ['Existing inventory record found and import mode is insert_only'],
          });
          continue;
        }
        if (row.quantity < existing.reservedQuantity) {
          rejectedRows.push({
            rowNumber: row.rowNumber,
            partNumber: row.partNumber,
            errors: [
              `Quantity (${row.quantity}) is less than currently reserved stock (${existing.reservedQuantity})`,
            ],
          });
          continue;
        }

        const updated = await runInTransaction(async (tx) => {
          const res = await tx.inventory.updateMany({
            where: { id: existing.id, reservedQuantity: { lte: row.quantity } },
            data: {
              quantity: row.quantity,
              unitPrice: row.unitPrice,
              currency: row.currency,
              lowStockThreshold: row.lowStockThreshold,
              estimatedDispatchHours: row.estimatedDispatchHours,
              isAvailable: row.quantity > existing.reservedQuantity,
              isActive: true,
              lastStockConfirmedAt: new Date(),
              updatedById: user.id,
              stockConfirmationCount: { increment: 1 },
              ...(row.warehouseName ? { warehouseName: row.warehouseName } : {}),
              ...(row.longitude !== null && row.latitude !== null
                ? { longitude: row.longitude, latitude: row.latitude }
                : {}),
              ...(Object.keys(row.technicalSpecs).length ? { technicalSpecs: row.technicalSpecs } : {}),
              ...(row.machineModels.length ? { machineModels: row.machineModels } : {}),
            },
          });
          if (res.count === 0) return null;
          return tx.inventory.findUnique({ where: { id: existing.id } });
        });

        if (!updated) {
          rejectedRows.push({
            rowNumber: row.rowNumber,
            partNumber: row.partNumber,
            errors: ['Concurrent reservation conflicted with quantity update'],
          });
          continue;
        }

        updatedCount += 1;
        importedIds.push(String(updated.id));
      } else {
        if (mode === 'update_only') {
          rejectedRows.push({
            rowNumber: row.rowNumber,
            partNumber: row.partNumber,
            errors: ['No matching inventory record found and import mode is update_only'],
          });
          continue;
        }

        const longitude =
          row.longitude ?? supplierProfile?.longitude ?? org.longitude;
        const latitude =
          row.latitude ?? supplierProfile?.latitude ?? org.latitude;

        const created = await prisma.inventory.create({
          data: {
            organizationId: user.organizationId,
            supplierId: supplierProfile?.id || null,
            sparePartId: sparePart.id,
            sourceType: INVENTORY_SOURCE_TYPES.SUPPLIER_STOCK,
            partName: sparePart.partName,
            partNumber: sparePart.partNumber,
            normalizedPartNumber: sparePart.normalizedPartNumber,
            manufacturer: sparePart.manufacturer,
            normalizedManufacturer: sparePart.normalizedManufacturer,
            category: sparePart.category,
            machineModels: row.machineModels.length ? row.machineModels : sparePart.machineModels,
            technicalSpecs: Object.keys(row.technicalSpecs).length
              ? row.technicalSpecs
              : sparePart.technicalSpecs,
            quantity: row.quantity,
            reservedQuantity: 0,
            lowStockThreshold: row.lowStockThreshold,
            unitPrice: row.unitPrice,
            currency: row.currency,
            warehouseName: row.warehouseName || `${org.name} Warehouse`,
            longitude: Number(longitude),
            latitude: Number(latitude),
            address: row.address || {
              city: org.address?.city,
              state: org.address?.state,
              industrialZone: org.address?.industrialZone,
            },
            condition: row.condition,
            isAvailable: row.quantity > 0,
            lastStockConfirmedAt: new Date(),
            stockConfirmationCount: 1,
            estimatedDispatchHours: row.estimatedDispatchHours,
            isSharedResource: false,
            updatedById: user.id,
          },
        });

        insertedCount += 1;
        importedIds.push(String(created.id));
      }
    } catch (err) {
      rejectedRows.push({
        rowNumber: row.rowNumber,
        partNumber: row.partNumber,
        errors: [err.message || 'Failed to persist row'],
      });
    }
  }

  rejectedRows.sort((a, b) => a.rowNumber - b.rowNumber);

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'INVENTORY_CSV_IMPORTED',
    resourceType: 'Inventory',
    metadata: {
      mode,
      totalRows,
      insertedCount,
      updatedCount,
      rejectedCount: rejectedRows.length,
    },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return {
    summary: {
      mode,
      totalRows,
      insertedCount,
      updatedCount,
      rejectedCount: rejectedRows.length,
    },
    importedIds,
    rejectedRows,
  };
}
