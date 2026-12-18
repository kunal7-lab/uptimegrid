import { prisma } from '../config/database.js';
import { EMERGENCY_STATUS, ERROR_CODES, ROLES } from '../constants/index.js';
import { AppError } from '../utils/AppError.js';

function buildDateWhere(from, to) {
  if (!from && !to) return undefined;
  return {
    ...(from ? { gte: new Date(from) } : {}),
    ...(to ? { lte: new Date(to) } : {}),
  };
}

function resolveOrgScope(user) {
  if (user.role === ROLES.ADMINISTRATOR) {
    return null;
  }
  if (!user.organizationId) {
    throw new AppError('Organization membership required for analytics', 403, ERROR_CODES.FORBIDDEN);
  }
  return String(user.organizationId);
}

const SAVED_TIME_STATUSES = new Set([
  EMERGENCY_STATUS.RESERVED,
  EMERGENCY_STATUS.DISPATCHED,
  EMERGENCY_STATUS.DELIVERED,
  EMERGENCY_STATUS.CLOSED,
]);

const ACTIVE_REQUEST_STATUSES = new Set([
  EMERGENCY_STATUS.OPEN,
  EMERGENCY_STATUS.QUOTED,
  EMERGENCY_STATUS.RESERVED,
  EMERGENCY_STATUS.DISPATCHED,
]);

const FULFILLED_REQUEST_STATUSES = new Set([
  EMERGENCY_STATUS.DELIVERED,
  EMERGENCY_STATUS.CLOSED,
]);

export async function getAnalyticsOverview(user, query = {}) {
  const orgId = resolveOrgScope(user);
  const createdAtRange = buildDateWhere(query.from, query.to);

  const inventoryWhere = {
    isActive: true,
    ...(orgId ? { organizationId: orgId } : {}),
  };

  const emergencyWhere = {
    ...(createdAtRange ? { createdAt: createdAtRange } : {}),
    ...(orgId
      ? {
          OR: [{ requesterOrgId: orgId }, { acceptedSupplierOrgId: orgId }],
        }
      : {}),
  };

  const responseWhere = {
    ...(createdAtRange ? { createdAt: createdAtRange } : {}),
    ...(orgId ? { supplierOrgId: orgId } : {}),
  };

  const [inventories, requests, responses, recentActivity] = await Promise.all([
    prisma.inventory.findMany({
      where: inventoryWhere,
      select: {
        quantity: true,
        reservedQuantity: true,
        lowStockThreshold: true,
        isAvailable: true,
      },
    }),
    prisma.emergencyRequest.findMany({
      where: emergencyWhere,
      select: {
        status: true,
        downtimeCostPerHour: true,
        baselineProcurementHours: true,
        proposedProcurementHours: true,
      },
    }),
    prisma.supplierResponse.findMany({
      where: responseWhere,
      select: {
        createdAt: true,
        emergencyRequest: { select: { createdAt: true } },
      },
    }),
    prisma.emergencyRequest.findMany({
      where: emergencyWhere,
      select: {
        id: true,
        requestCode: true,
        title: true,
        partName: true,
        urgency: true,
        status: true,
        requiredQuantity: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: 'desc' },
      take: 10,
    }),
  ]);

  const invStats = inventories.reduce(
    (acc, item) => {
      const available = Math.max(0, (item.quantity || 0) - (item.reservedQuantity || 0));
      acc.totalInventoryRecords += 1;
      acc.totalUnitsOnHand += item.quantity || 0;
      acc.totalReservedUnits += item.reservedQuantity || 0;
      acc.availableUnits += available;
      if (item.isAvailable && available > 0) acc.availablePartListings += 1;
      if (available <= (item.lowStockThreshold ?? 2)) acc.lowStockCount += 1;
      return acc;
    },
    {
      totalInventoryRecords: 0,
      availablePartListings: 0,
      totalUnitsOnHand: 0,
      totalReservedUnits: 0,
      availableUnits: 0,
      lowStockCount: 0,
    }
  );

  const reqStats = requests.reduce(
    (acc, r) => {
      acc.totalRequests += 1;
      if (ACTIVE_REQUEST_STATUSES.has(r.status)) acc.activeRequests += 1;
      if (FULFILLED_REQUEST_STATUSES.has(r.status)) acc.fulfilledRequests += 1;
      if (r.status === EMERGENCY_STATUS.CANCELLED) acc.cancelledRequests += 1;

      if (SAVED_TIME_STATUSES.has(r.status)) {
        const saved = Math.max(
          0,
          (r.baselineProcurementHours ?? 0) - (r.proposedProcurementHours ?? 0)
        );
        acc.estimatedDowntimeAvoidedHours += saved;
        acc.estimatedFinancialLossAvoided += saved * (r.downtimeCostPerHour ?? 0);
      }
      return acc;
    },
    {
      totalRequests: 0,
      activeRequests: 0,
      fulfilledRequests: 0,
      cancelledRequests: 0,
      estimatedDowntimeAvoidedHours: 0,
      estimatedFinancialLossAvoided: 0,
    }
  );

  const responseMinutesList = responses
    .filter((resp) => resp.emergencyRequest?.createdAt)
    .map((resp) =>
      Math.max(
        0,
        (new Date(resp.createdAt).getTime() - new Date(resp.emergencyRequest.createdAt).getTime()) /
          60000
      )
    );

  const avgResponseMinutes =
    responseMinutesList.length > 0
      ? Number(
          (
            responseMinutesList.reduce((sum, val) => sum + val, 0) / responseMinutesList.length
          ).toFixed(2)
        )
      : null;

  return {
    scope: orgId ? 'organization' : 'platform',
    dateRange: { from: query.from || null, to: query.to || null },
    inventory: invStats,
    emergencyRequests: {
      totalRequests: reqStats.totalRequests,
      activeRequests: reqStats.activeRequests,
      fulfilledRequests: reqStats.fulfilledRequests,
      cancelledRequests: reqStats.cancelledRequests,
      totalSupplierResponses: responses.length,
      averageSupplierResponseMinutes: avgResponseMinutes,
    },
    downtimeEstimates: {
      isEstimate: true,
      estimatedDowntimeAvoidedHours: Number(reqStats.estimatedDowntimeAvoidedHours.toFixed(2)),
      estimatedFinancialLossAvoided: Number(reqStats.estimatedFinancialLossAvoided.toFixed(2)),
      currency: 'INR',
      disclaimer:
        'Estimated metrics derived from request-level downtime cost and baseline procurement assumptions.',
    },
    recentEmergencyActivity: recentActivity.map((r) => ({ ...r, _id: r.id })),
  };
}

