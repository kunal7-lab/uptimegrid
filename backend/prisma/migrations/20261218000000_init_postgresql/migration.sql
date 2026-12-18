-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('MAINTENANCE_ENGINEER', 'SUPPLIER', 'WAREHOUSE_MANAGER', 'ADMINISTRATOR');

-- CreateEnum
CREATE TYPE "AuthProvider" AS ENUM ('LOCAL', 'GOOGLE', 'BOTH');

-- CreateEnum
CREATE TYPE "OrgType" AS ENUM ('FACTORY', 'SUPPLIER', 'WAREHOUSE', 'HYBRID');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'VERIFIED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "PartCondition" AS ENUM ('NEW', 'REFURBISHED', 'SURPLUS_UNUSED', 'TESTED_USED');

-- CreateEnum
CREATE TYPE "InventorySourceType" AS ENUM ('SUPPLIER_STOCK', 'SHARED_RESOURCE');

-- CreateEnum
CREATE TYPE "UrgencyLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "EmergencyStatus" AS ENUM ('OPEN', 'QUOTED', 'RESERVED', 'DISPATCHED', 'DELIVERED', 'CLOSED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "SupplierResponseStatus" AS ENUM ('SUBMITTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('ACTIVE', 'FULFILLED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "ResourceTransferStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'RESERVED', 'DISPATCHED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('EMERGENCY_REQUEST_CREATED', 'SUPPLIER_RESPONSE_SUBMITTED', 'QUOTATION_ACCEPTED', 'RESERVATION_CREATED', 'RESERVATION_CANCELLED', 'RESERVATION_FULFILLED', 'STOCK_CONFIRMED', 'DISPATCH_UPDATED', 'REQUEST_STATUS_CHANGED', 'RESOURCE_TRANSFER_REQUESTED', 'RESOURCE_TRANSFER_UPDATED');

