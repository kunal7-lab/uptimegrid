import { RANKING_WEIGHTS, VERIFICATION_STATUS } from '../constants/index.js';
import { haversineDistanceKm } from '../utils/geo.js';
import { normalizeCategory, normalizeManufacturer, normalizePartNumber } from '../utils/partNormalizer.js';
import { evaluateStockConfidence } from './stockConfidence.service.js';

function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function normalizeWeights(customWeights) {
  const base = { ...RANKING_WEIGHTS, ...(customWeights || {}) };
  const sum =
    base.technicalMatch +
    base.stockAvailability +
    base.deliveryPriority +
    base.proximity +
    base.supplierVerification;

  if (!Number.isFinite(sum) || sum <= 0) {
    return { ...RANKING_WEIGHTS };
  }

  return {
    technicalMatch: base.technicalMatch / sum,
    stockAvailability: base.stockAvailability / sum,
    deliveryPriority: base.deliveryPriority / sum,
    proximity: base.proximity / sum,
    supplierVerification: base.supplierVerification / sum,
  };
}

export function evaluateTechnicalCompatibility(inventoryItem, requirement = {}) {
  const evidence = [];
  const missingInformation = [];
  const specConflicts = [];

  const reqPartNo = requirement.partNumber ? normalizePartNumber(requirement.partNumber) : '';
  const invPartNo = normalizePartNumber(inventoryItem.normalizedPartNumber || inventoryItem.partNumber);
  const reqMfg = requirement.manufacturer ? normalizeManufacturer(requirement.manufacturer) : '';
  const invMfg = normalizeManufacturer(inventoryItem.normalizedManufacturer || inventoryItem.manufacturer);
  const reqCat = requirement.category ? normalizeCategory(requirement.category) : '';
  const invCat = normalizeCategory(inventoryItem.category);

  let matchTier = 'ALTERNATIVE';
  let baseTechScore = 0.35;

  const exactPartNo = Boolean(reqPartNo && invPartNo === reqPartNo);
  const prefixPartNo = Boolean(
    reqPartNo && !exactPartNo && (invPartNo.includes(reqPartNo) || reqPartNo.includes(invPartNo))
  );
  const mfgMatch = Boolean(reqMfg && invMfg === reqMfg);
  const catMatch = Boolean(reqCat && invCat === reqCat);

  if (exactPartNo && (!reqMfg || mfgMatch)) {
    matchTier = 'EXACT';
    baseTechScore = 0.92;
    evidence.push(`Exact part number match (${inventoryItem.partNumber})`);
    if (mfgMatch) evidence.push(`Exact manufacturer match (${inventoryItem.manufacturer})`);
  } else if (exactPartNo && reqMfg && !mfgMatch) {
    matchTier = 'POTENTIAL';
    baseTechScore = 0.72;
    evidence.push(`Part number matches (${inventoryItem.partNumber}) but manufacturer differs (${inventoryItem.manufacturer} vs ${requirement.manufacturer})`);
  } else if (prefixPartNo) {
    matchTier = 'POTENTIAL';
    baseTechScore = mfgMatch ? 0.76 : 0.62;
    evidence.push(`Related part number series (${inventoryItem.partNumber})`);
  } else if (Number.isFinite(inventoryItem.fuzzyScore)) {
    // Fuse score: 0 is perfect, 1 is worst
    const similarity = clamp01(1 - inventoryItem.fuzzyScore);
    if (similarity >= 0.65 && (mfgMatch || catMatch)) {
      matchTier = 'POTENTIAL';
      baseTechScore = 0.55 + similarity * 0.25;
      evidence.push(`Fuzzy catalog match (${Math.round(similarity * 100)}% similarity)`);
    } else {
      matchTier = 'ALTERNATIVE';
      baseTechScore = 0.35 + similarity * 0.25;
      evidence.push(`Candidate alternative in ${inventoryItem.category || 'catalog'}`);
    }
  } else if (catMatch) {
    matchTier = 'ALTERNATIVE';
    baseTechScore = 0.45;
    evidence.push(`Category match (${inventoryItem.category})`);
  }

  if (requirement.machineModel) {
    const models = (inventoryItem.machineModels || []).map((m) => String(m).toLowerCase());
    const targetModel = requirement.machineModel.toLowerCase();
    if (models.some((m) => m.includes(targetModel) || targetModel.includes(m))) {
      baseTechScore += 0.05;
      evidence.push(`Listed compatible with machine model ${requirement.machineModel}`);
    } else if (models.length === 0) {
      missingInformation.push('Compatible machine models not listed on inventory item');
    }
  }

  const reqSpecs = requirement.technicalSpecs || {};
  const invSpecs = inventoryItem.technicalSpecs || {};
  const reqSpecKeys = Object.keys(reqSpecs);

  if (reqSpecKeys.length > 0) {
    let matchedSpecs = 0;
    for (const key of reqSpecKeys) {
      if (invSpecs[key] === undefined) {
        missingInformation.push(`Missing spec "${key}" on listing`);
      } else if (String(invSpecs[key]).toLowerCase() === String(reqSpecs[key]).toLowerCase()) {
        matchedSpecs += 1;
        evidence.push(`Spec verified: ${key}=${invSpecs[key]}`);
      } else {
        specConflicts.push(`Spec mismatch on ${key}: expected ${reqSpecs[key]}, found ${invSpecs[key]}`);
      }
    }
    if (matchedSpecs > 0) {
      baseTechScore += (matchedSpecs / reqSpecKeys.length) * 0.08;
    }
    if (specConflicts.length > 0) {
      baseTechScore -= specConflicts.length * 0.18;
      if (matchTier === 'EXACT') {
        matchTier = 'POTENTIAL';
      }
    }
  }

  if (!reqPartNo && !reqMfg && !reqCat) {
    missingInformation.push('Provide part number or manufacturer for higher technical certainty');
  }

  return {
    T: clamp01(baseTechScore),
    matchTier,
    evidence,
    specConflicts,
    missingInformation,
    requiresTechnicalVerification: matchTier !== 'EXACT' || specConflicts.length > 0,
  };
}

