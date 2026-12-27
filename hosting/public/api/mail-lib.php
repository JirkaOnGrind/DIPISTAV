<?php
declare(strict_types=1);

const DIPISTAV_SENDER = 'info@dipistav.cz';
const DIPISTAV_ATTACHMENT_LIMIT = 10485760;
const DIPISTAV_REQUEST_LIMIT = 14200000;

class MailRequestError extends RuntimeException {
    public $httpStatus;
    public function __construct(int $status, string $message) {
        parent::__construct($message);
        $this->httpStatus = $status;
    }
}

require_once __DIR__ . '/newsletter-lib.php';

function mailUuid($value): bool {
    return is_string($value) && preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iD', $value) === 1;
}

function mailAttachments($attachments): array {
    if (!is_array($attachments) || count($attachments) > 20) throw new MailRequestError(400, 'Přiložte nejvýše 20 souborů PDF, JPG nebo PNG.');
    $files = [];
    $total = 0;
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    foreach ($attachments as $file) {
        $name = $file['name'] ?? null;
        $encoded = $file['content'] ?? null;
        if (!is_string($name) || strlen($name) > 240 || preg_match('/[\x00-\x1f\x7f\/\\\\]/', $name)
            || !preg_match('/\.(pdf|jpe?g|png)$/iD', $name) || !is_string($encoded)
            || preg_match('/[^A-Za-z0-9+\/=]/', $encoded)) {
            throw new MailRequestError(400, 'Neplatná příloha. Vyberte PDF, JPG nebo PNG.');
        }
        if (strlen($encoded) > 13981016) throw new MailRequestError(413, 'Přílohy mohou mít dohromady nejvýše 10 MB.');
        $bytes = base64_decode($encoded, true);
        if ($bytes === false || $bytes === '') throw new MailRequestError(400, 'Příloha je prázdná nebo poškozená.');
        $total += strlen($bytes);
        if ($total > DIPISTAV_ATTACHMENT_LIMIT) throw new MailRequestError(413, 'Přílohy mohou mít dohromady nejvýše 10 MB.');
        $extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));
        $type = $extension === 'pdf' ? 'application/pdf' : ($extension === 'png' ? 'image/png' : 'image/jpeg');
        if ($finfo->buffer($bytes) !== $type
            || ($type === 'application/pdf' && substr($bytes, 0, 5) !== '%PDF-')
            || ($type !== 'application/pdf' && @getimagesizefromstring($bytes) === false)) {
            throw new MailRequestError(400, 'Obsah přílohy neodpovídá PDF, JPG nebo PNG.');
        }
        $files[] = ['name' => $name, 'contentType' => $type, 'size' => strlen($bytes), 'sha256' => hash('sha256', $bytes), 'bytes' => $bytes];
    }
    return $files;
}

function mailMetadata(array $files): array {
    return array_map(function ($file) { unset($file['bytes']); return $file; }, $files);
}

function mailValidateText(array $payload): void {
    foreach (['subject' => 200, 'body' => 20000] as $key => $limit) {
        $text = $payload[$key] ?? null;
        if (!is_string($text) || trim($text) === '' || !preg_match('//u', $text)
            || preg_match_all('/./us', $text) > $limit || strpos($text, "\0") !== false
            || ($key === 'subject' && preg_match('/[\r\n]/', $text))
            || preg_match('/\{\{[^{}]*\}\}/', $text))
            throw new MailRequestError(400, 'Zkontrolujte předmět a text zprávy, včetně doplněných proměnných.');
    }
}

function mailValidate(array $payload): array {
    if (!mailUuid($payload['entryId'] ?? null) || !mailUuid($payload['requestId'] ?? null))
        throw new MailRequestError(400, 'Neplatné číslo záznamu nebo požadavku.');
    mailValidateText($payload);
    $payload['files'] = mailAttachments($payload['attachments'] ?? []);
    return $payload;
}

function mailPublicMessage(array $message): array {
    return array_intersect_key($message, array_flip(['id', 'entry_id', 'request_id', 'recipient', 'subject', 'body', 'author_email', 'created_at', 'status', 'attachments']));
}

function mailEncodedHeader(string $value): string {
    // Short encoded words stay under RFC 2047's 75-character limit, including UTF-8 filenames.
    preg_match_all('/.{1,12}/us', $value, $parts);
    return implode("\n ", array_map(function ($part) { return '=?UTF-8?B?' . base64_encode($part) . '?='; }, $parts[0]));
}

