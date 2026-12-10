import { openDatabase } from "./db.ts";
import { seedDevelopment } from "./seed.ts";

if (process.env.NODE_ENV === "production") throw new Error("Development seeding is disabled in production.");
const password = process.env.DEMO_CLINIC_PASSWORD;
if (!password) throw new Error("Set DEMO_CLINIC_PASSWORD before seeding.");

const db = openDatabase();
try {
  const seeded = await seedDevelopment(db, password);
  console.log(`Seeded ${seeded.clinicCode}: ${seeded.doctorUsername}, ${seeded.physioUsername}.`);
} finally {
  await db.$disconnect();
}