-- CreateEnum
CREATE TYPE "AuditStatus" AS ENUM ('SUCCESS', 'FAILURE');

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "type" "OrgType" NOT NULL,
    "industrySector" TEXT NOT NULL DEFAULT 'General Manufacturing',
    "registrationNumber" TEXT,
    "contactEmail" TEXT NOT NULL,
    "contactPhone" TEXT NOT NULL,
    "address" JSONB NOT NULL,
    "addressCity" TEXT NOT NULL DEFAULT '',
    "addressIndustrialZone" TEXT,
    "longitude" DOUBLE PRECISION NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "googleId" TEXT,
    "authProvider" "AuthProvider" NOT NULL DEFAULT 'LOCAL',
    "role" "Role" NOT NULL,
    "organizationId" TEXT,
    "phone" TEXT,
    "jobTitle" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserFcmToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'web',
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserFcmToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "tokenFamily" TEXT NOT NULL,
    "userAgent" TEXT,
    "ipAddress" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "revokedReason" TEXT,
    "replacedByTokenHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RefreshSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierProfile" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "description" TEXT,
    "contactName" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "contactPhone" TEXT NOT NULL,
    "emergencyPhone" TEXT,
    "address" JSONB NOT NULL,
    "addressCity" TEXT NOT NULL DEFAULT '',
    "addressIndustrialZone" TEXT,
    "longitude" DOUBLE PRECISION NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "verifiedAt" TIMESTAMP(3),
    "verifiedById" TEXT,
    "operatingHours" JSONB NOT NULL DEFAULT '{"weekdays":"08:00-20:00","saturday":"09:00-18:00","sunday":"Emergency only","timezone":"Asia/Kolkata","is24x7Emergency":false}',
    "supportedManufacturers" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "availableCategories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "serviceAreas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "maxDispatchRadiusKm" DOUBLE PRECISION NOT NULL DEFAULT 150,
    "averageDispatchHours" DOUBLE PRECISION NOT NULL DEFAULT 3,
    "reliabilityScore" DOUBLE PRECISION NOT NULL DEFAULT 75,
    "images" JSONB NOT NULL DEFAULT '[]',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SparePart" (
    "id" TEXT NOT NULL,
    "partName" TEXT NOT NULL,
    "partNumber" TEXT NOT NULL,
    "normalizedPartNumber" TEXT NOT NULL,
    "manufacturer" TEXT NOT NULL,
    "normalizedManufacturer" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "machineModels" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "technicalSpecs" JSONB NOT NULL DEFAULT '{}',
    "alternativePartNumbers" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "unitOfMeasure" TEXT NOT NULL DEFAULT 'UNIT',
    "description" TEXT,
    "images" JSONB NOT NULL DEFAULT '[]',
    "organizationId" TEXT,
    "createdById" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SparePart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inventory" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "supplierId" TEXT,
    "sparePartId" TEXT NOT NULL,
    "sourceType" "InventorySourceType" NOT NULL DEFAULT 'SUPPLIER_STOCK',
    "partName" TEXT NOT NULL,
    "partNumber" TEXT NOT NULL,
    "normalizedPartNumber" TEXT NOT NULL,
    "manufacturer" TEXT NOT NULL,
    "normalizedManufacturer" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "machineModels" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "technicalSpecs" JSONB NOT NULL DEFAULT '{}',
    "quantity" INTEGER NOT NULL,
    "reservedQuantity" INTEGER NOT NULL DEFAULT 0,
    "lowStockThreshold" INTEGER NOT NULL DEFAULT 2,
    "unitPrice" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "warehouseName" TEXT NOT NULL DEFAULT 'Primary Warehouse',
    "longitude" DOUBLE PRECISION NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "address" JSONB,
    "condition" "PartCondition" NOT NULL DEFAULT 'NEW',
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastStockConfirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "stockConfirmationCount" INTEGER NOT NULL DEFAULT 1,
    "estimatedDispatchHours" DOUBLE PRECISION NOT NULL DEFAULT 3,
    "isSharedResource" BOOLEAN NOT NULL DEFAULT false,
    "sharingConditions" JSONB,
    "images" JSONB NOT NULL DEFAULT '[]',
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Inventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmergencyRequest" (
    "id" TEXT NOT NULL,
    "requestCode" TEXT NOT NULL,
    "requesterOrgId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "machineModel" TEXT,
    "partName" TEXT NOT NULL,
    "partNumber" TEXT,
    "normalizedPartNumber" TEXT,
    "manufacturer" TEXT,
    "category" TEXT,
    "technicalSpecs" JSONB NOT NULL DEFAULT '{}',
    "requiredQuantity" INTEGER NOT NULL,
    "urgency" "UrgencyLevel" NOT NULL DEFAULT 'HIGH',
    "deliveryDeadline" TIMESTAMP(3) NOT NULL,
    "maxDeliveryHours" DOUBLE PRECISION NOT NULL DEFAULT 6,
    "longitude" DOUBLE PRECISION NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "address" JSONB,
    "downtimeCostPerHour" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "baselineProcurementHours" DOUBLE PRECISION NOT NULL DEFAULT 24,
    "proposedProcurementHours" DOUBLE PRECISION NOT NULL DEFAULT 4,
    "elapsedDowntimeHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "estimatedRepairHours" DOUBLE PRECISION NOT NULL DEFAULT 2,
    "status" "EmergencyStatus" NOT NULL DEFAULT 'OPEN',
    "acceptedResponseId" TEXT,
    "acceptedSupplierOrgId" TEXT,
    "activeReservationId" TEXT,
    "notifiedSupplierOrgIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "dispatchDetails" JSONB,
    "statusHistory" JSONB NOT NULL DEFAULT '[]',
    "images" JSONB NOT NULL DEFAULT '[]',
    "idempotencyKey" TEXT,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmergencyRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierResponse" (
    "id" TEXT NOT NULL,
    "emergencyRequestId" TEXT NOT NULL,
    "supplierOrgId" TEXT NOT NULL,
    "supplierId" TEXT,
    "inventoryId" TEXT,
    "respondedById" TEXT NOT NULL,
    "quotedUnitPrice" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "availableQuantity" INTEGER NOT NULL,
    "confirmedInStock" BOOLEAN NOT NULL DEFAULT true,
    "estimatedDispatchHours" DOUBLE PRECISION NOT NULL,
    "notes" TEXT,
    "status" "SupplierResponseStatus" NOT NULL DEFAULT 'SUBMITTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierResponse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reservation" (
    "id" TEXT NOT NULL,
    "reservationCode" TEXT NOT NULL,
    "inventoryId" TEXT NOT NULL,
    "supplierOrgId" TEXT NOT NULL,
    "requesterOrgId" TEXT NOT NULL,
    "emergencyRequestId" TEXT,
    "supplierResponseId" TEXT,
    "resourceTransferId" TEXT,
    "createdById" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DOUBLE PRECISION NOT NULL,
    "totalAmount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "ReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "fulfilledAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancellationReason" TEXT,
    "notes" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResourceTransfer" (
    "id" TEXT NOT NULL,
    "transferCode" TEXT NOT NULL,
    "inventoryId" TEXT NOT NULL,
    "ownerOrgId" TEXT NOT NULL,
    "requesterOrgId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "approvedById" TEXT,
    "reservationId" TEXT,
    "quantity" INTEGER NOT NULL,
    "purpose" TEXT NOT NULL,
    "expectedReturnDate" TIMESTAMP(3),
    "status" "ResourceTransferStatus" NOT NULL DEFAULT 'PENDING',
    "decisionNotes" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResourceTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "recipientOrgId" TEXT NOT NULL,
    "recipientUserId" TEXT,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "resourceType" TEXT,
    "resourceId" TEXT,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorUserId" TEXT,
    "actorRole" TEXT,
    "organizationId" TEXT,
    "action" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" TEXT,
    "status" "AuditStatus" NOT NULL DEFAULT 'SUCCESS',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "ipAddress" TEXT,
    "requestId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization"("slug");

