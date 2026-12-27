import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";

const header = [
  "From: DIPISTAV <info@dipistav.cz>",
  "Reply-To: Jana <customer@example.com>",
  "Subject: =?UTF-8?B?RG90YXog4oCTIG7DoWJpZGth?=",
  "Date: Tue, 27 Oct 2026 10:00:00 +0100",
  "Message-ID: <source@example.com>",
  "MIME-Version: 1.0",
  'Content-Type: multipart/mixed; boundary="demo"',
  "",
  "",
].join("\r\n");
const body = [
  "--demo",
  "Content-Type: text/plain; charset=UTF-8",
  "Content-Transfer-Encoding: base64",
  "",
  Buffer.from("Dobrý den").toString("base64"),
  "--demo",
  'Content-Type: application/pdf; name="nabidka.pdf"',
  'Content-Disposition: attachment; filename="nabidka.pdf"',
  "Content-Transfer-Encoding: base64",
  "",
  Buffer.from("%PDF-fake-test").toString("base64"),
  "--demo--",
  "",
].join("\r\n");
const raw = header + body;
const calls = [];
const server = createServer((socket) => {
  socket.write("* OK IMAP fixture ready\r\n");
  let pending = "";
  socket.on("data", (chunk) => {
    pending += chunk.toString("utf8");
    while (pending.includes("\r\n")) {
      const end = pending.indexOf("\r\n");
      const line = pending.slice(0, end);
      pending = pending.slice(end + 2);
      const [tag, ...parts] = line.split(" ");
      const command = parts.join(" ");
      calls.push(command);
      const ok = `${tag} OK done\r\n`;
      if (/^CAPABILITY/i.test(command)) socket.write(`* CAPABILITY IMAP4rev1\r\n${ok}`);
      else if (/^(LOGIN|NOOP)/i.test(command)) socket.write(ok);
      else if (/^EXAMINE/i.test(command))
        socket.write(
          `* FLAGS (\\Seen)\r\n* 1 EXISTS\r\n* 0 RECENT\r\n* OK [UIDVALIDITY 42] UIDs valid\r\n* OK [UIDNEXT 8] next UID\r\n${tag} OK [READ-ONLY] done\r\n`,
        );
      else if (/^UID SEARCH/i.test(command)) socket.write(`* SEARCH 7\r\n${ok}`);
      else if (/^UID FETCH/i.test(command)) {
        let response;
        if (/BODY\.PEEK\[\]/i.test(command))
          response = `UID 7 BODY[] {${Buffer.byteLength(raw)}}\r\n${raw}`;
        else if (/RFC822\.HEADER/i.test(command))
          response = `UID 7 RFC822.HEADER {${Buffer.byteLength(header)}}\r\n${header}`;
        else if (/RFC822\.SIZE/i.test(command))
          response = `UID 7 RFC822.SIZE ${Buffer.byteLength(raw)}`;
        else if (/FLAGS/i.test(command)) response = "UID 7 FLAGS ()";
        else throw new Error(`Unexpected fetch ${command}`);
        socket.write(`* 1 FETCH (${response})\r\n${ok}`);
      } else if (/^LOGOUT/i.test(command)) {
        socket.write(`* BYE closing\r\n${ok}`);
        socket.end();
      } else {
        socket.write(`${tag} BAD unexpected command\r\n`);
      }
    }
  });
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const php = process.env.DIPISTAV_PHP ?? "php";
const args = process.env.DIPISTAV_PHP_EXT_DIR
  ? [
      "-n",
      "-d",
      `extension_dir=${process.env.DIPISTAV_PHP_EXT_DIR}`,
      "-d",
      "extension=openssl",
      "-d",
      "extension=mbstring",
      "-d",
      "extension=fileinfo",
      "-d",
      "extension=zip",
    ]
  : [];
args.push(path.resolve("hosting/tests/mailbox-wire-client.php"));
const child = spawn(php, args, {
  env: { ...process.env, TEST_IMAP_PORT: String(server.address().port) },
  stdio: "inherit",
});
const [code] = await once(child, "exit");
server.close();
if (code !== 0) throw new Error(`PHP wire test exited ${code}`);
const searches = calls.filter((line) => /^UID SEARCH/i.test(line));
if (
  searches.length !== 2 ||
  !searches.every((line) => line.includes('NOT HEADER X-Spam-Flag "YES" NOT HEADER X-Spam-Status "Yes" NOT SUBJECT "*****SPAM*****"'))
)
  throw new Error("Inbox and unread IMAP searches must both exclude marked spam.");
if (
  !calls.some((line) => /^EXAMINE/i.test(line)) ||
  !calls.some((line) => /BODY\.PEEK\[\]/i.test(line)) ||
  calls.some((line) => /(^| )STORE( |$)|^SELECT\b|EXPUNGE|DELETE/i.test(line))
)
  throw new Error(`Unexpected IMAP commands: ${calls.join("; ")}`);
console.log("IMAP fixture confirmed EXAMINE and BODY.PEEK without STORE, SELECT or deletion.");
