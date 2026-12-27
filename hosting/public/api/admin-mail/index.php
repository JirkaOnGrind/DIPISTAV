<?php
declare(strict_types=1);
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
require dirname(__DIR__) . '/mail-lib.php';
try {
    // The private directory is inside data, outside the domain's DocumentRoot.
    $privatePath = dirname(__DIR__, 2) . '/../data/dipistav-private/mail-config.php';
    if (!is_file($privatePath)) throw new MailRequestError(503, 'Poštovní služba ještě není nastavená.');
    $config = require $privatePath;
    if (!is_array($config) || !preg_match('~^https://[a-z0-9-]+\.supabase\.co$~D', $config['supabase_url'] ?? '')
        || empty($config['service_role_key']) || empty($config['allowed_origins'])
        || !extension_loaded('curl') || !extension_loaded('fileinfo') || !function_exists('mail'))
        throw new MailRequestError(503, 'Zkontrolujte neveřejnou konfiguraci a PHP rozšíření cURL a Fileinfo.');
    $headers = [];
    foreach ($_SERVER as $name => $value) {
        if (strpos($name, 'HTTP_') === 0) $headers[strtolower(str_replace('_', '-', substr($name, 5)))] = $value;
    }
    $headers['content-type'] = $_SERVER['CONTENT_TYPE'] ?? '';
    $headers['authorization'] = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > DIPISTAV_REQUEST_LIMIT) throw new MailRequestError(413, 'Přílohy mohou mít dohromady nejvýše 10 MB.');
    $stream = fopen('php://input', 'rb');
    $raw = stream_get_contents($stream, DIPISTAV_REQUEST_LIMIT + 1);
    fclose($stream);
    $path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
    $result = mailHandle($config, $path, $_SERVER['REQUEST_METHOD'], $headers, $raw, mailDatabase($config),
        function ($to, $subject, $message, $headers) { return mail($to, $subject, $message, $headers, '-finfo@dipistav.cz'); });
    echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
} catch (Throwable $error) {
    http_response_code($error instanceof MailRequestError ? $error->httpStatus : 500);
    echo json_encode(['error' => $error instanceof MailRequestError ? $error->getMessage() : 'Poštovní služba narazila na chybu. Obnovte historii a ověřte stav zprávy.'], JSON_UNESCAPED_UNICODE);
}
