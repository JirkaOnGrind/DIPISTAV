<?php
declare(strict_types=1);
require_once __DIR__ . '/mail-lib.php';
$mailboxAutoload = __DIR__ . '/vendor/autoload.php';
if (!is_file($mailboxAutoload)) $mailboxAutoload = dirname(__DIR__, 2) . '/vendor/autoload.php';
if (is_file($mailboxAutoload)) require_once $mailboxAutoload;

// A separate mailbox: no entries, inquiry statuses or notification flows are changed.
function mailboxAuth(array $config, array $headers, callable $db): array {
    if (isset($headers['origin']) && !in_array($headers['origin'], $config['allowed_origins'] ?? [], true))
        throw new MailRequestError(403, 'Nepovolený původ požadavku.');
    if (!preg_match('/^Bearer (\S+)$/D', $headers['authorization'] ?? '', $matches))
        throw new MailRequestError(401, 'Přihlaste se do administrace.');
    $user = $db('/auth/v1/user', 'GET', null, $matches[1]);
    if (!mailUuid($user['id'] ?? null)) throw new MailRequestError(401, 'Přihlaste se znovu.');
    if (!$db('/rest/v1/admin_users?user_id=eq.' . $user['id'] . '&select=user_id'))
        throw new MailRequestError(403, 'Tento účet nemá oprávnění administrátora.');
    return $user;
}

function mailboxKey($value): string {
    if (!is_string($value) || !preg_match('/^[1-9][0-9]{0,9}:[1-9][0-9]{0,9}$/D', $value))
        throw new MailRequestError(400, 'Neplatný odkaz na zprávu.');
    return $value;
}

function mailboxHeader(string $value): string {
    $result = function_exists('iconv_mime_decode') ? (@iconv_mime_decode($value, ICONV_MIME_DECODE_CONTINUE_ON_ERROR, 'UTF-8') ?: $value) : $value;
    return trim(preg_replace('/[\x00-\x1f\x7f]/', ' ', $result));
}

function mailboxAddress(array $addresses): array {
    // Never turn an ambiguous address list or a group into a reply recipient.
    if (count($addresses) !== 1) return ['email' => '', 'name' => ''];
    $address = $addresses[0];
    $email = ($address->mailbox ?? '') . '@' . ($address->host ?? '');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || preg_match('/[\x00-\x20,;<>]/', $email)) $email = '';
    return ['email' => $email, 'name' => mailboxHeader($address->personal ?? '')];
}

function mailboxMessageId($value): string {
    return is_string($value) && strlen($value) <= 250 && preg_match('/^<[^<>\s\x00-\x1f\x7f]+>$/D', $value) ? $value : '';
}

function mailboxFilename(array $parameters): string {
    $name = $parameters['filename'] ?? $parameters['name'] ?? '';
    foreach (['filename', 'name'] as $attribute) {
        $encoded = $parameters[$attribute . '*'] ?? '';
        if ($encoded === '' && isset($parameters[$attribute . '*0*'])) {
            for ($index = 0; $index < 20 && isset($parameters[$attribute . '*' . $index . '*']); $index++)
                $encoded .= $parameters[$attribute . '*' . $index . '*'];
        }
        if ($encoded !== '' && preg_match("/^([^']*)'[^']*'(.*)$/sD", $encoded, $matches)) {
            $name = rawurldecode($matches[2]);
            if ($matches[1] !== '' && strtoupper($matches[1]) !== 'UTF-8' && function_exists('iconv'))
                $name = @iconv($matches[1], 'UTF-8//IGNORE', $name) ?: $name;
            break;
        }
    }
    return $name;
}

function mailboxSettings(array $config): bool {
    return ($config['mailbox_enabled'] ?? false) === true && !empty($config['imap_password']);
}

require_once __DIR__ . '/mailbox-imap.php';

function mailboxReply(array $config, array $payload, array $user, callable $db, callable $message, callable $transport): array {
    // Reuse existing text/attachment validation, without creating a fictitious inquiry.
    $validated = mailValidate(array_merge($payload, ['entryId' => '00000000-0000-4000-8000-000000000000']));
    $key = mailboxKey($payload['key'] ?? null);
    if (($config['enabled'] ?? false) !== true) throw new MailRequestError(503, 'Odesílání ještě není aktivované.');
    // Resolve recipient on the server from the source message, never from browser input.
    $source = $message($key);
    $recipient = $source['replyTo'];
    if (!$recipient || !filter_var($recipient, FILTER_VALIDATE_EMAIL) || preg_match('/[\x00-\x20,;<>]/', $recipient))
        throw new MailRequestError(400, 'Zpráva nemá jednoznačnou adresu pro odpověď.');
    $reservation = $db('/rest/v1/rpc/reserve_mailbox_reply', 'POST', [
        'p_request_id' => $validated['requestId'], 'p_source_key' => $key, 'p_author_id' => $user['id'],
        'p_author_email' => $user['email'] ?? 'Administrátor', 'p_recipient' => $recipient,
        'p_subject' => $validated['subject'], 'p_body' => $validated['body'], 'p_attachments' => mailMetadata($validated['files']),
    ]);
    $reply = $reservation['message'];
    if (!$reservation['claimed']) return $reply;
    $threadId = mailboxMessageId($source['messageId'] ?? '');
    $threadTransport = function ($to, $subject, $body, $headers) use ($threadId, $transport) {
        if ($threadId !== '') $headers .= "\nIn-Reply-To: " . $threadId . "\nReferences: " . $threadId;
        return $transport($to, $subject, $body, $headers);
    };
    $status = mailSend($reply['recipient'], $reply['subject'], $reply['body'], $reply['request_id'], $validated['files'], $threadTransport);
    try {
        $saved = $db('/rest/v1/mailbox_replies?id=eq.' . $reply['id'], 'PATCH', ['status' => $status]);
        if (!$saved) throw new RuntimeException('No result');
        return $saved[0];
    } catch (Throwable $error) { $reply['status'] = 'unknown'; return $reply; }
}

