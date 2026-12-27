<?php
// Run from the hosting scheduler as PHP CLI, with both private files in dipistav-private.
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$config = require __DIR__ . '/mail-config.php';
require __DIR__ . '/../../dipistav.cz/api/mail-lib.php';
if (($config['enabled'] ?? false) !== true) exit(1);
$db = mailDatabase($config);
$transport = function ($to, $subject, $body, $headers) {
    return mail($to, $subject, $body, $headers, '-finfo@dipistav.cz');
};
$pending = $db('/rest/v1/entry_notifications?status=eq.pending&select=entry_id&order=created_at.asc&limit=20');
foreach (array_unique(array_column($pending, 'entry_id')) as $entryId) {
    try {
        mailNotifications($entryId, $db, $transport);
    } catch (MailRequestError $error) {
        if ($error->httpStatus === 429) break;
        fwrite(STDERR, "Mail queue unavailable\n");
        exit(1);
    }
}
try {
    newsletterProcessQueue($db, $transport);
} catch (Throwable $error) {
    fwrite(STDERR, "Newsletter queue unavailable\n");
    exit(1);
}
