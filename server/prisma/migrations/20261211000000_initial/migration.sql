-- Initial local SQLite schema.

CREATE TABLE "Clinic" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "planValidityDays" INTEGER NOT NULL DEFAULT 14,
    "staleLiftsDays" INTEGER NOT NULL DEFAULT 14,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Membership" (
    "clinicId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "doctor" BOOLEAN NOT NULL DEFAULT false,
    "physio" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Membership_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    PRIMARY KEY ("clinicId", "userId")
);

CREATE TABLE "Patient" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clinicId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Patient_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "Assignment" (
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Assignment_clinicId_patientId_fkey" FOREIGN KEY ("clinicId", "patientId") REFERENCES "Patient" ("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Assignment_clinicId_userId_fkey" FOREIGN KEY ("clinicId", "userId") REFERENCES "Membership" ("clinicId", "userId") ON DELETE RESTRICT ON UPDATE CASCADE,
    PRIMARY KEY ("clinicId", "patientId", "userId")
);

CREATE TABLE "AuthSession" (
    "tokenHash" TEXT NOT NULL PRIMARY KEY,
    "clinicId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    CONSTRAINT "AuthSession_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AuthSession_clinicId_userId_fkey" FOREIGN KEY ("clinicId", "userId") REFERENCES "Membership" ("clinicId", "userId") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "ConsentRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "giver" TEXT NOT NULL,
    "ageBand" TEXT NOT NULL,
    "noticeVersion" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "consentedAt" DATETIME NOT NULL,
    "method" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" DATETIME,
    "withdrawnByUserId" TEXT,
    CONSTRAINT "ConsentRecord_clinicId_patientId_fkey" FOREIGN KEY ("clinicId", "patientId") REFERENCES "Patient" ("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "LimitRevision" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "authorUserId" TEXT NOT NULL,
    "stimulationAllowed" BOOLEAN NOT NULL,
    "kneeBendDegrees" REAL NOT NULL,
    "legLiftsAllowed" BOOLEAN NOT NULL,
    "pullTestAllowed" BOOLEAN NOT NULL,
    "pulseDuringLiftsAllowed" BOOLEAN NOT NULL,
    "topLevel" INTEGER NOT NULL,
    "maxCurrentChannelAUa" INTEGER NOT NULL,
    "maxCurrentChannelBUa" INTEGER NOT NULL,
    "instructions" TEXT,
    "tightened" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LimitRevision_clinicId_patientId_fkey" FOREIGN KEY ("clinicId", "patientId") REFERENCES "Patient" ("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT,
    "actorUserId" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "detailJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "TreatmentPlan" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "limitRevisionId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "authorUserId" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "planJson" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TreatmentPlan_clinicId_patientId_fkey" FOREIGN KEY ("clinicId", "patientId") REFERENCES "Patient" ("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TreatmentPlan_limitRevisionId_fkey" FOREIGN KEY ("limitRevisionId") REFERENCES "LimitRevision" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "PlanSignoff" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "planId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "contentHash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlanSignoff_planId_fkey" FOREIGN KEY ("planId") REFERENCES "TreatmentPlan" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "PlanReview" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "planId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlanReview_planId_fkey" FOREIGN KEY ("planId") REFERENCES "TreatmentPlan" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "PlanIssuance" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "planId" TEXT NOT NULL,
    "issuerUserId" TEXT NOT NULL,
    "signingKeyId" TEXT NOT NULL,
    "recipientKeyId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "issuedAt" DATETIME NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "liftsGraceUntil" DATETIME NOT NULL,
    CONSTRAINT "PlanIssuance_planId_fkey" FOREIGN KEY ("planId") REFERENCES "TreatmentPlan" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "PatientInstall" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "installId" TEXT NOT NULL,
    "firstSeen" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "flaggedAt" DATETIME,
    CONSTRAINT "PatientInstall_clinicId_patientId_fkey" FOREIGN KEY ("clinicId", "patientId") REFERENCES "Patient" ("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "UploadedReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "patientInstallId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "reportJson" TEXT NOT NULL,
    "simulated" BOOLEAN NOT NULL,
    "uploaderUserId" TEXT NOT NULL,
    "receivedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UploadedReport_clinicId_patientId_fkey" FOREIGN KEY ("clinicId", "patientId") REFERENCES "Patient" ("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "UploadedReport_planId_fkey" FOREIGN KEY ("planId") REFERENCES "TreatmentPlan" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "UploadedReport_patientInstallId_fkey" FOREIGN KEY ("patientInstallId") REFERENCES "PatientInstall" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "ReportConflict" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reportId" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "candidateJson" TEXT NOT NULL,
    "uploaderUserId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReportConflict_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "UploadedReport" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Clinic_code_key" ON "Clinic"("code");
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");
CREATE UNIQUE INDEX "Patient_clinicId_code_key" ON "Patient"("clinicId", "code");
CREATE UNIQUE INDEX "Patient_clinicId_id_key" ON "Patient"("clinicId", "id");
CREATE INDEX "Assignment_clinicId_userId_idx" ON "Assignment"("clinicId", "userId");
CREATE INDEX "AuthSession_expiresAt_idx" ON "AuthSession"("expiresAt");
CREATE INDEX "AuthSession_clinicId_userId_idx" ON "AuthSession"("clinicId", "userId");
CREATE INDEX "ConsentRecord_patientId_withdrawnAt_idx" ON "ConsentRecord"("patientId", "withdrawnAt");
CREATE UNIQUE INDEX "LimitRevision_patientId_revision_key" ON "LimitRevision"("patientId", "revision");
CREATE INDEX "LimitRevision_clinicId_patientId_idx" ON "LimitRevision"("clinicId", "patientId");
CREATE INDEX "AuditEvent_clinicId_patientId_createdAt_idx" ON "AuditEvent"("clinicId", "patientId", "createdAt");
CREATE UNIQUE INDEX "TreatmentPlan_patientId_version_key" ON "TreatmentPlan"("patientId", "version");
CREATE INDEX "TreatmentPlan_clinicId_patientId_idx" ON "TreatmentPlan"("clinicId", "patientId");
CREATE UNIQUE INDEX "PlanSignoff_planId_key" ON "PlanSignoff"("planId");
CREATE UNIQUE INDEX "PlanReview_planId_key" ON "PlanReview"("planId");
CREATE UNIQUE INDEX "PlanIssuance_planId_key" ON "PlanIssuance"("planId");
CREATE UNIQUE INDEX "PatientInstall_patientId_installId_key" ON "PatientInstall"("patientId", "installId");
CREATE INDEX "PatientInstall_clinicId_patientId_idx" ON "PatientInstall"("clinicId", "patientId");
CREATE UNIQUE INDEX "UploadedReport_clinicId_sessionId_key" ON "UploadedReport"("clinicId", "sessionId");
CREATE INDEX "UploadedReport_clinicId_patientId_receivedAt_idx" ON "UploadedReport"("clinicId", "patientId", "receivedAt");
CREATE UNIQUE INDEX "ReportConflict_reportId_contentHash_key" ON "ReportConflict"("reportId", "contentHash");

-- Enforce at most one active consent record per patient.
CREATE UNIQUE INDEX "ConsentRecord_active_patient_key" ON "ConsentRecord"("patientId") WHERE "withdrawnAt" IS NULL;
