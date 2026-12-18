import { env } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import {
  EMERGENCY_STATUS,
  INVENTORY_SOURCE_TYPES,
  ORG_TYPES,
  PART_CONDITIONS,
  RESERVATION_STATUS,
  ROLES,
  URGENCY_LEVELS,
  VERIFICATION_STATUS,
} from '../src/constants/index.js';
import { EmergencyRequest } from '../src/models/EmergencyRequest.model.js';
import { Inventory } from '../src/models/Inventory.model.js';
import { Notification } from '../src/models/Notification.model.js';
import { Organization } from '../src/models/Organization.model.js';
import { Reservation } from '../src/models/Reservation.model.js';
import { SparePart } from '../src/models/SparePart.model.js';
import { SupplierProfile } from '../src/models/SupplierProfile.model.js';
import { SupplierResponse } from '../src/models/SupplierResponse.model.js';
import { User } from '../src/models/User.model.js';
import { logger } from '../src/utils/logger.js';
import { hashPassword } from '../src/utils/password.js';

const DEMO_PASSWORD = 'DemoPassword@2027';

export async function runSeed() {
  if (env.isProduction) {
    throw new Error('Refusing to run development seed script in production environment');
  }

  if (!env.MONGODB_URI) {
    throw new Error('MONGODB_URI must be set before running seed script');
  }

  await connectDatabase(env.MONGODB_URI);

  // Clear previous synthetic demo data cleanly
  await Promise.all([
    Notification.deleteMany({}),
    Reservation.deleteMany({}),
    SupplierResponse.deleteMany({}),
    EmergencyRequest.deleteMany({}),
    Inventory.deleteMany({}),
    SparePart.deleteMany({}),
    SupplierProfile.deleteMany({}),
    Organization.deleteMany({}),
    User.deleteMany({}),
  ]);

  const passwordHash = await hashPassword(DEMO_PASSWORD);

  // 1. Organizations (Synthetic Nagpur / MIDC / MIHAN entities)
  const [hingnaFactory, butiboriPlant, hingnaSupplierOrg, mihanWarehouseOrg, butiboriSupplierOrg] =
    await Organization.create([
      {
        name: 'Vidarbha Precision CNC Works (Synthetic Demo)',
        slug: 'vidarbha-precision-cnc-demo',
        type: ORG_TYPES.FACTORY,
        industrySector: 'Precision Machining & Automotive Components',
        contactEmail: 'maintenance@vidarbha-cnc.demo.uptimegrid.local',
        contactPhone: '+91-0000-100101',
        address: {
          line1: 'Plot E-42, MIDC Hingna Industrial Estate',
          city: 'Nagpur',
          state: 'Maharashtra',
          postalCode: '440016',
          industrialZone: 'MIDC Hingna',
        },
        location: { type: 'Point', coordinates: [78.9942, 21.1165] },
        verificationStatus: VERIFICATION_STATUS.VERIFIED,
      },
      {
        name: 'Orange City Auto Forgings (Synthetic Demo)',
        slug: 'orange-city-autoforgings-demo',
        type: ORG_TYPES.FACTORY,
        industrySector: 'Automotive Forging & Hydraulic Press',
        contactEmail: 'ops@orangecity-forging.demo.uptimegrid.local',
        contactPhone: '+91-0000-100102',
        address: {
          line1: 'Sector B-18, Butibori Industrial Area',
          city: 'Nagpur',
          state: 'Maharashtra',
          postalCode: '441122',
          industrialZone: 'Butibori MIDC',
        },
        location: { type: 'Point', coordinates: [78.9612, 20.9278] },
        verificationStatus: VERIFICATION_STATUS.VERIFIED,
      },
      {
        name: 'Apex Bearings & Motion Depot (Synthetic Demo)',
        slug: 'apex-bearings-depot-demo',
        type: ORG_TYPES.SUPPLIER,
        industrySector: 'Industrial Bearings & Seals Distribution',
        contactEmail: 'dispatch@apex-bearings.demo.uptimegrid.local',
        contactPhone: '+91-0000-200201',
        address: {
          line1: 'Plot J-14, Hingna MIDC',
          city: 'Nagpur',
          state: 'Maharashtra',
          postalCode: '440016',
          industrialZone: 'MIDC Hingna',
        },
        location: { type: 'Point', coordinates: [79.0025, 21.1192] },
        verificationStatus: VERIFICATION_STATUS.VERIFIED,
      },
      {
        name: 'MIHAN Industrial Logistics & Drives Hub (Synthetic Demo)',
        slug: 'mihan-drives-hub-demo',
        type: ORG_TYPES.WAREHOUSE,
        industrySector: 'Motors, Drives & Factory Automation',
        contactEmail: 'hub@mihan-drives.demo.uptimegrid.local',
        contactPhone: '+91-0000-200202',
        address: {
          line1: 'Bay 4, Multi-Modal Logistics Park, MIHAN SEZ',
          city: 'Nagpur',
          state: 'Maharashtra',
          postalCode: '441108',
          industrialZone: 'MIHAN',
        },
        location: { type: 'Point', coordinates: [79.0488, 21.0537] },
        verificationStatus: VERIFICATION_STATUS.VERIFIED,
      },
      {
        name: 'Deccan Hydraulics & Sensors Supply (Synthetic Demo)',
        slug: 'deccan-hydraulics-demo',
        type: ORG_TYPES.SUPPLIER,
        industrySector: 'Hydraulics, Pneumatics & Sensing',
        contactEmail: 'sales@deccan-hydraulics.demo.uptimegrid.local',
        contactPhone: '+91-0000-200203',
        address: {
          line1: 'Plot C-9, Butibori MIDC',
          city: 'Nagpur',
          state: 'Maharashtra',
          postalCode: '441122',
          industrialZone: 'Butibori MIDC',
        },
        location: { type: 'Point', coordinates: [78.9695, 20.935] },
        verificationStatus: VERIFICATION_STATUS.UNVERIFIED,
      },
    ]);

  // 2. Users
  const [adminUser, engineer1, engineer2, supplier1, warehouse1, supplier2] = await User.create([
    {
      name: 'Platform Admin (Demo)',
      email: 'admin@demo.uptimegrid.local',
      passwordHash,
      role: ROLES.ADMINISTRATOR,
      jobTitle: 'Network Operations Administrator',
    },
    {
      name: 'Aarav Deshmukh (Demo Engineer)',
      email: 'engineer@demo.uptimegrid.local',
      passwordHash,
      role: ROLES.MAINTENANCE_ENGINEER,
      organizationId: hingnaFactory._id,
      jobTitle: 'Lead CNC Maintenance Engineer',
    },
    {
      name: 'Priya Kulkarni (Demo Engineer)',
      email: 'forging-eng@demo.uptimegrid.local',
      passwordHash,
      role: ROLES.MAINTENANCE_ENGINEER,
      organizationId: butiboriPlant._id,
      jobTitle: 'Plant Reliability Engineer',
    },
    {
      name: 'Rohan Joshi (Demo Supplier)',
      email: 'supplier@demo.uptimegrid.local',
      passwordHash,
      role: ROLES.SUPPLIER,
      organizationId: hingnaSupplierOrg._id,
      jobTitle: 'Emergency Dispatch Manager',
    },
    {
      name: 'Neha Sharma (Demo Warehouse)',
      email: 'warehouse@demo.uptimegrid.local',
      passwordHash,
      role: ROLES.WAREHOUSE_MANAGER,
      organizationId: mihanWarehouseOrg._id,
      jobTitle: 'MIHAN Depot Supervisor',
    },
    {
      name: 'Vikram Patil (Demo Supplier 2)',
      email: 'hydraulics-supplier@demo.uptimegrid.local',
      passwordHash,
      role: ROLES.SUPPLIER,
      organizationId: butiboriSupplierOrg._id,
      jobTitle: 'Technical Sales Lead',
    },
  ]);

  // 3. Supplier Profiles
  const [spHingna, spMihan, spButibori] = await SupplierProfile.create([
    {
      organizationId: hingnaSupplierOrg._id,
      displayName: 'Apex Bearings & Motion Depot (Synthetic)',
      description: 'Synthetic demo supplier specializing in SKF/FAG spindle and ball bearings in Hingna MIDC.',
      contactName: 'Rohan Joshi',
      contactEmail: 'dispatch@apex-bearings.demo.uptimegrid.local',
      contactPhone: '+91-0000-200201',
      emergencyPhone: '+91-0000-200911',
      address: hingnaSupplierOrg.address,
      location: hingnaSupplierOrg.location,
      verificationStatus: VERIFICATION_STATUS.VERIFIED,
      verifiedAt: new Date(),
      verifiedBy: adminUser._id,
      operatingHours: { is24x7Emergency: true },
      supportedManufacturers: ['SKF', 'FAG', 'NSK', 'TIMKEN'],
      availableCategories: ['BEARINGS', 'SEALS'],
      serviceAreas: ['MIDC Hingna', 'MIHAN', 'Butibori MIDC', 'Kalmeshwar'],
      maxDispatchRadiusKm: 120,
      averageDispatchHours: 1.5,
      reliabilityScore: 94,
    },
    {
      organizationId: mihanWarehouseOrg._id,
      displayName: 'MIHAN Industrial Logistics & Drives Hub (Synthetic)',
      description: 'Synthetic demo regional warehouse for Siemens motors, Mitsubishi servo drives, and bearings.',
      contactName: 'Neha Sharma',
      contactEmail: 'hub@mihan-drives.demo.uptimegrid.local',
      contactPhone: '+91-0000-200202',
      address: mihanWarehouseOrg.address,
      location: mihanWarehouseOrg.location,
      verificationStatus: VERIFICATION_STATUS.VERIFIED,
      verifiedAt: new Date(),
      verifiedBy: adminUser._id,
      operatingHours: { is24x7Emergency: false, weekdays: '07:00-22:00' },
      supportedManufacturers: ['SIEMENS', 'MITSUBISHI', 'SKF', 'ABB'],
      availableCategories: ['MOTORS', 'DRIVES', 'BEARINGS'],
      serviceAreas: ['MIHAN', 'Nagpur', 'Butibori MIDC', 'Wardha'],
      maxDispatchRadiusKm: 200,
      averageDispatchHours: 3,
      reliabilityScore: 89,
    },
    {
      organizationId: butiboriSupplierOrg._id,
      displayName: 'Deccan Hydraulics & Sensors Supply (Synthetic)',
      description: 'Synthetic demo supplier for Bosch Rexroth valves and SICK industrial sensors.',
      contactName: 'Vikram Patil',
      contactEmail: 'sales@deccan-hydraulics.demo.uptimegrid.local',
      contactPhone: '+91-0000-200203',
      address: butiboriSupplierOrg.address,
      location: butiboriSupplierOrg.location,
      verificationStatus: VERIFICATION_STATUS.UNVERIFIED,
      supportedManufacturers: ['BOSCH REXROTH', 'SICK', 'FESTO', 'PARKER'],
      availableCategories: ['HYDRAULICS', 'SENSORS', 'PNEUMATICS'],
      serviceAreas: ['Butibori MIDC', 'Hingna MIDC'],
      maxDispatchRadiusKm: 100,
      averageDispatchHours: 4,
      reliabilityScore: 76,
    },
  ]);

  // 4. Spare Parts Catalog
  const [skf6205, skf6205Open, fag6205Alt, fag7008, siemensMotor, sickSensor, rexrothValve, mitsuDrive] =
    await SparePart.create([
      {
        partName: 'Deep Groove Ball Bearing 6205-2Z',
        partNumber: 'SKF-6205-2Z',
        manufacturer: 'SKF',
        category: 'BEARINGS',
        machineModels: ['CNC Lathe L-300', 'Fanuc VMC-850'],
        technicalSpecs: { boreMm: 25, odMm: 52, widthMm: 15, seal: '2Z' },
        alternativePartNumbers: ['FAG-6205-2ZR', 'NSK-6205ZZ'],
        createdBy: adminUser._id,
      },
      {
        partName: 'Deep Groove Ball Bearing 6205 Open',
        partNumber: 'SKF-6205',
        manufacturer: 'SKF',
        category: 'BEARINGS',
        machineModels: ['CNC Lathe L-300', 'Conveyor Drive C4'],
        technicalSpecs: { boreMm: 25, odMm: 52, widthMm: 15, seal: 'OPEN' },
        createdBy: adminUser._id,
      },
      {
        partName: 'Deep Groove Ball Bearing 6205-2ZR',
        partNumber: 'FAG-6205-2ZR',
        manufacturer: 'FAG',
        category: 'BEARINGS',
        machineModels: ['Fanuc VMC-850'],
        technicalSpecs: { boreMm: 25, odMm: 52, widthMm: 15, seal: '2ZR' },
        alternativePartNumbers: ['SKF-6205-2Z'],
        createdBy: adminUser._id,
      },
      {
        partName: 'Angular Contact Spindle Bearing 7008C',
        partNumber: 'FAG-7008-C-T-P4S',
        manufacturer: 'FAG',
        category: 'BEARINGS',
        machineModels: ['Mazak Quick Turn 250', 'Haas VF-2'],
        technicalSpecs: { boreMm: 40, odMm: 68, widthMm: 15, precision: 'P4S' },
        createdBy: adminUser._id,
      },
      {
        partName: '3-Phase Induction Motor 5.5kW',
        partNumber: '1LE1001-1CB2',
        manufacturer: 'Siemens',
        category: 'MOTORS',
        machineModels: ['Hydraulic Press HP-200', 'Conveyor Drive C4'],
        technicalSpecs: { powerKw: 5.5, voltageV: 415, rpm: 1450, mounting: 'B3' },
        createdBy: adminUser._id,
      },
      {
        partName: 'Inductive Proximity Sensor M12',
        partNumber: 'IME12-04BPSZC0S',
        manufacturer: 'SICK',
        category: 'SENSORS',
        machineModels: ['Fanuc VMC-850', 'Automated Bottling Line'],
        technicalSpecs: { sensingMm: 4, output: 'PNP', voltageV: 24, thread: 'M12' },
        createdBy: adminUser._id,
      },
      {
        partName: 'Hydraulic Directional Control Valve',
        partNumber: '4WE6D6X/EG24N9K4',
        manufacturer: 'Bosch Rexroth',
        category: 'HYDRAULICS',
        machineModels: ['Hydraulic Press HP-200', 'Injection Molder IM-400'],
        technicalSpecs: { voltageV: 24, maxPressureBar: 350, flowLpm: 80 },
        createdBy: adminUser._id,
      },
      {
        partName: 'AC Servo Drive Amplifier 1.5kW',
        partNumber: 'MR-J4-150A',
        manufacturer: 'Mitsubishi',
        category: 'DRIVES',
        machineModels: ['CNC Turning Center T-45'],
        technicalSpecs: { powerKw: 1.5, voltageV: 200, phase: 3 },
        createdBy: adminUser._id,
      },
    ]);

  // 5. Inventory Records (Supplier Stock + Shared Factory Surplus)
  const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
  const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
  const twentyFiveDaysAgo = new Date(Date.now() - 25 * 24 * 60 * 60 * 1000);

  const [invHingna6205, invMihan6205, invButiboriAlt6205, invMihanMotor, invButiboriValve] =
    await Inventory.create([
      {
        organizationId: hingnaSupplierOrg._id,
        supplierId: spHingna._id,
        sparePartId: skf6205._id,
        sourceType: INVENTORY_SOURCE_TYPES.SUPPLIER_STOCK,
        partName: skf6205.partName,
        partNumber: skf6205.partNumber,
        manufacturer: skf6205.manufacturer,
        category: skf6205.category,
        machineModels: skf6205.machineModels,
        technicalSpecs: skf6205.technicalSpecs,
        quantity: 20,
        reservedQuantity: 0,
        lowStockThreshold: 4,
        unitPrice: 485,
        warehouseName: 'Hingna Central Bearing Store',
        warehouseLocation: hingnaSupplierOrg.location,
        address: hingnaSupplierOrg.address,
        condition: PART_CONDITIONS.NEW,
        isAvailable: true,
        lastStockConfirmedAt: twoHoursAgo,
        stockConfirmationCount: 6,
        estimatedDispatchHours: 1.5,
        updatedBy: supplier1._id,
      },
      {
        organizationId: mihanWarehouseOrg._id,
        supplierId: spMihan._id,
        sparePartId: skf6205Open._id,
        sourceType: INVENTORY_SOURCE_TYPES.SUPPLIER_STOCK,
        partName: skf6205Open.partName,
        partNumber: skf6205Open.partNumber,
        manufacturer: skf6205Open.manufacturer,
        category: skf6205Open.category,
        machineModels: skf6205Open.machineModels,
        technicalSpecs: skf6205Open.technicalSpecs,
        quantity: 14,
        reservedQuantity: 0,
        lowStockThreshold: 3,
        unitPrice: 440,
        warehouseName: 'MIHAN SEZ Bay 4',
        warehouseLocation: mihanWarehouseOrg.location,
        address: mihanWarehouseOrg.address,
        condition: PART_CONDITIONS.NEW,
        isAvailable: true,
        lastStockConfirmedAt: tenDaysAgo,
        stockConfirmationCount: 2,
        estimatedDispatchHours: 3,
        updatedBy: warehouse1._id,
      },
      {
        organizationId: butiboriSupplierOrg._id,
        supplierId: spButibori._id,
        sparePartId: fag6205Alt._id,
        sourceType: INVENTORY_SOURCE_TYPES.SUPPLIER_STOCK,
        partName: fag6205Alt.partName,
        partNumber: fag6205Alt.partNumber,
        manufacturer: fag6205Alt.manufacturer,
        category: fag6205Alt.category,
        machineModels: fag6205Alt.machineModels,
        technicalSpecs: fag6205Alt.technicalSpecs,
        quantity: 8,
        reservedQuantity: 0,
        lowStockThreshold: 2,
        unitPrice: 510,
        warehouseName: 'Butibori Spare Counter',
        warehouseLocation: butiboriSupplierOrg.location,
        address: butiboriSupplierOrg.address,
        condition: PART_CONDITIONS.NEW,
        isAvailable: true,
        lastStockConfirmedAt: twentyFiveDaysAgo,
        stockConfirmationCount: 1,
        estimatedDispatchHours: 4.5,
        updatedBy: supplier2._id,
      },
      {
        organizationId: mihanWarehouseOrg._id,
        supplierId: spMihan._id,
        sparePartId: siemensMotor._id,
        sourceType: INVENTORY_SOURCE_TYPES.SUPPLIER_STOCK,
        partName: siemensMotor.partName,
        partNumber: siemensMotor.partNumber,
        manufacturer: siemensMotor.manufacturer,
        category: siemensMotor.category,
        machineModels: siemensMotor.machineModels,
        technicalSpecs: siemensMotor.technicalSpecs,
        quantity: 4,
        reservedQuantity: 0,
        lowStockThreshold: 1,
        unitPrice: 24800,
        warehouseName: 'MIHAN Heavy Equipment Bay',
        warehouseLocation: mihanWarehouseOrg.location,
        address: mihanWarehouseOrg.address,
        condition: PART_CONDITIONS.NEW,
        isAvailable: true,
        lastStockConfirmedAt: twoHoursAgo,
        stockConfirmationCount: 4,
        estimatedDispatchHours: 3.5,
        updatedBy: warehouse1._id,
      },
      {
        organizationId: butiboriSupplierOrg._id,
        supplierId: spButibori._id,
        sparePartId: rexrothValve._id,
        sourceType: INVENTORY_SOURCE_TYPES.SUPPLIER_STOCK,
        partName: rexrothValve.partName,
        partNumber: rexrothValve.partNumber,
        manufacturer: rexrothValve.manufacturer,
        category: rexrothValve.category,
        machineModels: rexrothValve.machineModels,
        technicalSpecs: rexrothValve.technicalSpecs,
        quantity: 6,
        reservedQuantity: 0,
        lowStockThreshold: 2,
        unitPrice: 14200,
        warehouseName: 'Butibori Hydraulics Store',
        warehouseLocation: butiboriSupplierOrg.location,
        address: butiboriSupplierOrg.address,
        condition: PART_CONDITIONS.NEW,
        isAvailable: true,
        lastStockConfirmedAt: twoHoursAgo,
        stockConfirmationCount: 3,
        estimatedDispatchHours: 2.5,
        updatedBy: supplier2._id,
      },
      {
        organizationId: hingnaSupplierOrg._id,
        supplierId: spHingna._id,
        sparePartId: fag7008._id,
        sourceType: INVENTORY_SOURCE_TYPES.SUPPLIER_STOCK,
        partName: fag7008.partName,
        partNumber: fag7008.partNumber,
        manufacturer: fag7008.manufacturer,
        category: fag7008.category,
        machineModels: fag7008.machineModels,
        technicalSpecs: fag7008.technicalSpecs,
        quantity: 5,
        reservedQuantity: 0,
        lowStockThreshold: 2,
        unitPrice: 6450,
        warehouseName: 'Hingna Central Bearing Store',
        warehouseLocation: hingnaSupplierOrg.location,
        address: hingnaSupplierOrg.address,
        condition: PART_CONDITIONS.NEW,
        isAvailable: true,
        lastStockConfirmedAt: twoHoursAgo,
        stockConfirmationCount: 5,
        estimatedDispatchHours: 2,
        updatedBy: supplier1._id,
      },
      {
        organizationId: butiboriPlant._id,
        supplierId: null,
        sparePartId: sickSensor._id,
        sourceType: INVENTORY_SOURCE_TYPES.SHARED_RESOURCE,
        partName: sickSensor.partName,
        partNumber: sickSensor.partNumber,
        manufacturer: sickSensor.manufacturer,
        category: sickSensor.category,
        machineModels: sickSensor.machineModels,
        technicalSpecs: sickSensor.technicalSpecs,
        quantity: 5,
        reservedQuantity: 0,
        lowStockThreshold: 1,
        unitPrice: 1850,
        warehouseName: 'Orange City Plant Surplus Cribs',
        warehouseLocation: butiboriPlant.location,
        address: butiboriPlant.address,
        condition: PART_CONDITIONS.SURPLUS_UNUSED,
        isAvailable: true,
        lastStockConfirmedAt: twoHoursAgo,
        stockConfirmationCount: 2,
        estimatedDispatchHours: 2,
        isSharedResource: true,
        sharingConditions: {
          terms: 'Return replacement unit within 14 days or settle at cost',
          returnRequired: true,
          maxBorrowDays: 14,
          approvalRequired: true,
        },
        updatedBy: engineer2._id,
      },
      {
        organizationId: hingnaFactory._id,
        supplierId: null,
        sparePartId: mitsuDrive._id,
        sourceType: INVENTORY_SOURCE_TYPES.SHARED_RESOURCE,
        partName: mitsuDrive.partName,
        partNumber: mitsuDrive.partNumber,
        manufacturer: mitsuDrive.manufacturer,
        category: mitsuDrive.category,
        machineModels: mitsuDrive.machineModels,
        technicalSpecs: mitsuDrive.technicalSpecs,
        quantity: 1,
        reservedQuantity: 0,
        lowStockThreshold: 0,
        unitPrice: 42500,
        warehouseName: 'Vidarbha CNC Maintenance Spare Crib',
        warehouseLocation: hingnaFactory.location,
        address: hingnaFactory.address,
        condition: PART_CONDITIONS.SURPLUS_UNUSED,
        isAvailable: true,
        lastStockConfirmedAt: twoHoursAgo,
        stockConfirmationCount: 2,
        estimatedDispatchHours: 1.5,
        isSharedResource: true,
        sharingConditions: {
          terms: 'Emergency inter-factory loan for Nagpur MIDC verified plants',
          returnRequired: true,
          maxBorrowDays: 7,
          approvalRequired: true,
        },
        updatedBy: engineer1._id,
      },
    ]);

  // 6. Demo Emergency Requests (1 active OPEN SOS + 1 fulfilled historical SOS for analytics)
  const [openSos, closedSos] = await EmergencyRequest.create([
    {
      requestCode: 'SOS-DEMO-2027-001',
      requesterOrgId: hingnaFactory._id,
      createdBy: engineer1._id,
      title: 'CNC Spindle Bearing Breakdown — Line 2',
      description: 'Our CNC Lathe L-300 requires an SKF 6205-2Z bearing urgently. Need 2 units within 3 hours at MIDC Hingna.',
      machineModel: 'CNC Lathe L-300',
      partName: 'Deep Groove Ball Bearing 6205-2Z',
      partNumber: 'SKF-6205-2Z',
      normalizedPartNumber: 'SKF62052Z',
      manufacturer: 'SKF',
      category: 'BEARINGS',
      technicalSpecs: { boreMm: 25, odMm: 52, widthMm: 15 },
      requiredQuantity: 2,
      urgency: URGENCY_LEVELS.CRITICAL,
      deliveryDeadline: new Date(Date.now() + 3 * 60 * 60 * 1000),
      maxDeliveryHours: 3,
      factoryLocation: hingnaFactory.location,
      address: hingnaFactory.address,
      downtimeCostPerHour: 45000,
      baselineProcurementHours: 24,
      proposedProcurementHours: 2,
      elapsedDowntimeHours: 1,
      estimatedRepairHours: 1.5,
      status: EMERGENCY_STATUS.OPEN,
      notifiedSupplierOrgIds: [hingnaSupplierOrg._id, mihanWarehouseOrg._id, butiboriSupplierOrg._id],
      statusHistory: [
        {
          from: null,
          to: EMERGENCY_STATUS.OPEN,
          changedBy: engineer1._id,
          reason: 'Demo emergency request created',
        },
      ],
    },
    {
      requestCode: 'SOS-DEMO-2027-002',
      requesterOrgId: butiboriPlant._id,
      createdBy: engineer2._id,
      title: 'Hydraulic Press Valve Failure — Bay 1',
      description: 'Bosch Rexroth directional control valve needed for Hydraulic Press HP-200.',
      machineModel: 'Hydraulic Press HP-200',
      partName: 'Hydraulic Directional Control Valve',
      partNumber: '4WE6D6X/EG24N9K4',
      normalizedPartNumber: '4WE6D6XEG24N9K4',
      manufacturer: 'Bosch Rexroth',
      category: 'HYDRAULICS',
      requiredQuantity: 1,
      urgency: URGENCY_LEVELS.HIGH,
      deliveryDeadline: new Date(Date.now() - 2 * 60 * 60 * 1000),
      maxDeliveryHours: 4,
      factoryLocation: butiboriPlant.location,
      address: butiboriPlant.address,
      downtimeCostPerHour: 60000,
      baselineProcurementHours: 20,
      proposedProcurementHours: 2.5,
      elapsedDowntimeHours: 1,
      estimatedRepairHours: 2,
      status: EMERGENCY_STATUS.DELIVERED,
      acceptedSupplierOrgId: butiboriSupplierOrg._id,
      statusHistory: [
        { from: null, to: EMERGENCY_STATUS.OPEN, changedBy: engineer2._id, reason: 'Created' },
        { from: EMERGENCY_STATUS.OPEN, to: EMERGENCY_STATUS.QUOTED, changedBy: supplier2._id, reason: 'Quoted' },
        { from: EMERGENCY_STATUS.QUOTED, to: EMERGENCY_STATUS.RESERVED, changedBy: engineer2._id, reason: 'Accepted' },
        { from: EMERGENCY_STATUS.RESERVED, to: EMERGENCY_STATUS.DISPATCHED, changedBy: supplier2._id, reason: 'Dispatched' },
        { from: EMERGENCY_STATUS.DISPATCHED, to: EMERGENCY_STATUS.DELIVERED, changedBy: engineer2._id, reason: 'Delivered' },
      ],
    },
  ]);

  const historicalResponse = await SupplierResponse.create({
    emergencyRequestId: closedSos._id,
    supplierOrgId: butiboriSupplierOrg._id,
    supplierId: spButibori._id,
    inventoryId: invButiboriValve._id,
    respondedBy: supplier2._id,
    quotedUnitPrice: 14200,
    availableQuantity: 6,
    confirmedInStock: true,
    estimatedDispatchHours: 2.5,
    notes: 'Ready for immediate pickup or courier from Butibori MIDC',
    status: 'ACCEPTED',
  });

  const historicalReservation = await Reservation.create({
    reservationCode: 'RSV-DEMO-2027-001',
    inventoryId: invButiboriValve._id,
    supplierOrgId: butiboriSupplierOrg._id,
    requesterOrgId: butiboriPlant._id,
    emergencyRequestId: closedSos._id,
    supplierResponseId: historicalResponse._id,
    createdBy: engineer2._id,
    quantity: 1,
    unitPrice: 14200,
    totalAmount: 14200,
    status: RESERVATION_STATUS.FULFILLED,
    expiresAt: new Date(Date.now() + 6 * 60 * 60 * 1000),
    fulfilledAt: new Date(),
  });

  await EmergencyRequest.updateOne(
    { _id: closedSos._id },
    {
      $set: {
        acceptedResponseId: historicalResponse._id,
        activeReservationId: historicalReservation._id,
      },
    }
  );

  await Notification.create({
    recipientOrgId: hingnaSupplierOrg._id,
    type: 'EMERGENCY_REQUEST_CREATED',
    title: `New Emergency SOS: ${openSos.partName}`,
    message: `Vidarbha Precision CNC Works needs 2x SKF-6205-2Z within 3h at MIDC Hingna.`,
    resourceType: 'EmergencyRequest',
    resourceId: String(openSos._id),
    payload: { requestCode: openSos.requestCode, urgency: openSos.urgency },
  });

  logger.info('Seed completed successfully', {
    organizations: 5,
    users: 6,
    suppliers: 3,
    spareParts: 8,
    inventoryRecords: 8,
    emergencyRequests: 2,
    openSosId: String(openSos._id),
    sampleInventoryIds: {
      hingna6205: String(invHingna6205._id),
      mihan6205: String(invMihan6205._id),
      butiboriAlt6205: String(invButiboriAlt6205._id),
      mihanMotor: String(invMihanMotor._id),
    },
  });

  console.log('\n=== UPTIMEGRID Synthetic Demo Accounts (Password: ' + DEMO_PASSWORD + ') ===');
  console.log('Maintenance Engineer : engineer@demo.uptimegrid.local');
  console.log('Supplier (Verified)  : supplier@demo.uptimegrid.local');
  console.log('Warehouse (Verified) : warehouse@demo.uptimegrid.local');
  console.log('Supplier (Unverified): hydraulics-supplier@demo.uptimegrid.local');
  console.log('Administrator        : admin@demo.uptimegrid.local\n');
}

const isDirectExecution =
  process.argv[1] && process.argv[1].toLowerCase().endsWith('seed.js');

if (isDirectExecution) {
  runSeed()
    .then(async () => {
      await disconnectDatabase();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Seed failed:', err.message);
      await disconnectDatabase();
      process.exit(1);
    });
}