function mailboxHandle(array $config, string $action, string $method, array $headers, array $query, string $raw, callable $db, callable $open, callable $transport): array {
    if (!in_array($action, ['status', 'messages', 'message', 'attachment', 'history', 'reply', 'trash', 'read', 'unread'], true)) throw new MailRequestError(404, 'Endpoint neexistuje.');
    if ($method !== (in_array($action, ['reply', 'trash', 'read'], true) ? 'POST' : 'GET')) throw new MailRequestError(405, 'Nepovolený požadavek.');
    $user = mailboxAuth($config, $headers, $db);
    if ($action === 'status') return ['configured' => mailboxSettings($config) && class_exists(\Webklex\PHPIMAP\ClientManager::class), 'sending' => ($config['enabled'] ?? false) === true,
        'reason' => !class_exists(\Webklex\PHPIMAP\ClientManager::class) ? 'Chybí knihovna pro čtení pošty.' : (!mailboxSettings($config) ? 'Přístup ke schránce ještě není nastavený.' : ''), 'sender' => DIPISTAV_SENDER];
    if ($action === 'trash') {
        if (strlen($raw) > 1024) throw new MailRequestError(413, 'Požadavek je příliš velký.');
        if (strpos($headers['content-type'] ?? '', 'application/json') !== 0) throw new MailRequestError(415, 'Požadavek musí obsahovat JSON.');
        $payload = json_decode($raw, true);
        $key = mailboxKey($payload['key'] ?? null);
        if (!is_bool($payload['deleted'] ?? null)) throw new MailRequestError(400, 'Neplatný stav zprávy.');
        return $db('/rest/v1/rpc/set_mailbox_deleted', 'POST', ['p_source_key' => $key, 'p_deleted' => $payload['deleted']]);
    }
    if ($action === 'read') {
        if (strlen($raw) > 1024) throw new MailRequestError(413, 'Požadavek je příliš velký.');
        if (strpos($headers['content-type'] ?? '', 'application/json') !== 0) throw new MailRequestError(415, 'Požadavek musí obsahovat JSON.');
        $payload = json_decode($raw, true);
        $key = mailboxKey($payload['key'] ?? null);
        return $db('/rest/v1/rpc/mark_mailbox_read', 'POST', ['p_source_key' => $key]);
    }
    if ($action === 'unread') {
        $state = mailboxState($db);
        return ['count' => $open()->unread(array_merge($state['deleted'], $state['read']))];
    }
    if ($action === 'history') {
        $key = mailboxKey($query['key'] ?? null);
        return ['messages' => $db('/rest/v1/mailbox_replies?source_key=eq.' . rawurlencode($key) . '&order=created_at.desc&limit=100')];
    }
    if ($action === 'reply') {
        if (strlen($raw) > DIPISTAV_REQUEST_LIMIT) throw new MailRequestError(413, 'Zpráva je příliš velká.');
        if (strpos($headers['content-type'] ?? '', 'application/json') !== 0) throw new MailRequestError(415, 'Požadavek musí obsahovat JSON.');
        $payload = json_decode($raw, true);
        if (!is_array($payload)) throw new MailRequestError(400, 'Neplatný JSON.');
        // Validate before connecting to IMAP.
        mailboxKey($payload['key'] ?? null);
        mailValidate(array_merge($payload, ['entryId' => '00000000-0000-4000-8000-000000000000']));
        return mailboxReply($config, $payload, $user, $db, function ($key) use ($open) { return $open()->message($key); }, $transport);
    }
    if ($action === 'messages') {
        $page = filter_var($query['page'] ?? 1, FILTER_VALIDATE_INT);
        if ($page === false || !is_string($query['q'] ?? '')) throw new MailRequestError(400, 'Neplatné hledání.');
        $folder = $query['folder'] ?? 'inbox';
        if (!in_array($folder, ['inbox', 'deleted', 'spam'], true)) throw new MailRequestError(400, 'Neplatná složka.');
        $state = mailboxState($db);
        $result = $open()->messages($page, $query['q'] ?? '', $state['deleted'], $folder === 'deleted', $folder === 'spam');
        $read = array_fill_keys($state['read'], true);
        foreach ($result['messages'] as &$item) if (isset($read[$item['key']])) $item['unread'] = false;
        unset($item);
        return $result;
    }
    $key = mailboxKey($query['key'] ?? null);
    if ($action === 'message') return $open()->message($key);
    $section = $query['section'] ?? '';
    if (!is_string($section) || !preg_match('/^[1-9][0-9]*(\.[1-9][0-9]*){0,15}$/D', $section)) throw new MailRequestError(400, 'Neplatná příloha.');
    return $open()->attachment($key, $section);
}

// Fetch every marker before pagination; read/deleted states may span many pages.
function mailboxState(callable $db): array {
    $state = ['read' => [], 'deleted' => []];
    for ($offset = 0; ; $offset += 1000) {
        $rows = $db('/rest/v1/mailbox_message_state?select=source_key,read_at,deleted_at&order=source_key&limit=1000&offset=' . $offset);
        foreach ($rows as $row) {
            if (!empty($row['read_at'])) $state['read'][] = $row['source_key'];
            if (!empty($row['deleted_at'])) $state['deleted'][] = $row['source_key'];
        }
        if (count($rows) < 1000) break;
    }
    return $state;
}
