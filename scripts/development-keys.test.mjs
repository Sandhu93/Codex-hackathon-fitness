import assert from "node:assert/strict";
import { createPrivateKey } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("development-keys.mjs", import.meta.url));

test("creates independently typed local development keys and preserves an existing file", (context) => {
  const folder = mkdtempSync(join(tmpdir(), "acl-development-keys-"));
  const destination = join(folder, ".env");
  context.after(() => {
    rmSync(destination, { force: true });
    rmdirSync(folder);
  });

  execFileSync(process.execPath, [script, destination], { stdio: "pipe" });
  const contents = readFileSync(destination, "utf8");
  const env = parseEnv(contents);

  assert.equal(env.PLAN_SIGNING_KEY_ID, "local-plan-v1");
  assert.equal(createPrivateKey(env.PLAN_SIGNING_PRIVATE_KEY_PEM).asymmetricKeyType, "ed25519");
  assert.equal(env.REPORT_RECIPIENT_KEY_ID, "local-report-v1");
  assert.equal(createPrivateKey(env.REPORT_RECIPIENT_PRIVATE_KEY_PEM).asymmetricKeyType, "x25519");

  const repeat = spawnSync(process.execPath, [script, destination], { encoding: "utf8" });
  assert.equal(repeat.status, 1);
  assert.match(repeat.stderr, /Refusing to overwrite/);
  assert.equal(readFileSync(destination, "utf8"), contents);
});
