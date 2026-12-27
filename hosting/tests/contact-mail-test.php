<?php
declare(strict_types=1);
require __DIR__ . '/../public/api/contact-mail-lib.php';
$checks = 0;
function check($value, string $label): void {
    global $checks;
    if (!$value) throw new RuntimeException($label);
    $checks++;
}
function fails(callable $action, int $status): void {
    try { $action(); } catch (MailRequestError $error) { check($error->httpStatus === $status, 'Expected HTTP status'); return; }
    throw new RuntimeException('Expected failure');
}
$config = ['enabled' => true, 'allowed_origins' => ['https://dipistav.cz']];
$headers = ['origin' => 'https://dipistav.cz', 'content-type' => 'application/json'];
$payload = ['name' => 'Jan Novák', 'email' => 'jan@example.com', 'phone' => '+420777123456', 'message' => "Dobrý den,\npotřebuji trámy."];
$sent = [];
$transport = function (...$args) use (&$sent) { $sent[] = $args; return true; };
$reserve = function () {};
$verify = function (string $token): bool { return $token === 'accepted-token'; };
$send = function ($body, $extra = []) use ($config, $headers, $reserve, $transport, $verify) {
    return contactMail($config, 'POST', array_merge($headers, $extra), json_encode($body), $reserve, $transport, $verify);
};
fails(function () use ($send, $payload) { $send($payload, ['origin' => 'https://evil.example']); }, 403);
fails(function () use ($send, $payload) { $send($payload, ['origin' => '']); }, 403);
fails(function () use ($send, $payload) { $send($payload, ['content-type' => 'text/plain']); }, 415);
foreach (['name' => '', 'email' => "jan@example.com\r\nBcc: bad@example.com", 'message' => str_repeat('x', 2501)] as $key => $value) {
    fails(function () use ($send, $payload, $key, $value) { $send(array_merge($payload, [$key => $value])); }, 400);
}
fails(function () use ($send, $payload) { $send($payload); }, 403);
fails(function () use ($send, $payload) { $send($payload + ['recaptchaToken' => 'rejected-token']); }, 403);
check(!$sent, 'Invalid requests never send');
$payload['recaptchaToken'] = 'accepted-token';
$assessment = ['success' => true, 'action' => 'contact_submit', 'hostname' => 'dipistav.cz', 'score' => 0.5];
check(contactRecaptchaAccepts($assessment), 'Accepts valid v3 assessment at threshold');
check(contactRecaptchaAccepts(array_replace($assessment, ['hostname' => 'www.dipistav.cz'])), 'Accepts www');
foreach (['success' => false, 'action' => 'other', 'hostname' => 'example.com', 'score' => 0.49, 'error-codes' => ['timeout-or-duplicate']] as $key => $value) {
    check(!contactRecaptchaAccepts(array_replace($assessment, [$key => $value])), 'Rejects invalid assessment: ' . $key);
}
check($send(array_merge($payload, ['to' => 'bad@example.com', 'from' => 'bad@example.com'])) === ['sent' => true], 'Success after acceptance');
check(count($sent) === 1 && $sent[0][0] === 'info@dipistav.cz', 'One send to fixed recipient');
check(strpos($sent[0][3], 'From: DIPISTAV <info@dipistav.cz>') !== false, 'Fixed sender');
check(strpos($sent[0][3], 'Reply-To: jan@example.com') !== false, 'Reply to customer');
check(base64_decode($sent[0][2]) === $payload['message'] . "\n\nJméno: Jan Novák\nE-mail: jan@example.com\nTelefon: +420777123456", 'UTF-8 message and contact details');
fails(function () use ($config, $headers, $payload, $reserve, $verify) {
    contactMail($config, 'POST', $headers, json_encode($payload), $reserve, function () { return false; }, $verify);
}, 502);
fails(function () use ($config, $headers, $payload, $reserve, $transport, $verify) {
    contactMail(array_merge($config, ['enabled' => false]), 'POST', $headers, json_encode($payload), $reserve, $transport, $verify);
}, 503);
fails(function () use ($config, $headers, $reserve, $transport, $verify) { contactMail($config, 'GET', $headers, '', $reserve, $transport, $verify); }, 405);
fails(function () use ($config, $headers, $reserve, $transport, $verify) { contactMail($config, 'POST', $headers, str_repeat('x', 20001), $reserve, $transport, $verify); }, 413);
$path = tempnam(sys_get_temp_dir(), 'contact-test-');
try {
    for ($i = 0; $i < 5; $i++) contactMailReserve($path, '192.0.2.1');
    fails(function () use ($path) { contactMailReserve($path, '192.0.2.1'); }, 429);
    contactMailReserve($path, '192.0.2.2');
    check(count(json_decode(file_get_contents($path), true)) === 6, 'Separate IP allowance');
    file_put_contents($path, json_encode([['ip' => hash('sha256', '192.0.2.1'), 'time' => time() - 3601]]));
    contactMailReserve($path, '192.0.2.1');
    check(count(json_decode(file_get_contents($path), true)) === 1, 'Expired attempts pruned');
    for ($i = 1; $i < 50; $i++) contactMailReserve($path, '198.51.100.' . $i);
    fails(function () use ($path) { contactMailReserve($path, '203.0.113.1'); }, 429);
} finally { unlink($path); }
echo "Contact mail: $checks checks passed; no real messages sent.\n";
