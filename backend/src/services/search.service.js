import Fuse from 'fuse.js';
import { Inventory } from '../models/Inventory.model.js';
import { SparePart } from '../models/SparePart.model.js';
import {
  normalizeCategory,
  normalizeManufacturer,
  normalizePartNumber,
} from '../utils/partNormalizer.js';
import { extractIndustrialRequirement } from './aiExtraction.service.js';
import { rankCandidates } from './ranking.service.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function classifyAndFuzzyMatchCandidates(candidates, requirement = {}) {
  const searchQueryParts = [
    requirement.partNumber,
    requirement.partName,
    requirement.manufacturer,
    requirement.machineModel,
    ...(requirement.keywords || []),
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  if (!searchQueryParts || candidates.length === 0) {
    return candidates;
  }

  const fuse = new Fuse(candidates, {
    includeScore: true,
    threshold: 0.48,
    ignoreLocation: true,
    keys: [
      { name: 'partNumber', weight: 0.35 },
      { name: 'normalizedPartNumber', weight: 0.25 },
      { name: 'partName', weight: 0.2 },
      { name: 'manufacturer', weight: 0.1 },
      { name: 'machineModels', weight: 0.05 },
      { name: 'category', weight: 0.05 },
    ],
  });

  const fuseMap = new Map();
  for (const hit of fuse.search(searchQueryParts)) {
    const id = String(hit.item._id || hit.item.inventoryId);
    fuseMap.set(id, hit.score ?? 1);
  }

  return candidates.map((item) => {
    const id = String(item._id || item.inventoryId);
    return {
      ...item,
      fuzzyScore: fuseMap.has(id) ? fuseMap.get(id) : undefined,
    };
  });
}

export async function searchSparePartsAndInventory(input = {}) {
  let extractionResult = null;
  if (input.text && input.text.trim()) {
    extractionResult = await extractIndustrialRequirement(input.text);
  }

  const extracted = extractionResult?.extracted || {};
  const requirement = {
    partName: input.partName ?? extracted.partName ?? null,
    partNumber: input.partNumber ?? extracted.partNumber ?? null,
    manufacturer: input.manufacturer ?? extracted.manufacturer ?? null,
    category: input.category ?? extracted.category ?? null,
    machineModel: input.machineModel ?? extracted.machineModel ?? null,
    technicalSpecs: {
      ...(extracted.technicalSpecs || {}),
      ...(input.technicalSpecs || {}),
    },
    quantity: input.quantity ?? extracted.quantity ?? 1,
    urgency: input.urgency ?? extracted.urgency ?? 'HIGH',
    maxDeliveryHours: input.maxDeliveryHours ?? extracted.maxDeliveryHours ?? null,
    keywords: extracted.keywords || [],
    coordinates: input.coordinates
      ? [input.coordinates.longitude, input.coordinates.latitude]
      : null,
  };

  // Look up alternative part numbers defined on matching SparePart catalog items
  const normalizedPartNo = requirement.partNumber
    ? normalizePartNumber(requirement.partNumber)
    : null;
  let altPartNumbers = [];
  if (normalizedPartNo) {
    const matchingParts = await SparePart.find({
      $or: [
        { normalizedPartNumber: normalizedPartNo },
        { alternativePartNumbers: requirement.partNumber.toUpperCase() },
      ],
    })
      .select('alternativePartNumbers normalizedPartNumber')
      .lean();

    altPartNumbers = [
      ...new Set(
        matchingParts.flatMap((p) =>
          (p.alternativePartNumbers || []).map((alt) => normalizePartNumber(alt))
        )
      ),
    ];
  }

  // Database pre-filtering before Fuse.js fuzzy evaluation
  const dbFilter = { isActive: true };
  if (!input.includeOutOfStock) {
    dbFilter.isAvailable = true;
    dbFilter.$expr = { $gt: ['$quantity', '$reservedQuantity'] };
  }
  if (input.coordinates && input.radiusKm) {
    dbFilter.warehouseLocation = {
      $geoWithin: {
        $centerSphere: [
          [input.coordinates.longitude, input.coordinates.latitude],
          input.radiusKm / 6378.1,
        ],
      },
    };
  }
  if (input.maxDeliveryHours && input.strictDeadline) {
    dbFilter.estimatedDispatchHours = { $lte: input.maxDeliveryHours };
  }

  const orClauses = [];
  if (normalizedPartNo) {
    orClauses.push({ normalizedPartNumber: normalizedPartNo });
    orClauses.push({
      normalizedPartNumber: new RegExp(escapeRegex(normalizedPartNo.slice(0, 6)), 'i'),
    });
  }
  if (altPartNumbers.length > 0) {
    orClauses.push({ normalizedPartNumber: { $in: altPartNumbers } });
  }
  if (requirement.manufacturer) {
    orClauses.push({
      normalizedManufacturer: normalizeManufacturer(requirement.manufacturer),
    });
  }
  if (requirement.category) {
    orClauses.push({ category: normalizeCategory(requirement.category) });
  }
  if (requirement.machineModel) {
    orClauses.push({
      machineModels: new RegExp(escapeRegex(requirement.machineModel), 'i'),
    });
  }
  if (requirement.partName) {
    const tokens = requirement.partName
      .split(/\s+/)
      .filter((t) => t.length >= 3)
      .slice(0, 4);
    for (const token of tokens) {
      orClauses.push({ partName: new RegExp(escapeRegex(token), 'i') });
    }
  }

  if (orClauses.length > 0) {
    dbFilter.$or = orClauses;
  }

  const candidates = await Inventory.find(dbFilter)
    .populate('supplierId', 'displayName verificationStatus averageDispatchHours reliabilityScore address')
    .limit(250)
    .lean();

  const withFuzzy = classifyAndFuzzyMatchCandidates(candidates, requirement);
  const ranked = rankCandidates(withFuzzy, requirement, {
    referenceCoordinates: requirement.coordinates,
    radiusKm: input.radiusKm || 150,
    weights: input.weights,
  });

  const exactMatches = ranked.filter((r) => r.matchTier === 'EXACT' && r.isActionable);
  const potentialMatches = ranked.filter(
    (r) =>
      (r.matchTier === 'POTENTIAL' || (r.matchTier === 'EXACT' && !r.isActionable)) &&
      r.recoveryScore >= 25
  );
  const alternativeParts = ranked.filter(
    (r) => r.matchTier === 'ALTERNATIVE' && r.recoveryScore >= 20
  );

  return {
    extractedRequirements: extractionResult
      ? {
          ...requirement,
          extractionSource: extractionResult.source,
          fallbackUsed: extractionResult.fallbackUsed,
          warnings: extractionResult.warnings,
        }
      : requirement,
    buckets: {
      exactMatches,
      potentialMatches,
      alternativeParts,
    },
    summary: {
      candidateCount: candidates.length,
      exactCount: exactMatches.length,
      potentialCount: potentialMatches.length,
      alternativeCount: alternativeParts.length,
      alternativeNotice:
        'Alternative parts are unverified substitutes and require technical verification before procurement.',
    },
  };
}
