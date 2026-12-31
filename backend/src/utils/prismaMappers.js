export function toGeoPoint(longitude, latitude) {
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) {
    return null;
  }
  return {
    type: 'Point',
    coordinates: [Number(longitude), Number(latitude)],
  };
}

export function normalizeJsonArray(value) {
  return Array.isArray(value) ? value : [];
}

export function normalizeJsonObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

export function toOrganizationDto(org) {
  if (!org) return null;
  return {
    ...org,
    _id: org.id,
    createdBy: org.createdById ?? null,
    address: normalizeJsonObject(org.address),
    location: toGeoPoint(org.longitude, org.latitude),
  };
}

export function toUserDto(user) {
  if (!user) return null;
  const { passwordHash: _pw, organization, fcmTokens: _fcm, ...rest } = user;
  return {
    ...rest,
    _id: rest.id,
    organizationId: organization ? toOrganizationDto(organization) : (rest.organizationId ?? null),
  };
}

export function toSupplierDto(supplier) {
  if (!supplier) return null;
  const { organization, ...rest } = supplier;
  return {
    ...rest,
    _id: rest.id,
    verifiedBy: rest.verifiedById ?? null,
    address: normalizeJsonObject(rest.address),
    operatingHours: normalizeJsonObject(rest.operatingHours),
    images: normalizeJsonArray(rest.images),
    location: toGeoPoint(rest.longitude, rest.latitude),
    organizationId: organization ? toOrganizationDto(organization) : rest.organizationId,
  };
}

export function toSparePartDto(part) {
  if (!part) return null;
  return {
    ...part,
    _id: part.id,
    createdBy: part.createdById ?? null,
    technicalSpecs: normalizeJsonObject(part.technicalSpecs),
    images: normalizeJsonArray(part.images),
  };
}

export function toInventoryDto(inv) {
  if (!inv) return null;
  const { supplier, sparePart, organization, ...rest } = inv;
  const quantity = Number(rest.quantity || 0);
  const reservedQuantity = Number(rest.reservedQuantity || 0);
  const availableQuantity = Math.max(0, quantity - reservedQuantity);
  const isLowStock = availableQuantity <= (rest.lowStockThreshold ?? 2);

  const ownImages = normalizeJsonArray(rest.images);
  const partImages = normalizeJsonArray(sparePart?.images);

  return {
    ...rest,
    _id: rest.id,
    updatedBy: rest.updatedById ?? null,
    technicalSpecs: normalizeJsonObject(rest.technicalSpecs),
    address: rest.address ? normalizeJsonObject(rest.address) : null,
    sharingConditions: rest.sharingConditions ? normalizeJsonObject(rest.sharingConditions) : undefined,
    images: ownImages.length > 0 ? ownImages : partImages,
    warehouseLocation: toGeoPoint(rest.longitude, rest.latitude),
    availableQuantity,
    isLowStock,
    ...(supplier !== undefined ? { supplierId: supplier ? toSupplierDto(supplier) : rest.supplierId } : {}),
    ...(sparePart ? { sparePart } : {}),
    ...(organization ? { organization } : {}),
  };
}

export function toSupplierResponseDto(resp) {
  if (!resp) return null;
  const { supplier, ...rest } = resp;
  return {
    ...rest,
    _id: rest.id,
    respondedBy: rest.respondedById,
    supplierId: supplier ? toSupplierDto(supplier) : (rest.supplierId ?? null),
  };
}

export function toReservationDto(rsv) {
  if (!rsv) return null;
  const { inventory, ...rest } = rsv;
  return {
    ...rest,
    _id: rest.id,
    createdBy: rest.createdById,
    inventoryId: inventory ? toInventoryDto(inventory) : rest.inventoryId,
  };
}

export function toEmergencyRequestDto(reqDoc) {
  if (!reqDoc) return null;
  const { requesterOrg, acceptedResponse, activeReservation, ...rest } = reqDoc;
  return {
    ...rest,
    _id: rest.id,
    createdBy: rest.createdById,
    technicalSpecs: normalizeJsonObject(rest.technicalSpecs),
    address: rest.address ? normalizeJsonObject(rest.address) : null,
    dispatchDetails: rest.dispatchDetails ? normalizeJsonObject(rest.dispatchDetails) : undefined,
    statusHistory: normalizeJsonArray(rest.statusHistory),
    images: normalizeJsonArray(rest.images),
    factoryLocation: toGeoPoint(rest.longitude, rest.latitude),
    requesterOrgId: requesterOrg ? toOrganizationDto(requesterOrg) : rest.requesterOrgId,
    acceptedResponseId: acceptedResponse
      ? toSupplierResponseDto(acceptedResponse)
      : (rest.acceptedResponseId ?? null),
    activeReservationId: activeReservation
      ? toReservationDto(activeReservation)
      : (rest.activeReservationId ?? null),
  };
}

export function toResourceTransferDto(tr) {
  if (!tr) return null;
  return {
    ...tr,
    _id: tr.id,
    requestedBy: tr.requestedById,
    approvedBy: tr.approvedById ?? null,
  };
}

export function toNotificationDto(notification) {
  if (!notification) return null;
  return {
    ...notification,
    _id: notification.id,
    payload: normalizeJsonObject(notification.payload),
  };
}

export function toAuditLogDto(log) {
  if (!log) return null;
  return {
    ...log,
    _id: log.id,
    metadata: normalizeJsonObject(log.metadata),
  };
}
