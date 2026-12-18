import mongoose from 'mongoose';
import { EMERGENCY_STATUS, ERROR_CODES, ROLES } from '../constants/index.js';
import { EmergencyRequest } from '../models/EmergencyRequest.model.js';
import { Inventory } from '../models/Inventory.model.js';
import { SupplierProfile } from '../models/SupplierProfile.model.js';
import { SupplierResponse } from '../models/SupplierResponse.model.js';
import { AppError } from '../utils/AppError.js';

function buildDateFilter(from, to, field = 'createdAt') {
  if (!from && !to) return {};
  const range = {};
  if (from) range.$gte = new Date(from);
  if (to) range.$lte = new Date(to);
  return { [field]: range };
}

function resolveOrgMatch(user) {
  if (user.role === ROLES.ADMINISTRATOR) {
    return null;
  }
  if (!user.organizationId) {
    throw new AppError('Organization membership required for analytics', 403, ERROR_CODES.FORBIDDEN);
  }
  return new mongoose.Types.ObjectId(user.organizationId);
}

export async function getAnalyticsOverview(user, query = {}) {
  const orgObjectId = resolveOrgMatch(user);
  const dateFilter = buildDateFilter(query.from, query.to);

  const inventoryMatch = {
    isActive: true,
    ...(orgObjectId ? { organizationId: orgObjectId } : {}),
  };

  const emergencyMatch = {
    ...dateFilter,
    ...(orgObjectId
      ? {
          $or: [
            { requesterOrgId: orgObjectId },
            { acceptedSupplierOrgId: orgObjectId },
          ],
        }
      : {}),
  };

  const responseMatch = {
    ...dateFilter,
    ...(orgObjectId ? { supplierOrgId: orgObjectId } : {}),
  };

  const [invAgg, reqAgg, responseAgg, recentActivity] = await Promise.all([
    Inventory.aggregate([
      { $match: inventoryMatch },
      {
        $project: {
          quantity: 1,
          reservedQuantity: 1,
          lowStockThreshold: 1,
          available: { $max: [0, { $subtract: ['$quantity', '$reservedQuantity'] }] },
          isAvailable: 1,
        },
      },
      {
        $group: {
          _id: null,
          totalInventoryRecords: { $sum: 1 },
          totalUnitsOnHand: { $sum: '$quantity' },
          totalReservedUnits: { $sum: '$reservedQuantity' },
          availableUnits: { $sum: '$available' },
          availablePartListings: {
            $sum: {
              $cond: [{ $and: ['$isAvailable', { $gt: ['$available', 0] }] }, 1, 0],
            },
          },
          lowStockCount: {
            $sum: {
              $cond: [{ $lte: ['$available', '$lowStockThreshold'] }, 1, 0],
            },
          },
        },
      },
    ]),
    EmergencyRequest.aggregate([
      { $match: emergencyMatch },
      {
        $project: {
          status: 1,
          downtimeCostPerHour: { $ifNull: ['$downtimeCostPerHour', 0] },
          timeSaved: {
            $cond: [
              {
                $in: [
                  '$status',
                  [
                    EMERGENCY_STATUS.RESERVED,
                    EMERGENCY_STATUS.DISPATCHED,
                    EMERGENCY_STATUS.DELIVERED,
                    EMERGENCY_STATUS.CLOSED,
                  ],
                ],
              },
              {
                $max: [
                  0,
                  {
                    $subtract: [
                      { $ifNull: ['$baselineProcurementHours', 0] },
                      { $ifNull: ['$proposedProcurementHours', 0] },
                    ],
                  },
                ],
              },
              0,
            ],
          },
        },
      },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: 1 },
          activeRequests: {
            $sum: {
              $cond: [
                {
                  $in: [
                    '$status',
                    [
                      EMERGENCY_STATUS.OPEN,
                      EMERGENCY_STATUS.QUOTED,
                      EMERGENCY_STATUS.RESERVED,
                      EMERGENCY_STATUS.DISPATCHED,
                    ],
                  ],
                },
                1,
                0,
              ],
            },
          },
          fulfilledRequests: {
            $sum: {
              $cond: [
                { $in: ['$status', [EMERGENCY_STATUS.DELIVERED, EMERGENCY_STATUS.CLOSED]] },
                1,
                0,
              ],
            },
          },
          cancelledRequests: {
            $sum: {
              $cond: [{ $eq: ['$status', EMERGENCY_STATUS.CANCELLED] }, 1, 0],
            },
          },
          estimatedDowntimeAvoidedHours: { $sum: '$timeSaved' },
          estimatedFinancialLossAvoided: {
            $sum: { $multiply: ['$timeSaved', '$downtimeCostPerHour'] },
          },
        },
      },
    ]),
    SupplierResponse.aggregate([
      { $match: responseMatch },
      {
        $lookup: {
          from: 'emergencyrequests',
          localField: 'emergencyRequestId',
          foreignField: '_id',
          as: 'req',
        },
      },
      { $unwind: { path: '$req', preserveNullAndEmptyArrays: false } },
      {
        $project: {
          responseMinutes: {
            $max: [
              0,
              {
                $divide: [{ $subtract: ['$createdAt', '$req.createdAt'] }, 60000],
              },
            ],
          },
        },
      },
      {
        $group: {
          _id: null,
          averageSupplierResponseMinutes: { $avg: '$responseMinutes' },
          totalResponses: { $sum: 1 },
        },
      },
    ]),
    EmergencyRequest.find(emergencyMatch)
      .select('requestCode title partName urgency status requiredQuantity createdAt updatedAt')
      .sort({ updatedAt: -1 })
      .limit(10)
      .lean(),
  ]);

  const inv = invAgg[0] || {
    totalInventoryRecords: 0,
    totalUnitsOnHand: 0,
    totalReservedUnits: 0,
    availableUnits: 0,
    availablePartListings: 0,
    lowStockCount: 0,
  };
  const reqStats = reqAgg[0] || {
    totalRequests: 0,
    activeRequests: 0,
    fulfilledRequests: 0,
    cancelledRequests: 0,
    estimatedDowntimeAvoidedHours: 0,
    estimatedFinancialLossAvoided: 0,
  };
  const respStats = responseAgg[0] || {
    averageSupplierResponseMinutes: null,
    totalResponses: 0,
  };

  return {
    scope: orgObjectId ? 'organization' : 'platform',
    dateRange: { from: query.from || null, to: query.to || null },
    inventory: {
      totalInventoryRecords: inv.totalInventoryRecords,
      availablePartListings: inv.availablePartListings,
      totalUnitsOnHand: inv.totalUnitsOnHand,
      totalReservedUnits: inv.totalReservedUnits,
      availableUnits: inv.availableUnits,
      lowStockCount: inv.lowStockCount,
    },
    emergencyRequests: {
      totalRequests: reqStats.totalRequests,
      activeRequests: reqStats.activeRequests,
      fulfilledRequests: reqStats.fulfilledRequests,
      cancelledRequests: reqStats.cancelledRequests,
      totalSupplierResponses: respStats.totalResponses,
      averageSupplierResponseMinutes:
        respStats.averageSupplierResponseMinutes !== null
          ? Number(respStats.averageSupplierResponseMinutes.toFixed(2))
          : null,
    },
    downtimeEstimates: {
      isEstimate: true,
      estimatedDowntimeAvoidedHours: Number((reqStats.estimatedDowntimeAvoidedHours || 0).toFixed(2)),
      estimatedFinancialLossAvoided: Number((reqStats.estimatedFinancialLossAvoided || 0).toFixed(2)),
      currency: 'INR',
      disclaimer: 'Estimated metrics derived from request-level downtime cost and baseline procurement assumptions.',
    },
    recentEmergencyActivity: recentActivity,
  };
}

