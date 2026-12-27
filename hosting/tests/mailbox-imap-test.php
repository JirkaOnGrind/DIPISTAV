<?php
declare(strict_types=1);
require __DIR__ . '/../public/api/mailbox-lib.php';
if (extension_loaded('imap')) throw new RuntimeException('Test requires PHP without ext-imap.');
if (!class_exists(\Webklex\PHPIMAP\ClientManager::class)) throw new RuntimeException('Run composer install in hosting first.');

$raw = "From: DIPISTAV <info@dipistav.cz>\r\nReply-To: Jana <customer@example.com>\r\nSubject: =?UTF-8?B?RG90YXog4oCTIG7DoWJpZGth?=\r\nDate: Tue, 27 Oct 2026 10:00:00 +0100\r\nMessage-ID: <source@example.com>\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=demo\r\n\r\n--demo\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . base64_encode('Dobrý den') . "\r\n--demo\r\nContent-Type: application/pdf; name=\"nabidka.pdf\"\r\nContent-Disposition: attachment; filename=\"nabidka.pdf\"\r\nContent-Transfer-Encoding: base64\r\n\r\n" . base64_encode('%PDF-fake-test') . "\r\n--demo--\r\n";
class ResponseFake { private $data; function __construct($data) { $this->data = $data; } function validatedData() { return $this->data; } }
class ProtocolFake {
    public $raw; public $calls = []; public $searchQuery = ''; public $uids = [7];
    function __construct($raw) { $this->raw = $raw; }
    function examineFolder($name) { $this->calls[] = 'EXAMINE'; if ($name !== 'INBOX') throw new RuntimeException('Folder'); return new ResponseFake(['uidvalidity' => 42]); }
    function search($params, $sequence) {
        $this->calls[] = 'SEARCH'; $this->searchQuery = $params[0];
        if (strpos($params[0], 'OR HEADER X-Spam-Flag') !== false) {
            $spam = preg_match('/^X-Spam-(?:Flag|Status): yes\b/im', $this->raw) || strpos($this->raw, '*****SPAM*****') !== false;
            return new ResponseFake($spam ? $this->uids : []);
        }
        $spam = (strpos($params[0], 'NOT HEADER X-Spam-Flag "YES"') !== false && preg_match('/^X-Spam-Flag: yes\b/im', $this->raw))
            || (strpos($params[0], 'NOT HEADER X-Spam-Status "Yes"') !== false && preg_match('/^X-Spam-Status: yes\b/im', $this->raw))
            || (strpos($params[0], 'NOT SUBJECT "*****SPAM*****"') !== false && strpos($this->raw, '*****SPAM*****') !== false);
        return new ResponseFake($spam ? [] : $this->uids);
    }
    function headers($uids, $rfc, $sequence) { $this->calls[] = 'HEADERS'; $items = []; foreach ($uids as $uid) if ($uid === 7) $items[$uid] = explode("\r\n\r\n", $this->raw, 2)[0] . "\r\n"; return new ResponseFake($items); }
    function flags($uids, $sequence) { $this->calls[] = 'FLAGS'; return new ResponseFake([7 => []]); }
    function sizes($uids, $sequence) { $this->calls[] = 'SIZES'; return new ResponseFake([7 => strlen($this->raw)]); }
    function fetch($items, $uids, $end, $sequence) { $this->calls[] = 'FETCH'; if ($items !== ['UID', 'BODY.PEEK[]']) throw new RuntimeException('Unsafe fetch'); return new ResponseFake([7 => ['UID' => 7, 'BODY[]' => $this->raw]]); }
}
class ClientFake {
    public $protocol; public $closed = false; private $config;
    function __construct($raw) { $this->protocol = new ProtocolFake($raw); $this->config = \Webklex\PHPIMAP\Config::make(); }
    function getConnection() { return $this->protocol; }
    function getConfig() { return $this->config; }
    function disconnect() { $this->closed = true; }
}
$checks = 0;
function check($value, string $label): void { global $checks; if (!$value) throw new RuntimeException($label); $checks++; }
function fails(callable $fn, int $status): void { try { $fn(); } catch (MailRequestError $error) { check($error->httpStatus === $status, 'HTTP error'); return; } throw new RuntimeException('Expected failure'); }
$client = new ClientFake($raw);
$mailbox = new DipistavMailbox(['mailbox_enabled' => true, 'imap_password' => 'fake'], $client);
$list = $mailbox->messages(1, 'test" OTHER \\');
check(count($list['messages']) === 1 && $list['messages'][0]['key'] === '42:7', 'UID identity');
$spamFilter = 'NOT HEADER X-Spam-Flag "YES" NOT HEADER X-Spam-Status "Yes" NOT SUBJECT "*****SPAM*****"';
check($client->protocol->searchQuery === 'CHARSET UTF-8 TEXT "test\\" OTHER \\\\" ' . $spamFilter, 'Escaped IMAP search with spam excluded');
check($mailbox->messages(1, '', ['42:7'])['total'] === 0, 'Deleted mail excluded from inbox');
check($mailbox->messages(1, '', ['42:7'], true)['messages'][0]['key'] === '42:7', 'Deleted mail remains readable in trash');
check($mailbox->messages(1, '', ['41:7'])['total'] === 1, 'Old UIDVALIDITY cannot hide a new message');
check($mailbox->messages(2, '', [], false)['page'] === 1, 'Page is clamped after deletion');
check($mailbox->unread([]) === 1, 'Unread count across whole inbox');
check($client->protocol->searchQuery === 'UNSEEN ' . $spamFilter, 'Unread search excludes spam without fetching bodies');
check($mailbox->unread(['42:7']) === 0, 'Read and deleted markers excluded');
check($mailbox->unread(['41:7']) === 1, 'Old UIDVALIDITY cannot hide unread mail');
$message = $mailbox->message('42:7');
check($message['replyTo'] === 'customer@example.com', 'Reply-To parsed');
check($message['body'] === 'Dobrý den', 'Real MIME text parser');
check($message['attachments'][0]['name'] === 'nabidka.pdf', 'Real MIME attachment parser');
check(base64_decode($mailbox->attachment('42:7', '1')['content']) === '%PDF-fake-test', 'Real MIME attachment bytes');
check(!in_array('STORE', $client->protocol->calls, true), 'No IMAP flag writes');
fails(function () use ($mailbox) { $mailbox->message('41:7'); }, 409);
fails(function () use ($mailbox) { $mailbox->message('42:8'); }, 404);
fails(function () use ($mailbox) { $mailbox->attachment('42:7', '9'); }, 404);
fails(function () use ($mailbox) { $mailbox->messages(0, ''); }, 400);
$client->protocol->uids = range(1, 30);
check($mailbox->unread(['42:7']) === 29, 'Unread count includes messages beyond first page');
$deletedKeys = array_map(function ($uid) { return '42:' . $uid; }, range(8, 30));
$filtered = $mailbox->messages(1, '', $deletedKeys);
check($filtered['total'] === 7 && $filtered['pages'] === 1 && count($filtered['messages']) === 1, 'Trash filtering happens before pagination and metadata fetch');
check($mailbox->messages(1, '', $deletedKeys, true)['total'] === 23, 'Trash totals count only deleted messages');
unset($mailbox); check($client->closed, 'Connection closed');
$html = "From: Petr <petr@example.com>\r\nSubject: Dotaz\r\nDate: Tue, 27 Oct 2026 10:00:00 +0100\r\nMessage-ID: <direct@example.com>\r\nMIME-Version: 1.0\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n<style>bad</style><script>alert(1)</script><p>Dobrý den</p><img src=\"https://tracker.example/\">";
$direct = new ClientFake($html);
$box = new DipistavMailbox(['mailbox_enabled' => true, 'imap_password' => 'fake'], $direct);
$directMessage = $box->message('42:7');
check($directMessage['replyTo'] === 'petr@example.com', 'Direct sender is used when Reply-To is absent');
check($directMessage['body'] === 'Dobrý den', 'HTML scripts and tracking image removed');
check(strpos($directMessage['html'], '<p>Dobrý den</p>') !== false, 'HTML retained for isolated reader');
unset($box);
$resetHtml = '<h1>Reset your password</h1><p>Choose a new password.</p><p><a href="https://auth.example/verify?token=demo&amp;type=recovery">Reset password</a></p><div>&#x20; &nbsp; &#8203;</div><div>   </div><p>Ignore if not requested.</p>';
$resetRaw = preg_replace('/<style>.*$/s', $resetHtml, $html);
$box = new DipistavMailbox(['mailbox_enabled' => true, 'imap_password' => 'fake'], new ClientFake($resetRaw));
$reset = $box->message('42:7');
check($reset['html'] === $resetHtml, 'HTML button and escaped query preserved');
check(strpos($reset['body'], 'Reset password (https://auth.example/verify?token=demo&type=recovery)') !== false, 'HTML fallback retains full reset URL');
check(strpos($reset['body'], "\n\n\n") === false && strpos($reset['body'], "\xc2\xa0") === false, 'HTML whitespace and entities normalized');
unset($box);
$alternative = preg_replace('/Content-Type: text\/html; charset=UTF-8\r\n\r\n.*$/s', "Content-Type: multipart/alternative; boundary=reset\r\n\r\n--reset\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nPlain fallback\r\n--reset\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n$resetHtml\r\n--reset--\r\n", $html);
$box = new DipistavMailbox(['mailbox_enabled' => true, 'imap_password' => 'fake'], new ClientFake($alternative));
$reset = $box->message('42:7');
check(trim($reset['body']) === 'Plain fallback' && $reset['html'] === $resetHtml, 'Multipart retains both plain text and formatted HTML');
unset($box);
foreach (["X-Spam-Flag: YES\r\n", "X-Spam-Status: Yes, score=6.9 required=5.0\r\n", "Subject: *****SPAM***** Hosting\r\n"] as $spamHeader) {
    $spamRaw = $spamHeader . preg_replace('/^Subject:.*\r\n/m', '', $raw);
    $spamClient = new ClientFake($spamRaw);
    $box = new DipistavMailbox(['mailbox_enabled' => true, 'imap_password' => 'fake'], $spamClient);
    check($box->messages(1, '')['total'] === 0, 'Spam excluded before pagination');
    check($box->messages(1, 'Hosting')['total'] === 0, 'Search cannot reveal spam');
    check($box->messages(1, '', [], false, true)['total'] === 1, 'Spam folder includes flagged messages');
    check($box->messages(1, 'Hosting', [], false, true)['total'] === 1, 'Spam folder supports search');
    check($box->messages(1, '', ['42:7'], false, true)['total'] === 0, 'Deleted spam leaves spam folder');
    check($box->messages(1, '', ['42:7'], true)['messages'][0]['spam'] === true, 'Trash retains spam classification');
    check($box->unread([]) === 0, 'Spam excluded from unread badge');
    $preview = $box->message('42:7');
    check($preview['spam'] && $preview['body'] === 'Dobrý den', 'Spam text remains readable');
    check($preview['html'] === '' && $preview['attachments'] === [], 'Spam excludes HTML and attachment downloads');
    $spamClient->protocol->calls = [];
    fails(function () use ($box) { $box->attachment('42:7', '1'); }, 403);
    check(!in_array('FETCH', $spamClient->protocol->calls, true), 'Blocked attachment request never fetches body');
    unset($box);
}
$cleanClient = new ClientFake("X-Spam-Flag: NO\r\nX-Spam-Status: No, score=0.1\r\n" . $raw);
$box = new DipistavMailbox(['mailbox_enabled' => true, 'imap_password' => 'fake'], $cleanClient);
check($box->messages(1, '')['total'] === 1 && $box->unread([]) === 1, 'Non-spam mail remains visible and counted');
check($box->message('42:7')['body'] === 'Dobrý den', 'Non-spam mail remains readable');
check($box->messages(1, '', [], false, true)['total'] === 0, 'Spam folder excludes clean mail');
unset($box);
$box = new DipistavMailbox(['mailbox_enabled' => true, 'imap_password' => 'fake'], new ClientFake("X-Spam-Flag: YES\r\n" . $html));
$preview = $box->message('42:7');
check($preview['body'] === 'Dobrý den' && $preview['html'] === '' && $preview['attachments'] === [], 'HTML-only spam returns passive text only');
unset($box);
echo "Mailbox IMAP adapter: $checks checks passed (real MIME parser, fake IMAP).\n";
