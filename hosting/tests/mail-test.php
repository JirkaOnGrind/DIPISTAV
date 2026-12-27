<?php
declare(strict_types=1);
require __DIR__ . '/../public/api/mail-lib.php';
$checks = 0;
function check($condition, string $label): void {
    global $checks;
    if (!$condition) throw new RuntimeException($label);
    $checks++;
}
function fails(callable $action, int $status): void {
    try { $action(); } catch (MailRequestError $error) { check($error->httpStatus === $status, 'HTTP error'); return; }
    throw new RuntimeException('Expected failure');
}
$id = 'd5cc532a-795d-49d8-9ce7-07f3f421133e';
$requestId = 'a4c0f74d-5daa-4312-9887-08cb3417d300';
$userId = 'a4c0f74d-5daa-4312-9887-08cb3417d301';
$config = ['enabled' => true, 'webhook_secret' => str_repeat('a', 64), 'allowed_origins' => ['https://dipistav.cz']];
$payload = ['entryId' => $id, 'requestId' => $requestId, 'subject' => 'Nabídka · DIPISTAV', 'body' => "Dobrý den,\nCena je 25 000 Kč."];
$pdf = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n";
$payload['attachments'] = [['name' => 'nabídka.pdf', 'contentType' => 'text/plain', 'content' => base64_encode($pdf)]];
$headers = ['authorization' => 'Bearer valid', 'content-type' => 'application/json', 'origin' => 'https://dipistav.cz'];
$rows = [];
$notifications = [];
$sent = [];
$nonAdmin = false;
$persistFailure = false;
$db = function ($path, $method = 'GET', $body = null, $token = null) use (&$rows, &$notifications, &$nonAdmin, &$persistFailure, $id, $userId) {
    if ($path === '/auth/v1/user') {
        if ($token !== 'valid') throw new MailRequestError(401, 'Invalid token');
        return ['id' => $userId, 'email' => 'admin@example.com'];
    }
    if (strpos($path, '/rest/v1/admin_users?') === 0) return $nonAdmin ? [] : [['user_id' => $userId]];
    if ($path === '/rest/v1/rpc/reserve_admin_message') {
        $key = $body['p_request_id'];
        if (isset($rows[$key])) {
            if ($rows[$key]['attachments'] !== $body['p_attachments']) throw new MailRequestError(409, 'Conflict');
            return ['claimed' => false, 'message' => $rows[$key]];
        }
        $row = ['id' => $key, 'request_id' => $key, 'entry_id' => $id, 'recipient' => 'customer@example.com',
            'subject' => $body['p_subject'], 'body' => $body['p_body'], 'attachments' => $body['p_attachments'], 'status' => 'sending'];
        $rows[$key] = $row;
        return ['claimed' => true, 'message' => $row];
    }
    if (strpos($path, '/rest/v1/entry_messages?') === 0) {
        if ($persistFailure) throw new RuntimeException('Database outage');
        $key = substr($path, strlen('/rest/v1/entry_messages?id=eq.'));
        $rows[$key] = array_merge($rows[$key], $body);
        return [$rows[$key]];
    }
    if (strpos($path, '/rest/v1/entries?') === 0) return [['id' => $id, 'reference' => 'PP-2026-TEST', 'flow' => 'pergola_inquiry',
        'first_name' => 'Jan', 'last_name' => 'Novák', 'email' => 'customer@example.com', 'phone' => '777123456', 'title' => 'Pergola', 'items' => ['Pergola 3 × 4 m']]];
    if ($path === '/rest/v1/rpc/reserve_entry_notification') {
        $kind = $body['p_kind'];
        if (isset($notifications[$kind])) return ['claimed' => false, 'message' => $notifications[$kind]];
        $notifications[$kind] = ['id' => $kind === 'customer' ? 'a4c0f74d-5daa-4312-9887-08cb3417d302' : 'a4c0f74d-5daa-4312-9887-08cb3417d303', 'status' => 'sending'];
        return ['claimed' => true, 'message' => $notifications[$kind]];
    }
    if (strpos($path, '/rest/v1/entry_notifications?') === 0) {
        foreach ($notifications as &$row) if (strpos($path, $row['id']) !== false) $row['status'] = $body['status'];
        return [];
    }
    throw new RuntimeException('Unexpected database call');
};
$transport = function (...$args) use (&$sent) { $sent[] = $args; return true; };
$handle = function ($body = null, $extraHeaders = []) use ($config, $headers, $db, $transport, $payload) {
    return mailHandle($config, '/api/admin-mail/send', 'POST', array_merge($headers, $extraHeaders), json_encode($body ?? $payload), $db, $transport);
};
fails(function () use ($handle) { $handle(null, ['authorization' => '']); }, 401);
fails(function () use ($handle) { $handle(null, ['authorization' => 'Bearer expired']); }, 401);
$nonAdmin = true;
fails(function () use ($handle) { $handle(); }, 403);
$nonAdmin = false;
fails(function () use ($handle) { $handle(null, ['origin' => 'https://evil.example']); }, 403);
fails(function () use ($handle, $payload) { $handle(array_merge($payload, ['subject' => "Hello\r\nBcc: attacker@example.com"])); }, 400);
fails(function () use ($handle, $payload) { $handle(array_merge($payload, ['attachments' => [['name' => 'payload.pdf', 'content' => base64_encode('<?php echo 1;')]]])); }, 400);
fails(function () use ($handle, $payload) { $handle(array_merge($payload, ['attachments' => [['name' => "file.pdf\nBcc: bad", 'content' => 'AAAA']]])); }, 400);
fails(function () use ($handle, $payload) { $handle(array_merge($payload, ['attachments' => [['name' => 'huge.pdf', 'content' => base64_encode('%PDF-' . str_repeat('x', DIPISTAV_ATTACHMENT_LIMIT))]]])); }, 413);
check(count($sent) === 0, 'Nothing sent before validation');
$result = $handle(array_merge($payload, ['recipient' => 'attacker@example.com', 'from' => 'attacker@example.com']));
check($result['status'] === 'accepted', 'Accepted');
check($sent[0][0] === 'customer@example.com', 'Recipient from database');
check(strpos($sent[0][3], 'From: DIPISTAV <info@dipistav.cz>') !== false, 'Fixed sender');
check(strpos($sent[0][2], 'filename*=UTF-8\'\'nab%C3%ADdka.pdf') !== false, 'UTF-8 filename');
check(strpos($sent[0][2], base64_encode($pdf)) !== false, 'Attachment body');
check($result['attachments'][0]['contentType'] === 'application/pdf', 'Server-detected type');
check(!isset($result['attachments'][0]['bytes']), 'History excludes file bytes');
$handle();
check(count($sent) === 1, 'Duplicate request sends once');
$changed = $payload;
$changed['attachments'][0]['content'] = base64_encode($pdf . '\nchanged');
fails(function () use ($handle, $changed) { $handle($changed); }, 409);
$new = $payload;
$new['requestId'] = 'a4c0f74d-5daa-4312-9887-08cb3417d304';
$persistFailure = true;
check($handle($new)['status'] === 'unknown', 'Persist failure is uncertain');
$persistFailure = false;
$timestamp = (string)time();
$raw = json_encode(['entryId' => $id]);
$signed = ['content-type' => 'application/json', 'x-mail-timestamp' => $timestamp,
    'x-mail-signature' => hash_hmac('sha256', $timestamp . '.' . $raw, $config['webhook_secret'])];
