<?php
declare(strict_types=1);
require __DIR__ . '/../public/api/mailbox-lib.php';
$checks = 0;
function check($value, string $label): void { global $checks; if (!$value) throw new RuntimeException($label); $checks++; }
function fails(callable $action, int $status): void {
    try { $action(); } catch (MailRequestError $error) { check($error->httpStatus === $status, 'Expected HTTP ' . $status . ', got ' . $error->httpStatus); return; }
    throw new RuntimeException('Expected HTTP ' . $status);
}
$user = ['id' => 'a4c0f74d-5daa-4312-9887-08cb3417d301', 'email' => 'admin@example.com'];
$config = ['enabled' => true, 'mailbox_enabled' => true, 'imap_password' => 'fake', 'allowed_origins' => ['https://dipistav.cz']];
$headers = ['authorization' => 'Bearer valid', 'origin' => 'https://dipistav.cz', 'content-type' => 'application/json'];
$rows = []; $sent = []; $opened = 0; $admin = true; $persist = true;
$source = ['replyTo' => 'contact@example.com', 'messageId' => '<original@example.com>'];
$payload = ['key' => '42:7', 'requestId' => 'a4c0f74d-5daa-4312-9887-08cb3417d300', 'subject' => 'Re: Dotaz', 'body' => 'Dobrý den', 'recipient' => 'attacker@example.com'];
$db = function ($path, $method = 'GET', $body = null, $token = null) use (&$rows, &$admin, &$persist, $user) {
    if ($path === '/auth/v1/user') { if ($token !== 'valid') throw new MailRequestError(401, 'Invalid token'); return $user; }
    if (strpos($path, '/rest/v1/admin_users?') === 0) return $admin ? [$user] : [];
    if ($path === '/rest/v1/rpc/mark_mailbox_read') return ['key' => $body['p_source_key']];
    if (strpos($path, '/rest/v1/mailbox_message_state?') === 0) return [['source_key' => '42:7', 'read_at' => '2026-11-03', 'deleted_at' => null]];
    if ($path === '/rest/v1/rpc/set_mailbox_deleted') return ['key' => $body['p_source_key'], 'deleted' => $body['p_deleted']];
    if ($path === '/rest/v1/rpc/reserve_mailbox_reply') {
        $id = $body['p_request_id'];
        if (isset($rows[$id])) return ['claimed' => false, 'message' => $rows[$id]];
        $row = ['id' => $id, 'request_id' => $id, 'recipient' => $body['p_recipient'], 'subject' => $body['p_subject'], 'body' => $body['p_body'], 'status' => 'sending'];
        $rows[$id] = $row;
        return ['claimed' => true, 'message' => $row];
    }
    if (strpos($path, '/rest/v1/mailbox_replies?id=eq.') === 0) {
        if (!$persist) throw new RuntimeException('Database outage');
        $id = substr($path, strlen('/rest/v1/mailbox_replies?id=eq.'));
        $rows[$id]['status'] = $body['status']; return [$rows[$id]];
    }
    if (strpos($path, '/rest/v1/mailbox_replies?source_key=eq.') === 0) return array_values($rows);
    throw new RuntimeException('Unexpected database request');
};
$open = function () use (&$opened, &$source) {
    $opened++;
    return new class($source) {
        private $source;
        public function __construct($source) { $this->source = $source; }
        public function unread($excluded) { return in_array('42:7', $excluded, true) ? 0 : 1; }
        public function messages($page, $query, $deleted, $trash, $spam = false) { return ['messages' => [['key' => '42:7', 'unread' => true, 'spam' => $spam]], 'pages' => 1]; }
        public function message($key) { return $this->source; }
    };
};
$transport = function (...$args) use (&$sent) { $sent[] = $args; return true; };
$handle = function ($action = 'reply', $method = 'POST', $overrides = [], $body = null, $query = []) use ($config, $headers, $db, $open, $transport, $payload) {
    return mailboxHandle($config, $action, $method, array_merge($headers, $overrides), $query, json_encode($body ?? $payload), $db, $open, $transport);
};
fails(function () use ($handle) { $handle('messages', 'GET', ['authorization' => '']); }, 401);
fails(function () use ($handle) { $handle('status', 'GET', ['authorization' => 'Bearer expired']); }, 401);
$admin = false;
fails(function () use ($handle) { $handle('history', 'GET', [], null, ['key' => '42:7']); }, 403);
$admin = true;
fails(function () use ($handle) { $handle('message', 'GET', ['origin' => 'https://evil.example']); }, 403);
fails(function () use ($handle) { $handle('reply', 'GET'); }, 405);
fails(function () use ($handle, $payload) { $handle('reply', 'POST', [], array_merge($payload, ['subject' => "a\r\nBcc: bad@example.com"])); }, 400);
fails(function () use ($handle, $payload) { $handle('reply', 'POST', [], array_merge($payload, ['key' => 'INBOX/../../'])); }, 400);
check($opened === 0 && count($sent) === 0, 'Reject invalid/auth requests before opening mailbox');
$result = $handle();
check($result['status'] === 'accepted', 'Reply accepted');
check($sent[0][0] === 'contact@example.com', 'Contact Reply-To used; client recipient ignored');
check(strpos($sent[0][3], 'In-Reply-To: <original@example.com>') !== false, 'Threading header');
check(strpos($sent[0][3], 'From: DIPISTAV <info@dipistav.cz>') !== false, 'Fixed sender');
$handle(); check(count($sent) === 1, 'Duplicate request does not resend');
$source['messageId'] = "<bad@example.com>\r\nBcc: bad@example.com";
$next = array_merge($payload, ['requestId' => 'a4c0f74d-5daa-4312-9887-08cb3417d302']);
$persist = false;
$result = $handle('reply', 'POST', [], $next);
check($result['status'] === 'unknown', 'Persistence failure is uncertain');
check(strpos($sent[1][3], 'Bcc:') === false, 'Untrusted Message-ID cannot inject headers');
$handle('reply', 'POST', [], $next); check(count($sent) === 2, 'Uncertain attempt cannot resend');
$source['replyTo'] = '';
fails(function () use ($handle, $next) { $handle('reply', 'POST', [], $next); }, 400);
fails(function () { mailboxKey('0:1'); }, 400);
check(mailboxMessageId('<valid@example.com>') === '<valid@example.com>', 'Valid message ID');
check(mailboxFilename(['filename*' => "UTF-8''nab%C3%ADdka.pdf"]) === 'nabídka.pdf', 'RFC 2231 UTF-8 filename');
check(mailboxFilename(['filename*0*' => "UTF-8''nab%C3%AD", 'filename*1*' => 'dka.pdf']) === 'nabídka.pdf', 'RFC 2231 split filename');
$beforeOpened = $opened;
$result = $handle('trash', 'POST', [], ['key' => '42:7', 'deleted' => true]);
check($result === ['key' => '42:7', 'deleted' => true], 'Soft-delete marker saved');
check($handle('trash', 'POST', [], ['key' => '42:7', 'deleted' => false])['deleted'] === false, 'Restore marker saved');
check($opened === $beforeOpened, 'Trash never writes to IMAP');
fails(function () use ($handle) { $handle('trash', 'GET'); }, 405);
fails(function () use ($handle) { $handle('trash', 'POST', [], ['key' => '42:7', 'deleted' => 'true']); }, 400);
$admin = false;
fails(function () use ($handle) { $handle('trash', 'POST', [], ['key' => '42:7', 'deleted' => true]); }, 403);
$admin = true;
check($handle('read', 'POST', [], ['key' => '42:7']) === ['key' => '42:7'], 'Read marker saved');
check($handle('unread', 'GET')['count'] === 0, 'Read markers excluded from unread count');
check($handle('messages', 'GET')['messages'][0]['unread'] === false, 'Read marker applied to list');
check($handle('messages', 'GET', [], null, ['folder' => 'spam'])['messages'][0]['spam'] === true, 'Spam folder reaches IMAP adapter');
fails(function () use ($handle) { $handle('messages', 'GET', [], null, ['folder' => 'unknown']); }, 400);
fails(function () use ($handle) { $handle('read', 'GET'); }, 405);
fails(function () use ($handle) { $handle('read', 'POST', [], ['key' => '../bad']); }, 400);
$admin = false;
fails(function () use ($handle) { $handle('read', 'POST', [], ['key' => '42:7']); }, 403);
fails(function () use ($handle) { $handle('unread', 'GET'); }, 403);
$admin = true;
echo "Mailbox: $checks checks passed (fake IMAP/database/transport, no real mail).\n";
