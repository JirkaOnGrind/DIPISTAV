<?php
declare(strict_types=1);

function newsletterSubscribers(callable $db): array {
    $path = '/rest/v1/newsletter_subscriptions?select=email,consented_at&revoked_at=is.null&order=email.asc';
    $pageSize = 250;
    $subscribers = [];
    $cursor = '';
    do {
        $page = $db($path . '&limit=' . $pageSize . $cursor);
        foreach ($page as $subscriber) $subscribers[] = $subscriber;
        if ($page) $cursor = '&email=gt.' . rawurlencode($page[count($page) - 1]['email']);
    } while (count($page) === $pageSize);
    return $subscribers;
}

function newsletterCampaignStatus(callable $db, string $authorId, ?string $campaignId = null): ?array {
    return $db('/rest/v1/rpc/newsletter_campaign_status', 'POST', ['p_author_id' => $authorId, 'p_id' => $campaignId]);
}

function newsletterQueueCampaign(array $payload, string $authorId, callable $db, callable $transport): array {
    if (!mailUuid($payload['requestId'] ?? null) || !array_key_exists('recipients', $payload))
        throw new MailRequestError(400, 'Rozesílka nemá platný výběr příjemců nebo identifikátor.');
    mailValidateText($payload);
    $emails = $payload['recipients'];
    if ($emails !== null) {
        if (!is_array($emails) || !$emails) throw new MailRequestError(400, 'Vyberte alespoň jednoho odběratele.');
        foreach ($emails as &$email) {
            if (!is_string($email) || !filter_var($email, FILTER_VALIDATE_EMAIL))
                throw new MailRequestError(400, 'Seznam příjemců obsahuje neplatný e-mail.');
            $email = strtolower($email);
        }
        unset($email);
        $emails = array_values(array_unique($emails));
        sort($emails, SORT_STRING);
    }

    $campaignId = $payload['requestId'];
    $db('/rest/v1/rpc/queue_newsletter_campaign', 'POST', [
        'p_id' => $campaignId, 'p_author_id' => $authorId, 'p_subject' => trim($payload['subject']),
        'p_body' => trim($payload['body']), 'p_emails' => $emails,
    ]);

    // Start the first delivery immediately. The hosting scheduler drains the rest.
    try { newsletterProcessQueue($db, $transport, 1, $campaignId); }
    catch (Throwable $error) { error_log('Newsletter queue will continue on the next scheduled run.'); }
    return ['campaign' => newsletterCampaignStatus($db, $authorId, $campaignId)];
}

function newsletterProcessQueue(callable $db, callable $transport, int $limit = 10, ?string $campaignId = null): void {
    for ($i = 0; $i < $limit; $i++) {
        try {
            $message = $db('/rest/v1/rpc/claim_newsletter_delivery', 'POST', ['p_campaign_id' => $campaignId]);
        } catch (MailRequestError $error) {
            if ($error->httpStatus === 429) return;
            throw $error;
        }
        if (!$message) return;
        $url = 'https://dipistav.cz/api/newsletter-unsubscribe?token=' . $message['token'];
        $body = $message['body'] . "\n\nDIPISTAV · " . DIPISTAV_SENDER . "\nOdhlásit odběr newsletteru:\n" . $url;
        $status = mailSend($message['email'], $message['subject'], $body, $message['id'], [], $transport);
        $db('/rest/v1/newsletter_deliveries?id=eq.' . $message['id'], 'PATCH', ['status' => $status]);
    }
}

function newsletterUnsubscribe(string $method, $token, callable $db): array {
    if (!in_array($method, ['GET', 'POST'], true)) return [405, 'Nepovolený způsob požadavku.', null];
    if (!mailUuid($token)) return [400, 'Odkaz pro odhlášení je neplatný.', null];
    if ($method === 'GET')
        return [200, 'Potvrďte odhlášení z odběru novinek a nabídek DIPISTAV.', $token];

    $db('/rest/v1/rpc/revoke_newsletter_subscription', 'POST', ['p_token' => $token]);
    return [200, 'Odběr newsletteru DIPISTAV je odhlášený.', null];
}
