<?php
declare(strict_types=1);
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
require dirname(__DIR__) . '/mailbox-lib.php';
try {
    $privatePath = dirname(__DIR__, 2) . '/../data/dipistav-private/mail-config.php';
    if (!is_file($privatePath)) throw new MailRequestError(503, 'Poštovní služba ještě není nastavená.');
    $config = require $privatePath;
    if (!is_array($config) || !preg_match('~^https://[a-z0-9-]+\.supabase\.co$~D', $config['supabase_url'] ?? '')
        || empty($config['service_role_key']) || !extension_loaded('curl')) throw new MailRequestError(503, 'Zkontrolujte neveřejnou konfiguraci pošty.');
    $headers = [];
    foreach ($_SERVER as $name => $value)
        if (strpos($name, 'HTTP_') === 0) $headers[strtolower(str_replace('_', '-', substr($name, 5)))] = $value;
    $headers['content-type'] = $_SERVER['CONTENT_TYPE'] ?? '';
    $headers['authorization'] = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > DIPISTAV_REQUEST_LIMIT) throw new MailRequestError(413, 'Zpráva je příliš velká.');
    $raw = file_get_contents('php://input', false, null, 0, DIPISTAV_REQUEST_LIMIT + 1);
    $action = basename(rtrim(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), '/'));
    $result = mailboxHandle($config, $action, $_SERVER['REQUEST_METHOD'], $headers, $_GET, $raw, mailDatabase($config),
        function () use ($config) { return new DipistavMailbox($config); },
        function ($to, $subject, $body, $headers) { return mail($to, $subject, $body, $headers, '-finfo@dipistav.cz'); });
    echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
} catch (Throwable $error) {
    http_response_code($error instanceof MailRequestError ? $error->httpStatus : 500);
    echo json_encode(['error' => $error instanceof MailRequestError ? $error->getMessage() : 'Poštu se nepodařilo zpracovat. Ověřte historii před opakováním odpovědi.'], JSON_UNESCAPED_UNICODE);
}
