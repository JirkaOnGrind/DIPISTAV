<?php
declare(strict_types=1);
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
require __DIR__ . '/contact-mail-lib.php';
try {
    $privateDirectory = dirname(__DIR__) . '/../data/dipistav-private';
    $configPath = $privateDirectory . '/mail-config.php';
    if (!is_file($configPath) || !function_exists('mail'))
        throw new MailRequestError(503, 'Odesílání není dostupné.');
    $config = require $configPath;
    if (!is_array($config)) throw new MailRequestError(503, 'Odesílání není dostupné.');
    $stream = fopen('php://input', 'rb');
    $raw = stream_get_contents($stream, 20001);
    fclose($stream);
    $result = contactMail($config, $_SERVER['REQUEST_METHOD'], [
        'origin' => $_SERVER['HTTP_ORIGIN'] ?? '',
        'content-type' => $_SERVER['CONTENT_TYPE'] ?? '',
    ], $raw,
        function () use ($privateDirectory) { contactMailReserve($privateDirectory . '/contact-rate.json', $_SERVER['REMOTE_ADDR'] ?? 'unknown'); },
        function ($to, $subject, $message, $headers) { return mail($to, $subject, $message, $headers, '-finfo@dipistav.cz'); },
        function (string $token) use ($privateDirectory): bool {
            $secretPath = $privateDirectory . '/contact-recaptcha.php';
            $secret = is_file($secretPath) ? require $secretPath : null;
            if (!is_string($secret) || $secret === '' || !extension_loaded('curl'))
                throw new MailRequestError(503, 'Ověření není dostupné.');
            return contactRecaptchaVerify($secret, $token);
        });
    echo json_encode($result, JSON_THROW_ON_ERROR);
} catch (Throwable $error) {
    http_response_code($error instanceof MailRequestError ? $error->httpStatus : 500);
    echo json_encode(['error' => 'Odeslání se nepodařilo potvrdit.'], JSON_UNESCAPED_UNICODE);
}
