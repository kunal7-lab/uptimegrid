export function calculateDowntimeImpact(input) {
  const hourlyDowntimeCost = Number(input.hourlyDowntimeCost);
  const baselineProcurementHours = Number(input.baselineProcurementHours);
  const proposedProcurementHours = Number(input.proposedProcurementHours);
  const elapsedDowntimeHours = Number(input.elapsedDowntimeHours ?? 0);
  const estimatedRepairHours = Number(input.estimatedRepairHours ?? 0);

  const estimatedTimeSavedHours = Number(
    Math.max(0, baselineProcurementHours - proposedProcurementHours).toFixed(2)
  );
  const estimatedFinancialLossAvoided = Number(
    (estimatedTimeSavedHours * hourlyDowntimeCost).toFixed(2)
  );
  const currentEstimatedDowntimeCost = Number(
    (elapsedDowntimeHours * hourlyDowntimeCost).toFixed(2)
  );

  const projectedBaselineTotalHours = Number(
    (elapsedDowntimeHours + baselineProcurementHours + estimatedRepairHours).toFixed(2)
  );
  const projectedProposedTotalHours = Number(
    (elapsedDowntimeHours + proposedProcurementHours + estimatedRepairHours).toFixed(2)
  );

  const projectedBaselineTotalCost = Number(
    (projectedBaselineTotalHours * hourlyDowntimeCost).toFixed(2)
  );
  const projectedProposedTotalCost = Number(
    (projectedProposedTotalHours * hourlyDowntimeCost).toFixed(2)
  );

  return {
    currency: input.currency || 'INR',
    isEstimate: true,
    inputs: {
      hourlyDowntimeCost,
      baselineProcurementHours,
      proposedProcurementHours,
      elapsedDowntimeHours,
      estimatedRepairHours,
    },
    metrics: {
      estimatedTimeSavedHours,
      estimatedFinancialLossAvoided,
      currentEstimatedDowntimeCost,
      projectedBaselineTotalHours,
      projectedProposedTotalHours,
      projectedBaselineTotalCost,
      projectedProposedTotalCost,
    },
    units: {
      time: 'hours',
      costRate: `${input.currency || 'INR'}/hour`,
      monetary: input.currency || 'INR',
    },
    formulas: {
      estimatedTimeSaved: 'max(0, baselineProcurementHours - proposedProcurementHours)',
      estimatedFinancialLossAvoided: 'estimatedTimeSavedHours * hourlyDowntimeCost',
      currentEstimatedDowntimeCost: 'elapsedDowntimeHours * hourlyDowntimeCost',
    },
    disclaimer:
      'Estimated values computed from user-provided downtime rates and procurement duration assumptions; not actual measured financial savings.',
  };
}