function mailCompose(string $recipient, string $subject, string $body, string $requestId, array $files): array {
    if (!filter_var($recipient, FILTER_VALIDATE_EMAIL) || preg_match('/[\r\n\x00,;<>]/', $recipient))
        throw new MailRequestError(400, 'U záznamu není platný e-mail zákazníka.');
    $headers = 'From: DIPISTAV <' . DIPISTAV_SENDER . ">\nReply-To: " . DIPISTAV_SENDER
        . "\nMIME-Version: 1.0\nMessage-ID: <" . $requestId . "@dipistav.cz>\n";
    if (!$files) {
        $headers .= "Content-Type: text/plain; charset=UTF-8\nContent-Transfer-Encoding: base64";
        $message = chunk_split(base64_encode($body), 76, "\n");
    } else {
        $boundary = 'dipistav_' . bin2hex(random_bytes(18));
        $headers .= 'Content-Type: multipart/mixed; boundary="' . $boundary . '"';
        $message = '--' . $boundary . "\nContent-Type: text/plain; charset=UTF-8\nContent-Transfer-Encoding: base64\n\n"
            . chunk_split(base64_encode($body), 76, "\n");
        foreach ($files as $file) {
            // ASCII fallback plus RFC 2231 UTF-8 name; untrusted names never become raw headers.
            $filename = rawurlencode($file['name']);
            $message .= '--' . $boundary . "\nContent-Type: " . $file['contentType']
                . "\nContent-Disposition: attachment; filename=\"attachment\";\n filename*=UTF-8''" . $filename
                . "\nContent-Transfer-Encoding: base64\n\n" . chunk_split(base64_encode($file['bytes']), 76, "\n");
        }
        $message .= '--' . $boundary . "--\n";
    }
    return [$recipient, mailEncodedHeader($subject), $message, $headers];
}

function mailSend(string $recipient, string $subject, string $body, string $requestId, array $files, callable $transport): string {
    try {
        $args = mailCompose($recipient, $subject, $body, $requestId, $files);
        return $transport(...$args) ? 'accepted' : 'failed';
    } catch (MailRequestError $error) {
        return 'failed';
    } catch (Throwable $error) {
        // Delivery and persistence are not a transaction; never retry an uncertain attempt.
        return 'unknown';
    }
}

function mailDatabase(array $config): callable {
    return function (string $path, string $method = 'GET', $payload = null, ?string $token = null) use ($config) {
        $curl = curl_init(rtrim($config['supabase_url'], '/') . $path);
        curl_setopt_array($curl, [
            CURLOPT_RETURNTRANSFER => true, CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 15,
            CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_HTTPHEADER => [
                'apikey: ' . $config['service_role_key'],
                'Authorization: Bearer ' . ($token ?? $config['service_role_key']),
                'Content-Type: application/json', 'Prefer: return=representation',
            ],
        ]);
        if ($payload !== null) curl_setopt($curl, CURLOPT_POSTFIELDS, json_encode($payload, JSON_THROW_ON_ERROR));
        $response = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
        curl_close($curl);
        if ($response === false) throw new MailRequestError(503, 'Databáze neodpověděla. Obnovte historii a ověřte stav zprávy.');
        $result = json_decode($response, true);
        if ($status < 200 || $status >= 300) {
            $code = $result['message'] ?? '';
            if (strpos($code, 'RATE_LIMIT') !== false) throw new MailRequestError(429, 'Limit odesílání byl dosažen. Zkuste to později.');
            if (strpos($code, 'REQUEST_CONFLICT') !== false) throw new MailRequestError(409, 'Tento pokus již patří jiné zprávě. Obnovte historii.');
            if (strpos($code, 'ENTRY_NOT_FOUND') !== false) throw new MailRequestError(404, 'Záznam již neexistuje.');
            if (strpos($code, 'NO_NEWSLETTER_RECIPIENTS') !== false) throw new MailRequestError(400, 'Vybrané adresy už nemají aktivní odběr. Obnovte seznam.');
            if (strpos($code, 'FORBIDDEN') !== false) throw new MailRequestError(403, 'Oprávnění administrátora bylo odebráno.');
            if ($path === '/auth/v1/user') throw new MailRequestError(401, 'Přihlášení vypršelo. Přihlaste se znovu.');
            throw new MailRequestError(503, 'Databázová služba není dostupná. Ověřte migrace a obnovte historii.');
        }
        return $result;
    };
}