export async function getSupplierAnalytics(user, query = {}) {
  const orgId = resolveOrgScope(user);
  const createdAtRange = buildDateWhere(query.from, query.to);

  const supplierWhere = {
    isActive: true,
    ...(orgId ? { organizationId: orgId } : {}),
  };

  const responseWhere = {
    ...(createdAtRange ? { createdAt: createdAtRange } : {}),
    ...(orgId ? { supplierOrgId: orgId } : {}),
  };

  const [suppliers, responses] = await Promise.all([
    prisma.supplierProfile.findMany({
      where: supplierWhere,
      select: {
        organizationId: true,
        displayName: true,
        verificationStatus: true,
        reliabilityScore: true,
        averageDispatchHours: true,
      },
    }),
    prisma.supplierResponse.findMany({
      where: responseWhere,
      select: {
        supplierOrgId: true,
        status: true,
        estimatedDispatchHours: true,
        quotedUnitPrice: true,
      },
    }),
  ]);

  const verificationMap = new Map();
  const profileByOrg = new Map();

  for (const s of suppliers) {
    profileByOrg.set(s.organizationId, s);
    const group = verificationMap.get(s.verificationStatus) || {
      _id: s.verificationStatus,
      count: 0,
      sumReliability: 0,
      sumDispatch: 0,
    };
    group.count += 1;
    group.sumReliability += s.reliabilityScore || 0;
    group.sumDispatch += s.averageDispatchHours || 0;
    verificationMap.set(s.verificationStatus, group);
  }

  const verificationBreakdown = Array.from(verificationMap.values()).map((g) => ({
    _id: g._id,
    count: g.count,
    avgReliabilityScore: g.count ? Number((g.sumReliability / g.count).toFixed(2)) : 0,
    avgDeclaredDispatchHours: g.count ? Number((g.sumDispatch / g.count).toFixed(2)) : 0,
  }));

  const perfMap = new Map();
  for (const r of responses) {
    const cur = perfMap.get(r.supplierOrgId) || {
      supplierOrgId: r.supplierOrgId,
      totalQuotes: 0,
      acceptedQuotes: 0,
      sumDispatchHours: 0,
      sumUnitPrice: 0,
    };
    cur.totalQuotes += 1;
    if (r.status === 'ACCEPTED') cur.acceptedQuotes += 1;
    cur.sumDispatchHours += r.estimatedDispatchHours || 0;
    cur.sumUnitPrice += r.quotedUnitPrice || 0;
    perfMap.set(r.supplierOrgId, cur);
  }

  const supplierPerformance = Array.from(perfMap.values())
    .map((entry) => {
      const profile = profileByOrg.get(entry.supplierOrgId);
      return {
        _id: entry.supplierOrgId,
        supplierOrgId: entry.supplierOrgId,
        displayName: profile?.displayName || null,
        verificationStatus: profile?.verificationStatus || null,
        totalQuotes: entry.totalQuotes,
        acceptedQuotes: entry.acceptedQuotes,
        acceptanceRate:
          entry.totalQuotes > 0
            ? Number(((entry.acceptedQuotes / entry.totalQuotes) * 100).toFixed(2))
            : 0,
        avgQuotedDispatchHours: Number((entry.sumDispatchHours / entry.totalQuotes).toFixed(2)),
        avgQuotedUnitPrice: Number((entry.sumUnitPrice / entry.totalQuotes).toFixed(2)),
      };
    })
    .sort((a, b) => b.acceptedQuotes - a.acceptedQuotes || b.totalQuotes - a.totalQuotes)
    .slice(0, 50);

  return {
    scope: orgId ? 'organization' : 'platform',
    verificationBreakdown,
    supplierPerformance,
  };
}

