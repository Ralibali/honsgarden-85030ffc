// Refresh the demo from the shop root with a preview-only code on stdin.
// Never include private data. A short demo code can be guessed offline.
import { randomBytes, pbkdf2Sync, createCipheriv } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const code = readFileSync(0, "utf8").trim();
if (!code) throw Error("Provide a non-empty preview code on stdin");
const { products, ...theme } = JSON.parse(readFileSync("src/butik/theme.json", "utf8"));
const salt = randomBytes(16);
const iv = randomBytes(12);
const iterations = 600000;
const key = pbkdf2Sync(code, salt, iterations, 32, "sha256");
const cipher = createCipheriv("aes-256-gcm", key, iv);
cipher.setAAD(Buffer.from(theme.channel));
const sealed = Buffer.concat([cipher.update(JSON.stringify(products)), cipher.final(), cipher.getAuthTag()]);
writeFileSync("src/butik/preview.json", JSON.stringify({
  theme, iterations, salt: salt.toString("base64"), iv: iv.toString("base64"), sealed: sealed.toString("base64")
}, null, 2) + "\n");