function mailEntryTitle(array $entry): string {
    $names = array_values(array_unique(array_filter(array_map(function ($item) {
        return trim(explode(' · ', $item)[0]);
    }, $entry['items'] ?? []))));
    $title = $entry['flow'] === 'pergola_inquiry' ? $entry['title'] : (implode(', ', $names) ?: $entry['title']);
    $title = trim(preg_replace('/[\r\n\x00]+/u', ' ', $title)) ?: 'Vaše objednávka';
    preg_match_all('/./us', $title, $characters);
    return count($characters[0]) > 120 ? rtrim(implode('', array_slice($characters[0], 0, 117))) . '…' : $title;
}

function mailNotifications(string $entryId, callable $db, callable $transport): array {
    $entries = $db('/rest/v1/entries?id=eq.' . $entryId . '&select=id,reference,flow,first_name,last_name,email,phone,title,items');
    if (!$entries) throw new MailRequestError(404, 'Záznam neexistuje.');
    $entry = $entries[0];
    $results = [];
    foreach (['customer', 'staff'] as $kind) {
        $reservation = $db('/rest/v1/rpc/reserve_entry_notification', 'POST', ['p_entry_id' => $entryId, 'p_kind' => $kind]);
        if (!$reservation['claimed']) { $results[$kind] = $reservation['message']['status']; continue; }
        $id = $reservation['message']['id'];
        $title = mailEntryTitle($entry);
        $items = implode("\n", array_map(function ($item) { return '• ' . $item; }, $entry['items'] ?? []));
        $isInquiry = $entry['flow'] === 'pergola_inquiry';
        if ($kind === 'customer') {
            $recipient = $entry['email'];
            $subject = ($isInquiry ? 'Potvrzení poptávky: ' : 'Potvrzení objednávky: ') . $title . ' · DIPISTAV';
            $body = "Dobrý den,\n\nděkujeme za " . ($isInquiry ? 'váš zájem o pergolu od DIPISTAV. Vaši poptávku jsme přijali.' : 'vaši objednávku u DIPISTAV. Úspěšně jsme ji přijali.')
                . "\n\n" . ($isInquiry ? 'Vaše pergola: ' : 'Vaše objednávka: ') . $title
                . "\n\n" . ($isInquiry ? 'Zvolená konfigurace:' : 'Objednané položky:') . "\n" . $items
                . "\n\n" . ($isInquiry ? 'Nabídku vám zašleme do dvou pracovních dnů.' : 'Ozveme se vám do dvou pracovních dnů a domluvíme další postup.')
                . "\n\nPokud chcete něco upravit nebo doplnit, stačí odpovědět na tento e-mail.\n\nPřejeme hezký den,\nTým DIPISTAV\ninfo@dipistav.cz";
        } else {
            $recipient = DIPISTAV_SENDER;
            $subject = ($isInquiry ? 'Nová poptávka: ' : 'Nová objednávka: ') . $title . ' · DIPISTAV';
            $body = ($isInquiry ? 'Přišla nová poptávka pergoly.' : 'Přišla nová objednávka.')
                . "\n\n" . ($isInquiry ? 'Pergola: ' : 'Objednávka: ') . $title . "\n\nZákazník: " . $entry['first_name'] . ' ' . $entry['last_name']
                . "\nE-mail: " . $entry['email'] . "\nTelefon: " . $entry['phone'] . "\n\n"
                . ($isInquiry ? 'Zvolená konfigurace:' : 'Objednané položky:') . "\n" . $items
                . "\n\n" . ($isInquiry ? 'Poptávku' : 'Objednávku') . ' najdete v administraci webu DIPISTAV. Kontaktujte zákazníka a domluvte další postup.';
        }
        $status = mailSend($recipient, $subject, $body, $id, [], $transport);
        try { $db('/rest/v1/entry_notifications?id=eq.' . $id, 'PATCH', ['status' => $status]); }
        catch (Throwable $error) { $status = 'unknown'; }
        $results[$kind] = $status;
    }
    return $results;
}

