# UPTIMEGRID Backend Architecture

## 1. Overview & Request Lifecycle

The backend is built as a modular monolith in Node.js (ES Modules) and Express 5, separating Express app creation (`src/app.js`) from HTTP/Socket.IO startup (`src/server.js`) so the full middleware/routing stack can be tested in-process with Supertest.

**Request Lifecycle:**
`Request ID & Security Headers -> CORS -> Body Parser (1MB) & Cookie Parser -> Mongo Operator Sanitizer -> Rate Limiter -> Route -> Authentication (JWT) -> Authorization (RBAC) -> Zod Validation -> Thin Controller -> Service Layer -> Mongoose/MongoDB -> Standardized Envelope Response`

## 2. Database Relationships & Geospatial Indexing

- **Organization (`Organization`)**: Root tenant entity (`FACTORY | SUPPLIER | WAREHOUSE | HYBRID`) with `2dsphere` GeoJSON `location`.
- **User (`User`)**: Belongs to an `Organization` via `organizationId`, carries a single role (`MAINTENANCE_ENGINEER | SUPPLIER | WAREHOUSE_MANAGER | ADMINISTRATOR`), and stores `bcryptjs` password hashes (`select: false`).
- **RefreshSession (`RefreshSession`)**: Stores SHA-256 hashes of refresh tokens, `tokenFamily` IDs for reuse detection, and a MongoDB TTL index on `expiresAt`.
- **SupplierProfile (`SupplierProfile`)**: 1:1 with supplier `Organization`, carries `2dsphere` location, `supportedManufacturers`, `availableCategories`, `averageDispatchHours`, and admin-controlled `verificationStatus`.
- **SparePart (`SparePart`)**: Canonical spare-part catalog keyed uniquely on `(normalizedPartNumber, normalizedManufacturer)`.
- **Inventory (`Inventory`)**: Stock per `(organizationId, sparePartId, condition, isSharedResource)` with integer `quantity` and `reservedQuantity`, `2dsphere` `warehouseLocation`, `lastStockConfirmedAt`, and optional `sharingConditions`.
- **EmergencyRequest & SupplierResponse**: SOS procurement lifecycle (`OPEN -> QUOTED -> RESERVED -> DISPATCHED -> DELIVERED -> CLOSED`, plus `CANCELLED` / `EXPIRED`) with `2dsphere` `factoryLocation`.
- **Reservation (`Reservation`)**: Atomic stock hold linking `Inventory`, `requesterOrgId`, `supplierOrgId`, and optional `EmergencyRequest` or `ResourceTransfer`.
- **ResourceTransfer (`ResourceTransfer`)**: Inter-factory surplus spare-part transfer requests reusing `Inventory` (`sourceType: SHARED_RESOURCE`) and `Reservation`.
- **Notification & AuditLog**: Persistent org-scoped alerts and security/business audit trails.

## 3. Hybrid Search Pipeline

1. **Requirement Extraction (`src/services/aiExtraction.service.js`)**:
   - Uses `@google/genai` (`GoogleGenAI`) with structured JSON schema output, timeout guard, and Zod validation.
   - Untrusted user text is isolated inside JSON-serialized data blocks.
   - Automatically falls back to `extractRequirementsDeterministically()` if `GEMINI_API_KEY` is missing, rate-limited, timed out, or returns invalid output.
2. **Database Pre-Filtering (`src/services/search.service.js`)**:
   - Queries `Inventory` using indexed fields (`normalizedPartNumber`, `normalizedManufacturer`, `category`, `machineModels`, `warehouseLocation` `$geoWithin`, availability) bounded to 250 candidates.
3. **Fuzzy Evaluation & Bucket Separation**:
   - Runs `Fuse.js` across candidate part numbers, names, manufacturers, and machine models.
   - Separates results into:
     - `exactMatches`: Actionable exact part-number & compatible matches.
     - `potentialMatches`: Partial/fuzzy/series matches or exact matches needing confirmation.
     - `alternativeParts`: Alternative part numbers or category equivalents flagged `requiresTechnicalVerification: true`.

## 4. Explainable Recovery Priority Engine

Implemented in `src/services/ranking.service.js` using:

$$\text{Recovery Score} = 100 \times (0.40 T + 0.25 A + 0.20 E + 0.10 D + 0.05 V)$$

- **$T$ (0.40)**: Technical compatibility (exact part/manufacturer, machine model, technical specs, conflict penalties).
- **$A$ (0.25)**: Unreserved stock sufficiency & stock confidence modulation.
- **$E$ (0.20)**: Dispatch readiness vs requested delivery deadline.
- **$D$ (0.10)**: Geographic proximity via Haversine straight-line distance (explicitly distinguished from road travel distance).
- **$V$ (0.05)**: Supplier verification status (`VERIFIED = 1.0`, `PENDING = 0.5`, `UNVERIFIED = 0.25`, `SUSPENDED = 0.0`).
- **Deterministic Ordering**: Actionable items first -> match tier (`EXACT > POTENTIAL > ALTERNATIVE`) -> `recoveryScore` desc -> `availableQuantity` desc -> `estimatedDispatchHours` asc -> `straightLineDistanceKm` asc -> `inventoryId` asc.

## 5. Stock Confidence Engine

Implemented in `src/services/stockConfidence.service.js` as an explainable operational heuristic (not a calibrated statistical probability) combining confirmation recency (up to 0.45), supplier verification (0.25), confirmation activity count (0.15), and unreserved buffer (0.15), producing `Recently confirmed`, `Confirmation recommended`, or `Stale inventory`.

## 6. Reservation Concurrency Protection

- Reservations use `runInTransaction` when MongoDB runs as a replica set (`MONGO_SUPPORTS_TRANSACTIONS=true` or auto-detected via `hello.setName`).
- Every stock lock executes an atomic conditional `Inventory.findOneAndUpdate` checking `$expr: { $gte: [{ $subtract: ['$quantity', '$reservedQuantity'] }, quantity] }` before incrementing `reservedQuantity`.
- On standalone MongoDB (without replica-set transactions), single-document atomicity prevents overselling, and any subsequent `Reservation.create` failure triggers a compensating `$inc: { reservedQuantity: -quantity }`.
- `Idempotency-Key` headers/fields prevent duplicate reservations and duplicate quotation acceptances.

## 7. Security Controls & Known Limitations

- **Security**: `bcryptjs` password hashing, JWT `purpose` separation (`access` vs `refresh`), SHA-256 hashed refresh sessions with reuse-family revocation, strict RBAC, organization ownership checks on all tenant resources, MongoDB `$`/`.` key sanitization, Helmet, CORS allowlist, Express rate limiting, and sensitive log redaction.
- **Known Limitations**:
  - Multi-document MongoDB ACID transactions require a MongoDB replica set; standalone MongoDB relies on atomic single-document `findOneAndUpdate` + compensation.
  - Geographic distances are straight-line Haversine kilometers without live road routing/traffic APIs.
  - Background reservation expiry runs in-process on an interval timer while the server is running.
