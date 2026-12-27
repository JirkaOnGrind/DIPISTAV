<?php
declare(strict_types=1);
ini_set('display_errors', '0');
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
require __DIR__ . '/mail-lib.php';

try {
    $privatePath = dirname(__DIR__) . '/../data/dipistav-private/mail-config.php';
    $method = $_SERVER['REQUEST_METHOD'];
    $token = $method === 'POST' ? ($_POST['token'] ?? null) : ($_GET['token'] ?? null);
    [$status, $message, $confirmation] = newsletterUnsubscribe($method, $token, function ($path, $method, $payload) use ($privatePath) {
        if (!is_file($privatePath)) throw new RuntimeException('Missing mail configuration');
        $db = mailDatabase(require $privatePath);
        return $db($path, $method, $payload);
    });
} catch (Throwable $error) {
    $status = 503;
    $message = 'Odhlášení se nepodařilo. Zkuste to znovu nebo napište na ' . DIPISTAV_SENDER . '.';
    $confirmation = null;
}
http_response_code($status);
?>
<!doctype html>
<html lang="cs">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Odhlášení newsletteru | DIPISTAV</title>
<style>
body { margin: 0; padding: 2rem 1rem; background: #f7f5f0; color: #281f19; font: 1rem/1.5 system-ui, sans-serif; }
main { max-width: 32rem; margin: 6vh auto; padding: 1.5rem; border-radius: .75rem; background: white; }
h1 { margin-top: 0; line-height: 1.2; }
button { padding: .65rem 1rem; border: 0; border-radius: .4rem; background: #603b23; color: white; font: inherit; cursor: pointer; }
</style>
<main>
    <h1>Odhlášení newsletteru</h1>
    <p><?= htmlspecialchars($message, ENT_QUOTES, 'UTF-8') ?></p>
    <?php if ($confirmation !== null): ?>
    <form method="post" action="/api/newsletter-unsubscribe">
        <input type="hidden" name="token" value="<?= htmlspecialchars($confirmation, ENT_QUOTES, 'UTF-8') ?>">
        <button type="submit">Odhlásit odběr</button>
    </form>
    <?php endif; ?>
</main>
</html>