export async function getSupplierAnalytics(user, query = {}) {
  const orgObjectId = resolveOrgMatch(user);
  const dateFilter = buildDateFilter(query.from, query.to);

  const supplierMatch = {
    isActive: true,
    ...(orgObjectId ? { organizationId: orgObjectId } : {}),
  };

  const responseMatch = {
    ...dateFilter,
    ...(orgObjectId ? { supplierOrgId: orgObjectId } : {}),
  };

  const [verificationBreakdown, supplierPerformance] = await Promise.all([
    SupplierProfile.aggregate([
      { $match: supplierMatch },
      {
        $group: {
          _id: '$verificationStatus',
          count: { $sum: 1 },
          avgReliabilityScore: { $avg: '$reliabilityScore' },
          avgDeclaredDispatchHours: { $avg: '$averageDispatchHours' },
        },
      },
    ]),
    SupplierResponse.aggregate([
      { $match: responseMatch },
      {
        $group: {
          _id: '$supplierOrgId',
          totalQuotes: { $sum: 1 },
          acceptedQuotes: {
            $sum: { $cond: [{ $eq: ['$status', 'ACCEPTED'] }, 1, 0] },
          },
          avgQuotedDispatchHours: { $avg: '$estimatedDispatchHours' },
          avgQuotedUnitPrice: { $avg: '$quotedUnitPrice' },
        },
      },
      {
        $lookup: {
          from: 'supplierprofiles',
          localField: '_id',
          foreignField: 'organizationId',
          as: 'profile',
        },
      },
      {
        $project: {
          supplierOrgId: '$_id',
          displayName: { $arrayElemAt: ['$profile.displayName', 0] },
          verificationStatus: { $arrayElemAt: ['$profile.verificationStatus', 0] },
          totalQuotes: 1,
          acceptedQuotes: 1,
          acceptanceRate: {
            $cond: [
              { $gt: ['$totalQuotes', 0] },
              { $round: [{ $multiply: [{ $divide: ['$acceptedQuotes', '$totalQuotes'] }, 100] }, 2] },
              0,
            ],
          },
          avgQuotedDispatchHours: { $round: ['$avgQuotedDispatchHours', 2] },
          avgQuotedUnitPrice: { $round: ['$avgQuotedUnitPrice', 2] },
        },
      },
      { $sort: { acceptedQuotes: -1, totalQuotes: -1 } },
      { $limit: 50 },
    ]),
  ]);

  return {
    scope: orgObjectId ? 'organization' : 'platform',
    verificationBreakdown,
    supplierPerformance,
  };
}