export async function getInventoryAnalytics(user) {
  const orgId = resolveOrgScope(user);
  const where = {
    isActive: true,
    ...(orgId ? { organizationId: orgId } : {}),
  };

  const staleCutoff = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const rows = await prisma.inventory.findMany({
    where,
    select: {
      category: true,
      condition: true,
      quantity: true,
      reservedQuantity: true,
      lowStockThreshold: true,
      lastStockConfirmedAt: true,
      isSharedResource: true,
    },
  });

  const categoryMap = new Map();
  const conditionMap = new Map();
  const freshnessSummary = {
    totalListings: rows.length,
    staleListings: 0,
    sharedResourceListings: 0,
  };

  for (const row of rows) {
    const available = Math.max(0, (row.quantity || 0) - (row.reservedQuantity || 0));
    const isLow = available <= (row.lowStockThreshold ?? 2);

    const catEntry = categoryMap.get(row.category) || {
      _id: row.category,
      listings: 0,
      totalUnits: 0,
      availableUnits: 0,
      lowStockListings: 0,
    };
    catEntry.listings += 1;
    catEntry.totalUnits += row.quantity || 0;
    catEntry.availableUnits += available;
    if (isLow) catEntry.lowStockListings += 1;
    categoryMap.set(row.category, catEntry);

    const condEntry = conditionMap.get(row.condition) || {
      _id: row.condition,
      listings: 0,
      totalUnits: 0,
    };
    condEntry.listings += 1;
    condEntry.totalUnits += row.quantity || 0;
    conditionMap.set(row.condition, condEntry);

    if (row.lastStockConfirmedAt && new Date(row.lastStockConfirmedAt) < staleCutoff) {
      freshnessSummary.staleListings += 1;
    }
    if (row.isSharedResource) {
      freshnessSummary.sharedResourceListings += 1;
    }
  }

  return {
    scope: orgId ? 'organization' : 'platform',
    byCategory: Array.from(categoryMap.values()).sort((a, b) => b.listings - a.listings),
    byCondition: Array.from(conditionMap.values()),
    freshnessSummary,
  };
}

export async function getDowntimeAnalytics(user, query = {}) {
  const orgId = resolveOrgScope(user);
  const createdAtRange = buildDateWhere(query.from, query.to);

  const requests = await prisma.emergencyRequest.findMany({
    where: {
      ...(createdAtRange ? { createdAt: createdAtRange } : {}),
      status: {
        in: [
          EMERGENCY_STATUS.RESERVED,
          EMERGENCY_STATUS.DISPATCHED,
          EMERGENCY_STATUS.DELIVERED,
          EMERGENCY_STATUS.CLOSED,
        ],
      },
      ...(orgId
        ? {
            OR: [{ requesterOrgId: orgId }, { acceptedSupplierOrgId: orgId }],
          }
        : {}),
    },
    select: {
      urgency: true,
      downtimeCostPerHour: true,
      baselineProcurementHours: true,
      proposedProcurementHours: true,
    },
  });

  const urgencyMap = new Map();
  let totalRequestCount = 0;
  let totalTimeSaved = 0;
  let totalFinancialLossAvoided = 0;

  for (const r of requests) {
    const timeSaved = Math.max(
      0,
      (r.baselineProcurementHours ?? 0) - (r.proposedProcurementHours ?? 0)
    );
    const lossAvoided = timeSaved * (r.downtimeCostPerHour ?? 0);

    totalRequestCount += 1;
    totalTimeSaved += timeSaved;
    totalFinancialLossAvoided += lossAvoided;

    const bucket = urgencyMap.get(r.urgency) || {
      _id: r.urgency,
      requestCount: 0,
      estimatedTimeSavedHours: 0,
      estimatedFinancialLossAvoided: 0,
    };
    bucket.requestCount += 1;
    bucket.estimatedTimeSavedHours += timeSaved;
    bucket.estimatedFinancialLossAvoided += lossAvoided;
    urgencyMap.set(r.urgency, bucket);
  }

  return {
    scope: orgId ? 'organization' : 'platform',
    isEstimate: true,
    currency: 'INR',
    totals: {
      requestCount: totalRequestCount,
      estimatedTimeSavedHours: Number(totalTimeSaved.toFixed(2)),
      estimatedFinancialLossAvoided: Number(totalFinancialLossAvoided.toFixed(2)),
    },
    byUrgency: Array.from(urgencyMap.values()).map((row) => ({
      ...row,
      estimatedTimeSavedHours: Number(row.estimatedTimeSavedHours.toFixed(2)),
      estimatedFinancialLossAvoided: Number(row.estimatedFinancialLossAvoided.toFixed(2)),
    })),
    disclaimer:
      'All downtime savings figures are estimates calculated from user-provided baseline procurement hours and downtime hourly rates.',
  };
}
