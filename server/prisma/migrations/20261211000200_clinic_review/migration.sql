CREATE TABLE "PatientNote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PatientNote_clinicId_patientId_fkey"
        FOREIGN KEY ("clinicId", "patientId") REFERENCES "Patient" ("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "PatientNote_clinicId_patientId_createdAt_idx" ON "PatientNote"("clinicId", "patientId", "createdAt");

CREATE TABLE "ClinicFlagPolicy" (
    "clinicId" TEXT NOT NULL PRIMARY KEY,
    "painIncrease" INTEGER NOT NULL,
    "highPain" INTEGER NOT NULL,
    "noReportDays" INTEGER NOT NULL,
    "minPulseRatioBps" INTEGER NOT NULL,
    "flagStop" BOOLEAN NOT NULL,
    "flagSwelling" BOOLEAN NOT NULL,
    "flagSafety" BOOLEAN NOT NULL,
    "editedBy" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ClinicFlagPolicy_clinicId_fkey"
        FOREIGN KEY ("clinicId") REFERENCES "Clinic" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