export async function getInventoryAnalytics(user) {
  const orgObjectId = resolveOrgMatch(user);
  const match = {
    isActive: true,
    ...(orgObjectId ? { organizationId: orgObjectId } : {}),
  };

  const staleCutoff = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

  const [byCategory, byCondition, freshness] = await Promise.all([
    Inventory.aggregate([
      { $match: match },
      {
        $project: {
          category: 1,
          quantity: 1,
          reservedQuantity: 1,
          available: { $max: [0, { $subtract: ['$quantity', '$reservedQuantity'] }] },
          lowStockThreshold: 1,
        },
      },
      {
        $group: {
          _id: '$category',
          listings: { $sum: 1 },
          totalUnits: { $sum: '$quantity' },
          availableUnits: { $sum: '$available' },
          lowStockListings: {
            $sum: { $cond: [{ $lte: ['$available', '$lowStockThreshold'] }, 1, 0] },
          },
        },
      },
      { $sort: { listings: -1 } },
    ]),
    Inventory.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$condition',
          listings: { $sum: 1 },
          totalUnits: { $sum: '$quantity' },
        },
      },
    ]),
    Inventory.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalListings: { $sum: 1 },
          staleListings: {
            $sum: { $cond: [{ $lt: ['$lastStockConfirmedAt', staleCutoff] }, 1, 0] },
          },
          sharedResourceListings: {
            $sum: { $cond: ['$isSharedResource', 1, 0] },
          },
        },
      },
    ]),
  ]);

  return {
    scope: orgObjectId ? 'organization' : 'platform',
    byCategory,
    byCondition,
    freshnessSummary: freshness[0] || {
      totalListings: 0,
      staleListings: 0,
      sharedResourceListings: 0,
    },
  };
}

export async function getDowntimeAnalytics(user, query = {}) {
  const orgObjectId = resolveOrgMatch(user);
  const dateFilter = buildDateFilter(query.from, query.to);

  const match = {
    ...dateFilter,
    status: {
      $in: [
        EMERGENCY_STATUS.RESERVED,
        EMERGENCY_STATUS.DISPATCHED,
        EMERGENCY_STATUS.DELIVERED,
        EMERGENCY_STATUS.CLOSED,
      ],
    },
    ...(orgObjectId
      ? {
          $or: [
            { requesterOrgId: orgObjectId },
            { acceptedSupplierOrgId: orgObjectId },
          ],
        }
      : {}),
  };

  const rows = await EmergencyRequest.aggregate([
    { $match: match },
    {
      $project: {
        urgency: 1,
        downtimeCostPerHour: { $ifNull: ['$downtimeCostPerHour', 0] },
        timeSaved: {
          $max: [
            0,
            {
              $subtract: [
                { $ifNull: ['$baselineProcurementHours', 0] },
                { $ifNull: ['$proposedProcurementHours', 0] },
              ],
            },
          ],
        },
      },
    },
    {
      $group: {
        _id: '$urgency',
        requestCount: { $sum: 1 },
        estimatedTimeSavedHours: { $sum: '$timeSaved' },
        estimatedFinancialLossAvoided: {
          $sum: { $multiply: ['$timeSaved', '$downtimeCostPerHour'] },
        },
      },
    },
  ]);

  const totals = rows.reduce(
    (acc, row) => ({
      requestCount: acc.requestCount + row.requestCount,
      estimatedTimeSavedHours: acc.estimatedTimeSavedHours + row.estimatedTimeSavedHours,
      estimatedFinancialLossAvoided:
        acc.estimatedFinancialLossAvoided + row.estimatedFinancialLossAvoided,
    }),
    { requestCount: 0, estimatedTimeSavedHours: 0, estimatedFinancialLossAvoided: 0 }
  );

  return {
    scope: orgObjectId ? 'organization' : 'platform',
    isEstimate: true,
    currency: 'INR',
    totals: {
      requestCount: totals.requestCount,
      estimatedTimeSavedHours: Number(totals.estimatedTimeSavedHours.toFixed(2)),
      estimatedFinancialLossAvoided: Number(totals.estimatedFinancialLossAvoided.toFixed(2)),
    },
    byUrgency: rows,
    disclaimer:
      'All downtime savings figures are estimates calculated from user-provided baseline procurement hours and downtime hourly rates.',
  };
}