function mailHandle(array $config, string $path, string $method, array $headers, string $raw, callable $db, callable $transport): array {
    if (strlen($raw) > DIPISTAV_REQUEST_LIMIT) throw new MailRequestError(413, 'Přílohy mohou mít dohromady nejvýše 10 MB.');
    $notify = $path === '/api/admin-mail/notify';
    $newsletter = $path === '/api/admin-mail/newsletter';
    $campaign = $path === '/api/admin-mail/newsletter/campaign';
    if (!(($method === 'GET' && ($path === '/api/admin-mail/status' || $newsletter || $campaign)) ||
        ($method === 'POST' && ($path === '/api/admin-mail/send' || $notify || $campaign))))
        throw new MailRequestError(404, 'Poštovní endpoint neexistuje.');
    if (!$notify && isset($headers['origin']) && !in_array($headers['origin'], $config['allowed_origins'], true))
        throw new MailRequestError(403, 'Nepovolený původ požadavku.');
    if ($notify) {
        $timestamp = $headers['x-mail-timestamp'] ?? '';
        $signature = $headers['x-mail-signature'] ?? '';
        $secret = $config['webhook_secret'] ?? '';
        if (strlen($secret) < 32 || !ctype_digit($timestamp) || abs(time() - (int)$timestamp) > 300
            || !hash_equals(hash_hmac('sha256', $timestamp . '.' . $raw, $secret), $signature))
            throw new MailRequestError(401, 'Neplatný podpis požadavku.');
    } else {
        if (!preg_match('/^Bearer (\S+)$/D', $headers['authorization'] ?? '', $matches))
            throw new MailRequestError(401, 'Přihlaste se do administrace.');
        $user = $db('/auth/v1/user', 'GET', null, $matches[1]);
        if (!mailUuid($user['id'] ?? null)) throw new MailRequestError(401, 'Přihlaste se znovu.');
        if (!$db('/rest/v1/admin_users?user_id=eq.' . $user['id'] . '&select=user_id'))
            throw new MailRequestError(403, 'Tento účet nemá oprávnění administrátora.');
    }
    $enabled = ($config['enabled'] ?? false) === true;
    if ($method === 'GET' && $newsletter)
        return ['subscribers' => newsletterSubscribers($db), 'configured' => $enabled];
    if ($method === 'GET' && $campaign)
        return ['campaign' => newsletterCampaignStatus($db, $user['id'])];
    if ($method === 'GET') return ['configured' => $enabled, 'sender' => DIPISTAV_SENDER];
    if (!$enabled) throw new MailRequestError(503, 'Odesílání ještě není aktivované.');
    if (strpos($headers['content-type'] ?? '', 'application/json') !== 0) throw new MailRequestError(415, 'Požadavek musí obsahovat JSON.');
    $payload = json_decode($raw, true);
    if (!is_array($payload) || json_last_error() !== JSON_ERROR_NONE) throw new MailRequestError(400, 'Neplatný JSON.');
    if ($campaign) return newsletterQueueCampaign($payload, $user['id'], $db, $transport);
    if ($notify) {
        if (isset($payload['entryId'])) {
            if (!mailUuid($payload['entryId'])) throw new MailRequestError(400, 'Neplatný záznam.');
            return mailNotifications($payload['entryId'], $db, $transport);
        }
        $pending = $db('/rest/v1/entry_notifications?status=eq.pending&select=entry_id&order=created_at.asc&limit=20');
        $results = [];
        foreach (array_unique(array_column($pending, 'entry_id')) as $entryId) {
            try { $results[$entryId] = mailNotifications($entryId, $db, $transport); }
            catch (MailRequestError $error) { if ($error->httpStatus === 429) break; throw $error; }
        }
        return ['processed' => count($results), 'results' => $results];
    }
    $mail = mailValidate($payload);
    $reservation = $db('/rest/v1/rpc/reserve_admin_message', 'POST', [
        'p_entry_id' => $mail['entryId'], 'p_request_id' => $mail['requestId'],
        'p_author_id' => $user['id'], 'p_author_email' => $user['email'] ?? 'Administrátor',
        'p_subject' => $mail['subject'], 'p_body' => $mail['body'], 'p_attachments' => mailMetadata($mail['files']),
    ]);
    $message = $reservation['message'];
    if (!$reservation['claimed']) return mailPublicMessage($message);
    $status = mailSend($message['recipient'], $message['subject'], $message['body'], $message['request_id'], $mail['files'], $transport);
    try {
        $saved = $db('/rest/v1/entry_messages?id=eq.' . $message['id'], 'PATCH', [
            'status' => $status, 'message_id' => '<' . $message['request_id'] . '@dipistav.cz>',
        ]);
        if (!$saved) throw new RuntimeException('No result');
        return mailPublicMessage($saved[0]);
    } catch (Throwable $error) {
        $message['status'] = 'unknown';
        return mailPublicMessage($message);
    }
}
