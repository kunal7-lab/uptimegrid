import { STOCK_CONFIDENCE_LABELS, VERIFICATION_STATUS } from '../constants/index.js';

/**
 * Computes an explainable heuristic indicator of inventory freshness & reliability.
 * Note: This is a deterministic operational heuristic, not a statistically calibrated probability.
 */
export function evaluateStockConfidence(inventory, options = {}) {
  const now = options.now instanceof Date ? options.now : new Date();
  const verificationStatus =
    options.verificationStatus ||
    inventory.supplierVerificationStatus ||
    inventory.supplierId?.verificationStatus ||
    VERIFICATION_STATUS.UNVERIFIED;

  const quantity = Number(inventory.quantity || 0);
  const reservedQuantity = Number(inventory.reservedQuantity || 0);
  const availableQuantity = Math.max(0, quantity - reservedQuantity);
  const isAvailable = inventory.isAvailable !== false && availableQuantity > 0;

  const confirmedAt = inventory.lastStockConfirmedAt
    ? new Date(inventory.lastStockConfirmedAt)
    : null;
  const ageHours =
    confirmedAt && !Number.isNaN(confirmedAt.getTime())
      ? Math.max(0, (now.getTime() - confirmedAt.getTime()) / (1000 * 60 * 60))
      : Infinity;

  let recencyPoints = 0.02;
  if (ageHours <= 24) recencyPoints = 0.45;
  else if (ageHours <= 72) recencyPoints = 0.35;
  else if (ageHours <= 168) recencyPoints = 0.22;
  else if (ageHours <= 336) recencyPoints = 0.10;

  let verificationPoints = 0.05;
  if (verificationStatus === VERIFICATION_STATUS.VERIFIED) verificationPoints = 0.25;
  else if (verificationStatus === VERIFICATION_STATUS.PENDING) verificationPoints = 0.12;
  else if (verificationStatus === VERIFICATION_STATUS.SUSPENDED) verificationPoints = 0;

  const confirmationCount = Number(inventory.stockConfirmationCount || 0);
  let activityPoints = 0;
  if (confirmationCount >= 5) activityPoints = 0.15;
  else if (confirmationCount >= 2) activityPoints = 0.10;
  else if (confirmationCount >= 1) activityPoints = 0.05;

  let availabilityPoints = 0;
  if (isAvailable && availableQuantity >= 3) availabilityPoints = 0.15;
  else if (isAvailable && availableQuantity >= 1) availabilityPoints = 0.09;

  const rawScore = isAvailable
    ? Math.round((recencyPoints + verificationPoints + activityPoints + availabilityPoints) * 100)
    : 0;
  const score = Math.max(0, Math.min(100, rawScore));

  let label = STOCK_CONFIDENCE_LABELS.STALE_INVENTORY;
  if (isAvailable && score >= 70 && ageHours <= 72) {
    label = STOCK_CONFIDENCE_LABELS.RECENTLY_CONFIRMED;
  } else if (isAvailable && score >= 40 && ageHours <= 336) {
    label = STOCK_CONFIDENCE_LABELS.CONFIRMATION_RECOMMENDED;
  }

  const reasons = [];
  if (!isAvailable) {
    reasons.push('No unreserved stock currently available');
  } else if (ageHours <= 24) {
    reasons.push('Stock confirmed within the last 24 hours');
  } else if (ageHours <= 72) {
    reasons.push('Stock confirmed within the last 3 days');
  } else if (Number.isFinite(ageHours)) {
    reasons.push(`Last stock confirmation was ${Math.round(ageHours / 24)} days ago`);
  } else {
    reasons.push('No stock confirmation timestamp recorded');
  }

  if (verificationStatus === VERIFICATION_STATUS.VERIFIED) {
    reasons.push('Supplier is verified');
  } else {
    reasons.push(`Supplier verification status is ${verificationStatus}`);
  }

  return {
    score,
    label,
    isHeuristic: true,
    hoursSinceConfirmation: Number.isFinite(ageHours) ? Number(ageHours.toFixed(1)) : null,
    availableQuantity,
    requiresConfirmation: label !== STOCK_CONFIDENCE_LABELS.RECENTLY_CONFIRMED,
    disclaimer:
      label === STOCK_CONFIDENCE_LABELS.STALE_INVENTORY
        ? 'Stale listing: do not treat as guaranteed stock without live supplier confirmation.'
        : 'Heuristic confidence indicator based on confirmation recency, supplier verification, and stock buffer.',
    factors: {
      recencyPoints: Number(recencyPoints.toFixed(2)),
      verificationPoints: Number(verificationPoints.toFixed(2)),
      activityPoints: Number(activityPoints.toFixed(2)),
      availabilityPoints: Number(availabilityPoints.toFixed(2)),
    },
    reasons,
  };
}
