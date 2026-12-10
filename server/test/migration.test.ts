import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";

test("SQLite creates and enforces the initial clinic and consent constraints", () => {
  const db = new DatabaseSync(":memory:", { enableForeignKeyConstraints: true });
  try {
    const migration = new URL("../prisma/migrations/20261211000000_initial/migration.sql", import.meta.url);
    db.exec(readFileSync(migration, "utf8"));
    assert.equal(db.prepare("PRAGMA integrity_check").get()?.integrity_check, "ok");
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    db.exec(`
      INSERT INTO Clinic (id, code, name) VALUES ('one', 'ONE', 'Clinic one'), ('two', 'TWO', 'Clinic two');
      INSERT INTO User (id, username, displayName, passwordHash) VALUES ('physio', 'p', 'Physio', 'test');
      INSERT INTO Membership (clinicId, userId, physio) VALUES ('one', 'physio', 1);
      INSERT INTO Patient (id, clinicId, code) VALUES ('p01', 'one', 'ACL-024'), ('p02', 'two', 'ACL-024');
      INSERT INTO Assignment (clinicId, patientId, userId) VALUES ('one', 'p01', 'physio');
      INSERT INTO ConsentRecord (id, clinicId, patientId, recordedByUserId, giver, ageBand, noticeVersion, language, consentedAt, method)
        VALUES ('consent1','one','p01','physio','patient','adult','1','en',CURRENT_TIMESTAMP,'written');
    `);
    assert.throws(() => db.exec("INSERT INTO Assignment (clinicId, patientId, userId) VALUES ('one','p02','physio')"), /FOREIGN KEY/);
    assert.throws(() => db.exec("INSERT INTO ConsentRecord SELECT 'consent2', clinicId, patientId, recordedByUserId, giver, ageBand, noticeVersion, language, consentedAt, method, createdAt, withdrawnAt, withdrawnByUserId FROM ConsentRecord WHERE id = 'consent1'"), /UNIQUE/);
  } finally {
    db.close();
  }
});