-- CreateIndex
CREATE INDEX "Organization_type_verificationStatus_isActive_idx" ON "Organization"("type", "verificationStatus", "isActive");

-- CreateIndex
CREATE INDEX "Organization_addressCity_addressIndustrialZone_idx" ON "Organization"("addressCity", "addressIndustrialZone");

-- CreateIndex
CREATE INDEX "Organization_latitude_longitude_idx" ON "Organization"("latitude", "longitude");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_googleId_key" ON "User"("googleId");

-- CreateIndex
CREATE INDEX "User_organizationId_role_idx" ON "User"("organizationId", "role");

-- CreateIndex
CREATE INDEX "UserFcmToken_token_idx" ON "UserFcmToken"("token");

-- CreateIndex
CREATE UNIQUE INDEX "UserFcmToken_userId_token_key" ON "UserFcmToken"("userId", "token");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshSession_tokenHash_key" ON "RefreshSession"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshSession_tokenFamily_idx" ON "RefreshSession"("tokenFamily");

-- CreateIndex
CREATE INDEX "RefreshSession_expiresAt_idx" ON "RefreshSession"("expiresAt");

-- CreateIndex
CREATE INDEX "RefreshSession_userId_revokedAt_idx" ON "RefreshSession"("userId", "revokedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierProfile_organizationId_key" ON "SupplierProfile"("organizationId");

-- CreateIndex
CREATE INDEX "SupplierProfile_verificationStatus_isActive_idx" ON "SupplierProfile"("verificationStatus", "isActive");

-- CreateIndex
CREATE INDEX "SupplierProfile_addressCity_addressIndustrialZone_idx" ON "SupplierProfile"("addressCity", "addressIndustrialZone");

-- CreateIndex
CREATE INDEX "SupplierProfile_latitude_longitude_idx" ON "SupplierProfile"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "SparePart_category_normalizedManufacturer_idx" ON "SparePart"("category", "normalizedManufacturer");

-- CreateIndex
CREATE INDEX "SparePart_isActive_updatedAt_idx" ON "SparePart"("isActive", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SparePart_normalizedPartNumber_normalizedManufacturer_key" ON "SparePart"("normalizedPartNumber", "normalizedManufacturer");

-- CreateIndex
CREATE INDEX "Inventory_normalizedPartNumber_isActive_isAvailable_idx" ON "Inventory"("normalizedPartNumber", "isActive", "isAvailable");

-- CreateIndex
CREATE INDEX "Inventory_normalizedManufacturer_category_isActive_idx" ON "Inventory"("normalizedManufacturer", "category", "isActive");

-- CreateIndex
CREATE INDEX "Inventory_isSharedResource_isActive_isAvailable_idx" ON "Inventory"("isSharedResource", "isActive", "isAvailable");

-- CreateIndex
CREATE INDEX "Inventory_organizationId_updatedAt_idx" ON "Inventory"("organizationId", "updatedAt");

-- CreateIndex
CREATE INDEX "Inventory_latitude_longitude_idx" ON "Inventory"("latitude", "longitude");

-- CreateIndex
CREATE UNIQUE INDEX "Inventory_organizationId_sparePartId_condition_isSharedReso_key" ON "Inventory"("organizationId", "sparePartId", "condition", "isSharedResource");

-- CreateIndex
CREATE UNIQUE INDEX "EmergencyRequest_requestCode_key" ON "EmergencyRequest"("requestCode");

-- CreateIndex
CREATE UNIQUE INDEX "EmergencyRequest_acceptedResponseId_key" ON "EmergencyRequest"("acceptedResponseId");

-- CreateIndex
CREATE UNIQUE INDEX "EmergencyRequest_activeReservationId_key" ON "EmergencyRequest"("activeReservationId");

-- CreateIndex
CREATE INDEX "EmergencyRequest_requesterOrgId_status_createdAt_idx" ON "EmergencyRequest"("requesterOrgId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "EmergencyRequest_acceptedSupplierOrgId_status_idx" ON "EmergencyRequest"("acceptedSupplierOrgId", "status");

-- CreateIndex
CREATE INDEX "EmergencyRequest_status_createdAt_idx" ON "EmergencyRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "EmergencyRequest_normalizedPartNumber_idx" ON "EmergencyRequest"("normalizedPartNumber");

-- CreateIndex
CREATE UNIQUE INDEX "EmergencyRequest_requesterOrgId_idempotencyKey_key" ON "EmergencyRequest"("requesterOrgId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "SupplierResponse_status_idx" ON "SupplierResponse"("status");

-- CreateIndex
CREATE INDEX "SupplierResponse_supplierOrgId_idx" ON "SupplierResponse"("supplierOrgId");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierResponse_emergencyRequestId_supplierOrgId_key" ON "SupplierResponse"("emergencyRequestId", "supplierOrgId");

-- CreateIndex
CREATE UNIQUE INDEX "Reservation_reservationCode_key" ON "Reservation"("reservationCode");

-- CreateIndex
CREATE INDEX "Reservation_requesterOrgId_status_createdAt_idx" ON "Reservation"("requesterOrgId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Reservation_supplierOrgId_status_createdAt_idx" ON "Reservation"("supplierOrgId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Reservation_status_expiresAt_idx" ON "Reservation"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "Reservation_inventoryId_idx" ON "Reservation"("inventoryId");

-- CreateIndex
CREATE UNIQUE INDEX "Reservation_requesterOrgId_idempotencyKey_key" ON "Reservation"("requesterOrgId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "ResourceTransfer_transferCode_key" ON "ResourceTransfer"("transferCode");

-- CreateIndex
CREATE UNIQUE INDEX "ResourceTransfer_reservationId_key" ON "ResourceTransfer"("reservationId");

-- CreateIndex
CREATE INDEX "ResourceTransfer_inventoryId_idx" ON "ResourceTransfer"("inventoryId");

-- CreateIndex
CREATE INDEX "ResourceTransfer_ownerOrgId_idx" ON "ResourceTransfer"("ownerOrgId");

-- CreateIndex
CREATE INDEX "ResourceTransfer_status_idx" ON "ResourceTransfer"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ResourceTransfer_requesterOrgId_idempotencyKey_key" ON "ResourceTransfer"("requesterOrgId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "Notification_recipientOrgId_isRead_createdAt_idx" ON "Notification"("recipientOrgId", "isRead", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_recipientUserId_isRead_createdAt_idx" ON "Notification"("recipientUserId", "isRead", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_organizationId_createdAt_idx" ON "AuditLog"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_actorUserId_createdAt_idx" ON "AuditLog"("actorUserId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserFcmToken" ADD CONSTRAINT "UserFcmToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefreshSession" ADD CONSTRAINT "RefreshSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierProfile" ADD CONSTRAINT "SupplierProfile_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SparePart" ADD CONSTRAINT "SparePart_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SparePart" ADD CONSTRAINT "SparePart_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inventory" ADD CONSTRAINT "Inventory_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inventory" ADD CONSTRAINT "Inventory_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "SupplierProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inventory" ADD CONSTRAINT "Inventory_sparePartId_fkey" FOREIGN KEY ("sparePartId") REFERENCES "SparePart"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmergencyRequest" ADD CONSTRAINT "EmergencyRequest_requesterOrgId_fkey" FOREIGN KEY ("requesterOrgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmergencyRequest" ADD CONSTRAINT "EmergencyRequest_acceptedSupplierOrgId_fkey" FOREIGN KEY ("acceptedSupplierOrgId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmergencyRequest" ADD CONSTRAINT "EmergencyRequest_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmergencyRequest" ADD CONSTRAINT "EmergencyRequest_acceptedResponseId_fkey" FOREIGN KEY ("acceptedResponseId") REFERENCES "SupplierResponse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmergencyRequest" ADD CONSTRAINT "EmergencyRequest_activeReservationId_fkey" FOREIGN KEY ("activeReservationId") REFERENCES "Reservation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierResponse" ADD CONSTRAINT "SupplierResponse_emergencyRequestId_fkey" FOREIGN KEY ("emergencyRequestId") REFERENCES "EmergencyRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierResponse" ADD CONSTRAINT "SupplierResponse_supplierOrgId_fkey" FOREIGN KEY ("supplierOrgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierResponse" ADD CONSTRAINT "SupplierResponse_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "SupplierProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierResponse" ADD CONSTRAINT "SupplierResponse_inventoryId_fkey" FOREIGN KEY ("inventoryId") REFERENCES "Inventory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierResponse" ADD CONSTRAINT "SupplierResponse_respondedById_fkey" FOREIGN KEY ("respondedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_inventoryId_fkey" FOREIGN KEY ("inventoryId") REFERENCES "Inventory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_supplierOrgId_fkey" FOREIGN KEY ("supplierOrgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_requesterOrgId_fkey" FOREIGN KEY ("requesterOrgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_emergencyRequestId_fkey" FOREIGN KEY ("emergencyRequestId") REFERENCES "EmergencyRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_supplierResponseId_fkey" FOREIGN KEY ("supplierResponseId") REFERENCES "SupplierResponse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceTransfer" ADD CONSTRAINT "ResourceTransfer_inventoryId_fkey" FOREIGN KEY ("inventoryId") REFERENCES "Inventory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceTransfer" ADD CONSTRAINT "ResourceTransfer_ownerOrgId_fkey" FOREIGN KEY ("ownerOrgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceTransfer" ADD CONSTRAINT "ResourceTransfer_requesterOrgId_fkey" FOREIGN KEY ("requesterOrgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceTransfer" ADD CONSTRAINT "ResourceTransfer_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceTransfer" ADD CONSTRAINT "ResourceTransfer_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceTransfer" ADD CONSTRAINT "ResourceTransfer_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipientOrgId_fkey" FOREIGN KEY ("recipientOrgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Database-level stock & quantity invariants
ALTER TABLE "Inventory" ADD CONSTRAINT "chk_inventory_quantity_nonneg" CHECK ("quantity" >= 0);
ALTER TABLE "Inventory" ADD CONSTRAINT "chk_inventory_reserved_nonneg" CHECK ("reservedQuantity" >= 0);
ALTER TABLE "Inventory" ADD CONSTRAINT "chk_inventory_reserved_lte_qty" CHECK ("reservedQuantity" <= "quantity");
ALTER TABLE "Reservation" ADD CONSTRAINT "chk_reservation_qty_pos" CHECK ("quantity" > 0);
ALTER TABLE "EmergencyRequest" ADD CONSTRAINT "chk_emergency_req_qty_pos" CHECK ("requiredQuantity" > 0);
