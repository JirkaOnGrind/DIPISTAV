<?php
declare(strict_types=1);
require_once __DIR__ . '/mail-lib.php';

function contactMail(array $config, string $method, array $headers, string $raw, callable $reserve, callable $transport, callable $verify): array {
    if ($method !== 'POST') throw new MailRequestError(405, 'Nepovolený požadavek.');
    if (!in_array($headers['origin'] ?? '', $config['allowed_origins'] ?? [], true))
        throw new MailRequestError(403, 'Nepovolený původ požadavku.');
    if (($config['enabled'] ?? false) !== true) throw new MailRequestError(503, 'Odesílání není dostupné.');
    if (strpos($headers['content-type'] ?? '', 'application/json') !== 0)
        throw new MailRequestError(415, 'Nepovolený formát zprávy.');
    if (strlen($raw) > 20000) throw new MailRequestError(413, 'Zpráva je příliš dlouhá.');
    $payload = json_decode($raw, true);
    if (!is_array($payload)) throw new MailRequestError(400, 'Zkontrolujte vyplněné údaje.');
    $fields = [];
    foreach (['name' => 120, 'email' => 254, 'phone' => 30, 'message' => 2500] as $key => $limit) {
        $value = $payload[$key] ?? '';
        if (!is_string($value) || !preg_match('//u', $value) || strpos($value, "\0") !== false
            || preg_match_all('/./us', $value) > $limit || ($key !== 'message' && preg_match('/[\r\n]/', $value)))
            throw new MailRequestError(400, 'Zkontrolujte vyplněné údaje.');
        $fields[$key] = trim($value);
    }
    if (!$fields['name'] || !$fields['message'] || !filter_var($fields['email'], FILTER_VALIDATE_EMAIL)
        || preg_match('/[\x00-\x20,;<>]/', $fields['email']))
        throw new MailRequestError(400, 'Vyplňte jméno, platný e-mail a zprávu.');
    $token = $payload['recaptchaToken'] ?? '';
    if (!is_string($token) || $token === '' || strlen($token) > 8000 || !$verify($token))
        throw new MailRequestError(403, 'Ověření zprávy se nezdařilo.');
    $reserve();
    $body = $fields['message'] . "\n\nJméno: " . $fields['name'] . "\nE-mail: " . $fields['email']
        . ($fields['phone'] ? "\nTelefon: " . $fields['phone'] : '');
    $args = mailCompose(DIPISTAV_SENDER, 'Dotaz z webu – ' . $fields['name'], $body, bin2hex(random_bytes(16)), []);
    $args[3] = str_replace('Reply-To: ' . DIPISTAV_SENDER, 'Reply-To: ' . $fields['email'], $args[3]);
    if (!$transport(...$args)) throw new MailRequestError(502, 'Zprávu se nepodařilo odeslat.');
    return ['sent' => true];
}

function contactRecaptchaVerify(string $secret, string $token): bool {
    $curl = curl_init('https://www.google.com/recaptcha/api/siteverify');
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => http_build_query(['secret' => $secret, 'response' => $token]),
        CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_TIMEOUT => 8,
    ]);
    $response = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);
    if ($status !== 200 || !is_string($response))
        throw new MailRequestError(503, 'Ověření není dostupné.');
    return contactRecaptchaAccepts(json_decode($response, true));
}

function contactRecaptchaAccepts($result): bool {
    return is_array($result)
        && ($result['success'] ?? false) === true
        && empty($result['error-codes'])
        && ($result['action'] ?? '') === 'contact_submit'
        && in_array($result['hostname'] ?? '', ['dipistav.cz', 'www.dipistav.cz'], true)
        && (is_float($result['score'] ?? null) || is_int($result['score'] ?? null))
        && $result['score'] >= 0.5 && $result['score'] <= 1;
}

function contactMailReserve(string $path, string $ip): void {
    // One locked, bounded file outside DocumentRoot; no forwarded IP headers are trusted.
    $file = @fopen($path, 'c+');
    if (!$file) throw new MailRequestError(503, 'Odesílání není dostupné.');
    try {
        if (!flock($file, LOCK_EX)) throw new MailRequestError(503, 'Odesílání není dostupné.');
        $raw = stream_get_contents($file);
        $attempts = $raw === '' ? [] : json_decode($raw, true);
        if (!is_array($attempts)) throw new MailRequestError(503, 'Odesílání není dostupné.');
        $now = time();
        $attempts = array_values(array_filter($attempts, function ($attempt) use ($now) { return $attempt['time'] > $now - 3600; }));
        $key = hash('sha256', $ip);
        $own = array_filter($attempts, function ($attempt) use ($key) { return $attempt['ip'] === $key; });
        if (count($own) >= 5 || count($attempts) >= 50)
            throw new MailRequestError(429, 'Zkuste zprávu odeslat později.');
        $attempts[] = ['ip' => $key, 'time' => $now];
        $encoded = json_encode($attempts, JSON_THROW_ON_ERROR);
        rewind($file);
        if (!ftruncate($file, 0) || fwrite($file, $encoded) !== strlen($encoded) || !fflush($file))
            throw new MailRequestError(503, 'Odesílání není dostupné.');
    } finally {
        fclose($file);
    }
}
