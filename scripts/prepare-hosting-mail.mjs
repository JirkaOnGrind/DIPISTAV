import { readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";

const parseEnv = (text) =>
  new Map(
    text
      .split(/\r?\n/)
      .filter((line) => /^[A-Z_]+=.*/.test(line))
      .map((line) => {
        const index = line.indexOf("=");
        return [
          line.slice(0, index),
          line
            .slice(index + 1)
            .trim()
            .replace(/^['"]|['"]$/g, ""),
        ];
      }),
  );
const local = parseEnv(await readFile(new URL("../.env.local", import.meta.url), "utf8"));
const secretPath = new URL("../supabase/functions/.env", import.meta.url);
const secrets = parseEnv(await readFile(secretPath, "utf8").catch(() => ""));
const supabaseUrl = local.get("VITE_SUPABASE_URL");
const serviceKey = local.get("SUPABASE_SERVICE_ROLE_KEY");
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(supabaseUrl ?? "") || !serviceKey)
  throw new Error("Missing Supabase URL or private service-role key in .env.local");
const secret = secrets.get("MAIL_WEBHOOK_SECRET") || randomBytes(32).toString("hex");
secrets.set("MAIL_WEBHOOK_SECRET", secret);
secrets.set("MAIL_NOTIFICATION_URL", "https://dipistav.cz/api/admin-mail/notify");
const phpString = (value) => `'${value.replaceAll("\\", "\\\\").replaceAll("'", "\\'")}'`;
await writeFile(
  new URL("../hosting/private/mail-config.php", import.meta.url),
  `<?php
// Private file: upload outside DocumentRoot, into dipistav-private.
return [
    'enabled' => false,
    'supabase_url' => ${phpString(supabaseUrl)},
    'service_role_key' => ${phpString(serviceKey)},
    'webhook_secret' => ${phpString(secret)},
    'allowed_origins' => ['https://dipistav.cz', 'https://www.dipistav.cz'],
];
`,
  { mode: 0o600 },
);
await writeFile(secretPath, [...secrets].map(([key, value]) => `${key}=${value}\n`).join(""), {
  mode: 0o600,
});
console.log(
  "Prepared private hosting config and preserved Supabase secrets. Sending remains disabled until deployment is verified.",
);