export function scoreCandidate(inventoryItem, requirement = {}, options = {}) {
  const weights = normalizeWeights(options.weights);
  const requiredQuantity = Math.max(1, Number(requirement.quantity || 1));
  const quantity = Number(inventoryItem.quantity || 0);
  const reservedQuantity = Number(inventoryItem.reservedQuantity || 0);
  const availableQuantity = Math.max(0, quantity - reservedQuantity);
  const isAvailable = inventoryItem.isAvailable !== false && availableQuantity > 0;

  const verificationStatus =
    inventoryItem.supplierVerificationStatus ||
    inventoryItem.supplierId?.verificationStatus ||
    VERIFICATION_STATUS.UNVERIFIED;

  const stockConfidence = evaluateStockConfidence(inventoryItem, {
    now: options.now,
    verificationStatus,
  });

  // 1. Technical Score (T)
  const tech = evaluateTechnicalCompatibility(inventoryItem, requirement);

  // 2. Stock Availability Score (A)
  let A = 0;
  if (isAvailable && availableQuantity > 0) {
    if (availableQuantity >= requiredQuantity) {
      const bufferRatio = Math.min(1, (availableQuantity - requiredQuantity) / Math.max(requiredQuantity, 4));
      const confidenceMod = 0.85 + (stockConfidence.score / 100) * 0.15;
      A = clamp01((0.8 + bufferRatio * 0.2) * confidenceMod);
    } else {
      // Partial stock available
      A = clamp01(0.4 * (availableQuantity / requiredQuantity));
    }
  }

  // 3. Estimated Delivery Priority Score (E)
  const dispatchHours = Number(
    inventoryItem.estimatedDispatchHours ?? inventoryItem.supplierId?.averageDispatchHours ?? 4
  );
  const maxDeliveryHours = requirement.maxDeliveryHours ? Number(requirement.maxDeliveryHours) : null;
  let E;
  if (maxDeliveryHours && maxDeliveryHours > 0) {
    if (dispatchHours <= maxDeliveryHours * 0.5) {
      E = 1.0;
    } else if (dispatchHours <= maxDeliveryHours) {
      const ratio = (dispatchHours - maxDeliveryHours * 0.5) / (maxDeliveryHours * 0.5);
      E = clamp01(1.0 - ratio * 0.35);
    } else {
      const overrunRatio = (dispatchHours - maxDeliveryHours) / maxDeliveryHours;
      E = clamp01(0.45 - Math.min(0.45, overrunRatio * 0.35));
    }
  } else {
    // No explicit deadline: 1 hour dispatch = ~0.95, 24 hours = ~0.40, 72+ hours = ~0.10
    E = clamp01(1 / (1 + dispatchHours / 12));
  }

  // 4. Geographic Proximity Score (D)
  const refCoords = options.referenceCoordinates || requirement.coordinates || null;
  const maxRadiusKm = Number(options.radiusKm || 150);
  const straightLineDistanceKm =
    refCoords && inventoryItem.warehouseLocation?.coordinates
      ? haversineDistanceKm(refCoords, inventoryItem.warehouseLocation.coordinates)
      : null;

  let D = 0.5; // Neutral score when caller did not provide coordinates
  if (straightLineDistanceKm !== null) {
    if (straightLineDistanceKm <= 5) {
      D = 1.0;
    } else {
      D = clamp01(1 - straightLineDistanceKm / Math.max(maxRadiusKm, 50));
    }
  }

  // 5. Supplier Verification Score (V)
  let V = 0.25;
  if (verificationStatus === VERIFICATION_STATUS.VERIFIED) V = 1.0;
  else if (verificationStatus === VERIFICATION_STATUS.PENDING) V = 0.5;
  else if (verificationStatus === VERIFICATION_STATUS.SUSPENDED) V = 0.0;

  const recoveryScore = Number(
    (
      100 *
      (weights.technicalMatch * tech.T +
        weights.stockAvailability * A +
        weights.deliveryPriority * E +
        weights.proximity * D +
        weights.supplierVerification * V)
    ).toFixed(2)
  );

  const hardGates = {
    hasSufficientStock: isAvailable && availableQuantity >= requiredQuantity,
    meetsDeliveryDeadline: maxDeliveryHours ? dispatchHours <= maxDeliveryHours : true,
    supplierNotSuspended: verificationStatus !== VERIFICATION_STATUS.SUSPENDED,
    noSpecConflicts: tech.specConflicts.length === 0,
  };
  const isActionable =
    hardGates.hasSufficientStock && hardGates.supplierNotSuspended && hardGates.noSpecConflicts;

  const missingInformation = [...tech.missingInformation];
  if (straightLineDistanceKm === null) {
    missingInformation.push('Caller coordinates not provided; proximity scored neutrally (0.50)');
  }
  if (!maxDeliveryHours) {
    missingInformation.push('No delivery deadline specified; delivery score uses standard urgency decay');
  }

  const explanationParts = [
    `Recovery score ${recoveryScore}/100 (${tech.matchTier.toLowerCase()} match)`,
    `available stock ${availableQuantity} vs required ${requiredQuantity}`,
    `estimated dispatch ${dispatchHours}h`,
  ];
  if (straightLineDistanceKm !== null) {
    explanationParts.push(`straight-line distance ${straightLineDistanceKm} km`);
  }

  return {
    inventoryId: String(inventoryItem._id || inventoryItem.inventoryId || ''),
    sparePartId: String(inventoryItem.sparePartId || ''),
    organizationId: String(inventoryItem.organizationId || ''),
    supplierId: inventoryItem.supplierId?._id
      ? String(inventoryItem.supplierId._id)
      : inventoryItem.supplierId
        ? String(inventoryItem.supplierId)
        : null,
    supplierName:
      inventoryItem.supplierId?.displayName ||
      inventoryItem.warehouseName ||
      'Participating Warehouse',
    supplierVerificationStatus: verificationStatus,
    partName: inventoryItem.partName,
    partNumber: inventoryItem.partNumber,
    manufacturer: inventoryItem.manufacturer,
    category: inventoryItem.category,
    images:
      inventoryItem.images?.length > 0
        ? inventoryItem.images
        : inventoryItem.sparePart?.images || [],
    condition: inventoryItem.condition,
    sourceType: inventoryItem.sourceType,
    isSharedResource: Boolean(inventoryItem.isSharedResource),
    unitPrice: inventoryItem.unitPrice,
    currency: inventoryItem.currency || 'INR',
    availableQuantity,
    totalQuantity: quantity,
    reservedQuantity,
    address: inventoryItem.address || null,
    straightLineDistanceKm,
    distanceNote:
      straightLineDistanceKm !== null
        ? 'Straight-line Haversine distance; actual road travel time depends on route conditions.'
        : null,
    estimatedDispatchHours: dispatchHours,
    deliveryAssumptions: {
      estimatedDispatchHours: dispatchHours,
      basedOn: 'Supplier-declared dispatch readiness; does not include live road traffic.',
      meetsDeadline: hardGates.meetsDeliveryDeadline,
    },
    matchTier: tech.matchTier,
    requiresTechnicalVerification: tech.requiresTechnicalVerification,
    isActionable,
    hardGates,
    recoveryScore,
    weights,
    scoreBreakdown: {
      T: Number(tech.T.toFixed(4)),
      A: Number(A.toFixed(4)),
      E: Number(E.toFixed(4)),
      D: Number(D.toFixed(4)),
      V: Number(V.toFixed(4)),
    },
    matchEvidence: tech.evidence,
    specConflicts: tech.specConflicts,
    missingInformation,
    stockConfidence,
    rankingExplanation: explanationParts.join('; '),
  };
}

