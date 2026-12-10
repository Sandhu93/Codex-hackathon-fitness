import { generateKeyPairSync } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const defaultDestination = fileURLToPath(new URL("../server/.env", import.meta.url));
const destination = process.argv[2] ? resolve(process.argv[2]) : defaultDestination;
const signing = generateKeyPairSync("ed25519");
const recipient = generateKeyPairSync("x25519");
const pkcs8 = (key) => key.export({ type: "pkcs8", format: "pem" }).trimEnd();

const contents = [
  "# Local synthetic development only. Generated keys are unique to this file.",
  'PLAN_SIGNING_KEY_ID=local-plan-v1',
  `PLAN_SIGNING_PRIVATE_KEY_PEM="${pkcs8(signing.privateKey)}"`,
  'REPORT_RECIPIENT_KEY_ID=local-report-v1',
  `REPORT_RECIPIENT_PRIVATE_KEY_PEM="${pkcs8(recipient.privateKey)}"`,
  "",
].join("\n");

try {
  writeFileSync(destination, contents, { flag: "wx", mode: 0o600 });
  process.stdout.write(`Created local development keys in ${destination}\n`);
} catch (error) {
  if (error?.code !== "EEXIST") throw error;
  process.stderr.write(`Refusing to overwrite the existing environment file ${destination}\n`);
  process.exitCode = 1;
}