fails(function () use ($config, $raw, $db, $transport) { mailHandle($config, '/api/admin-mail/notify', 'POST', [], $raw, $db, $transport); }, 401);
$before = count($sent);
$notify = mailHandle($config, '/api/admin-mail/notify', 'POST', $signed, $raw, $db, $transport);
check($notify === ['customer' => 'accepted', 'staff' => 'accepted'], 'Both notifications accepted');
check(count($sent) === $before + 2, 'Two notifications');
check($sent[$before][0] === 'customer@example.com' && $sent[$before + 1][0] === 'info@dipistav.cz', 'Notification recipients');
check(strpos(base64_decode(str_replace("\n", '', $sent[$before][2])), 'do dvou pracovních dnů') !== false, 'Business-day promise');
check(iconv_mime_decode($sent[$before][1], 0, 'UTF-8') === 'Potvrzení poptávky: Pergola · DIPISTAV', 'Customer subject names the pergola');
check(iconv_mime_decode($sent[$before + 1][1], 0, 'UTF-8') === 'Nová poptávka: Pergola · DIPISTAV', 'Staff subject names the pergola');
foreach (array_slice($sent, $before, 2) as $message) {
    $text = base64_decode(str_replace("\n", '', $message[2]));
    check(strpos($text, 'PP-2026-TEST') === false, 'No technical reference in notification body');
    check(strpos($text, '• Pergola 3 × 4 m') !== false, 'Notification includes configuration');
}
$order = ['flow' => 'order', 'title' => 'Stavební řezivo a palivo', 'items' => ['Trámy · 10 ks', 'Prkna · 20 ks', 'Trámy · 5 ks']];
check(mailEntryTitle($order) === 'Trámy, Prkna', 'Unique product names without quantities');
check(mailEntryTitle(array_merge($order, ['items' => []])) === $order['title'], 'Empty items use title');
check(mailEntryTitle(array_merge($order, ['items' => [str_repeat('Ž', 200)]])) === str_repeat('Ž', 117) . '…', 'UTF-8 title truncation');
$orderDb = function ($path, $method = 'GET', $body = null, $token = null) use ($db, $order) {
    $result = $db($path, $method, $body, $token);
    if (strpos($path, '/rest/v1/entries?') === 0) return [array_merge($result[0], $order)];
    return $result;
};
mailHandle($config, '/api/admin-mail/notify', 'POST', $signed, $raw, $db, $transport);
check(count($sent) === $before + 2, 'Webhook replay does not resend');
$notifications = [];
$beforeOrder = count($sent);
mailNotifications($id, $orderDb, $transport);
check(iconv_mime_decode($sent[$beforeOrder][1], 0, 'UTF-8') === 'Potvrzení objednávky: Trámy, Prkna · DIPISTAV', 'Order subject names products');
check(iconv_mime_decode($sent[$beforeOrder + 1][1], 0, 'UTF-8') === 'Nová objednávka: Trámy, Prkna · DIPISTAV', 'Staff order subject names products');
check(strpos(base64_decode($sent[$beforeOrder][2]), '• Prkna · 20 ks') !== false, 'Order confirmation lists products');
$signed['x-mail-timestamp'] = (string)(time() - 600);
fails(function () use ($config, $signed, $raw, $db, $transport) { mailHandle($config, '/api/admin-mail/notify', 'POST', $signed, $raw, $db, $transport); }, 401);
check(mailSend('bad address', 'Subject', 'Text', $requestId, [], $transport) === 'failed', 'Invalid stored recipient');
check(mailSend('customer@example.com', 'Subject', 'Text', $requestId, [], function () { return false; }) === 'failed', 'Mail rejection');
check(mailSend('customer@example.com', 'Subject', 'Text', $requestId, [], function () { throw new RuntimeException('Timeout'); }) === 'unknown', 'Uncertain transport');
echo "PHP mail: $checks checks passed; no real messages sent.\n";