const TIER_ORDER = {
  EXACT: 0,
  POTENTIAL: 1,
  ALTERNATIVE: 2,
};

export function rankCandidates(candidates, requirement = {}, options = {}) {
  const scored = candidates.map((item) => scoreCandidate(item, requirement, options));

  scored.sort((a, b) => {
    if (a.isActionable !== b.isActionable) return a.isActionable ? -1 : 1;
    if (a.matchTier !== b.matchTier) {
      return (TIER_ORDER[a.matchTier] ?? 9) - (TIER_ORDER[b.matchTier] ?? 9);
    }
    if (b.recoveryScore !== a.recoveryScore) return b.recoveryScore - a.recoveryScore;
    if (b.availableQuantity !== a.availableQuantity) return b.availableQuantity - a.availableQuantity;
    if (a.estimatedDispatchHours !== b.estimatedDispatchHours) {
      return a.estimatedDispatchHours - b.estimatedDispatchHours;
    }
    const distA = a.straightLineDistanceKm ?? Number.MAX_SAFE_INTEGER;
    const distB = b.straightLineDistanceKm ?? Number.MAX_SAFE_INTEGER;
    if (distA !== distB) return distA - distB;
    return a.inventoryId.localeCompare(b.inventoryId);
  });

  return scored;
}
