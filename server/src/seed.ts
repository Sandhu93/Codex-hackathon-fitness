import type { Database } from "./db.ts";
import { hashPassword } from "./policy.ts";
import { seedSimulatedPlan } from "./plans.ts";
import { seedSimulatedReport } from "./reports.ts";

export const DEMO_CLINIC_CODE = "ACL-DEMO";
export const DEMO_USERNAMES = { doctor: "demo-doctor", physio: "demo-physio" } as const;

export async function seedDevelopment(db: Database, password: string) {
  if (password.length < 12 || password.length > 128) throw new Error("DEMO_CLINIC_PASSWORD must contain 12 to 128 characters.");
  const passwordHash = hashPassword(password);
  const clinic = await db.clinic.upsert({
    where: { code: DEMO_CLINIC_CODE },
    create: { code: DEMO_CLINIC_CODE, name: "ACL Demo Clinic" },
    update: {},
  });
  const doctor = await db.user.upsert({
    where: { username: DEMO_USERNAMES.doctor },
    create: { username: DEMO_USERNAMES.doctor, displayName: "Demo Doctor", passwordHash },
    update: { passwordHash },
  });
  const physio = await db.user.upsert({
    where: { username: DEMO_USERNAMES.physio },
    create: { username: DEMO_USERNAMES.physio, displayName: "Demo Physio", passwordHash },
    update: { passwordHash: hashPassword(password) },
  });
  for (const user of [doctor, physio]) {
    const membershipKey = { clinicId: clinic.id, userId: user.id };
    await db.membership.upsert({
      where: { clinicId_userId: membershipKey }, update: {},
      create: { ...membershipKey, doctor: user.id === doctor.id, physio: user.id === physio.id },
    });
  }

  for (const code of ["ACL-024", "ACL-031"]) {
    const patient = await db.patient.upsert({
      where: { clinicId_code: { clinicId: clinic.id, code } },
      create: { clinicId: clinic.id, code }, update: {},
    });
    for (const user of [doctor, physio]) {
      const assignmentKey = { clinicId: clinic.id, patientId: patient.id, userId: user.id };
      await db.assignment.upsert({
        where: { clinicId_patientId_userId: assignmentKey }, create: assignmentKey, update: {},
      });
    }
    if (code !== "ACL-024") continue;
    const limits = await db.limitRevision.upsert({
      where: { patientId_revision: { patientId: patient.id, revision: 1 } },
      create: {
        clinicId: clinic.id,
        patientId: patient.id,
        authorUserId: doctor.id,
        revision: 1,
        stimulationAllowed: true,
        kneeBendDegrees: 60,
        legLiftsAllowed: true,
        pullTestAllowed: true,
        pulseDuringLiftsAllowed: false,
        topLevel: 8,
        maxCurrentChannelAUa: 60_000,
        maxCurrentChannelBUa: 60_000,
        instructions: "Simulated demo sessions only.",
      },
      update: {},
    });
    const existingConsent = await db.consentRecord.findFirst({ where: { clinicId: clinic.id, patientId: patient.id } });
    if (!existingConsent) {
      await db.consentRecord.create({
        data: {
          clinicId: clinic.id,
          patientId: patient.id,
          recordedByUserId: physio.id,
          giver: "patient",
          ageBand: "adult",
          noticeVersion: "demo-1",
          language: "en",
          consentedAt: new Date(),
          method: "electronic",
        },
      });
    }
    const plan = await seedSimulatedPlan(db, {
      clinicId: clinic.id, patientId: patient.id, limits, physioUserId: physio.id, doctorUserId: doctor.id,
    });
    if (!existingConsent || existingConsent.withdrawnAt === null) {
      await seedSimulatedReport(db, plan, { patientCode: patient.code, uploaderUserId: physio.id, limitsVersion: limits.revision });
    }
  }
  return { clinicCode: clinic.code, doctorUsername: doctor.username, physioUsername: physio.username };
}
