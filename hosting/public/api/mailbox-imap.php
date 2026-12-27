<?php
declare(strict_types=1);

// Use the IMAP protocol in read-only EXAMINE mode. High-level Webklex message
// fetching can toggle Seen, so requests below use BODY.PEEK and never call STORE.
final class DipistavMailbox {
    private const EXCLUDE_SPAM = 'NOT HEADER X-Spam-Flag "YES" NOT HEADER X-Spam-Status "Yes" NOT SUBJECT "*****SPAM*****"';
    private const ONLY_SPAM = 'OR HEADER X-Spam-Flag "YES" OR HEADER X-Spam-Status "Yes" SUBJECT "*****SPAM*****"';
    private $client;
    private $protocol;
    private $validity;

    public function __construct(array $config, $client = null) {
        if (!mailboxSettings($config)) throw new MailRequestError(503, 'Čtení pošty ještě není nastavené.');
        if ($client === null) {
            if (!class_exists(\Webklex\PHPIMAP\ClientManager::class)) throw new MailRequestError(503, 'Chybí knihovna pro čtení pošty.');
            $manager = new \Webklex\PHPIMAP\ClientManager();
            $client = $manager->make(['host' => 'mail.cesky-hosting.cz', 'port' => 993, 'encryption' => 'ssl',
                'validate_cert' => true, 'username' => DIPISTAV_SENDER, 'password' => $config['imap_password'],
                'protocol' => 'imap', 'timeout' => 20]);
            try { $client->connect(); }
            catch (Throwable $error) { throw new MailRequestError(503, 'Schránku se nepodařilo připojit. Zkontrolujte přístup a dostupnost IMAP.'); }
        }
        $this->client = $client;
        $this->protocol = $client->getConnection();
        try { $status = $this->protocol->examineFolder('INBOX')->validatedData(); }
        catch (Throwable $error) { throw new MailRequestError(503, 'Nelze otevřít doručenou poštu.'); }
        if (empty($status['uidvalidity'])) throw new MailRequestError(503, 'Nelze ověřit identitu schránky.');
        $this->validity = (string)$status['uidvalidity'];
    }

    public function __destruct() {
        if ($this->client) { try { $this->client->disconnect(); } catch (Throwable $error) {} }
    }

    private function uid(string $key): int {
        [$validity, $uid] = explode(':', mailboxKey($key));
        if ($validity !== $this->validity) throw new MailRequestError(409, 'Schránka se změnila. Obnovte seznam zpráv.');
        return (int)$uid;
    }

    private function metadata(array $uids): array {
        if (!$uids) return [];
        try {
            $headers = $this->protocol->headers($uids, 'RFC822', \Webklex\PHPIMAP\IMAP::ST_UID)->validatedData();
            $flags = $this->protocol->flags($uids, \Webklex\PHPIMAP\IMAP::ST_UID)->validatedData();
            $sizes = $this->protocol->sizes($uids, \Webklex\PHPIMAP\IMAP::ST_UID)->validatedData();
        } catch (Throwable $error) { throw new MailRequestError(503, 'Hlavičky zpráv se nepodařilo načíst.'); }
        $results = [];
        foreach ($uids as $uid) {
            if (!isset($headers[$uid])) continue;
            if (strlen($headers[$uid]) > 262144) throw new MailRequestError(413, 'Hlavička zprávy je příliš velká. Otevřete ji ve webmailu.');
            $header = new \Webklex\PHPIMAP\Header($headers[$uid], $this->client->getConfig());
            $fromAttr = $header->get('from');
            $replyAttr = $header->get('reply_to');
            $fromList = $fromAttr ? $fromAttr->toArray() : [];
            $replyList = $replyAttr ? $replyAttr->toArray() : [];
            $from = mailboxAddress($fromList);
            $reply = mailboxAddress($replyList ?: $fromList);
            $subject = mailboxHeader((string)($header->get('subject') ?? '')) ?: '(bez předmětu)';
            $spam = stripos($subject, '*****SPAM*****') !== false
                || preg_match('/^X-Spam-(?:Flag|Status):\s*yes\b/im', $headers[$uid]) === 1;
            $id = trim((string)($header->get('message_id') ?? ''), '<>');
            $timestamp = strtotime((string)($header->get('date') ?? ''));
            $seen = false;
            foreach ($flags[$uid] ?? [] as $flag) if (strtolower(ltrim((string)$flag, '\\')) === 'seen') $seen = true;
            $results[$uid] = ['key' => $this->validity . ':' . $uid, 'subject' => $subject, 'from' => $from,
                'replyTo' => $reply['email'], 'date' => $timestamp === false ? '' : gmdate('c', $timestamp),
                'unread' => !$seen, 'spam' => $spam, 'size' => (int)($sizes[$uid] ?? 0), 'messageId' => mailboxMessageId('<' . $id . '>')];
        }
        return $results;
    }

    public function unread(array $excludedKeys): int {
        try { $uids = $this->protocol->search(['UNSEEN ' . self::EXCLUDE_SPAM], \Webklex\PHPIMAP\IMAP::ST_UID)->validatedData(); }
        catch (Throwable $error) { throw new MailRequestError(503, 'Počet nepřečtených zpráv se nepodařilo načíst.'); }
        $excluded = array_fill_keys($excludedKeys, true);
        $count = 0;
        foreach (is_array($uids) ? array_unique($uids) : [] as $uid)
            if ((int)$uid > 0 && !isset($excluded[$this->validity . ':' . (int)$uid])) $count++;
        return $count;
    }

    public function messages(int $page, string $query, array $deletedKeys = [], bool $deleted = false, bool $spam = false): array {
        if ($page < 1 || $page > 100000 || strlen($query) > 200 || preg_match('/[\x00-\x1f\x7f]/', $query))
            throw new MailRequestError(400, 'Neplatná stránka nebo hledání.');
        $search = trim($query) === '' ? 'ALL' : 'CHARSET UTF-8 TEXT "' . addcslashes($query, '\\"') . '"';
        if (!$deleted) $search .= ' ' . ($spam ? self::ONLY_SPAM : self::EXCLUDE_SPAM);
        try { $uids = $this->protocol->search([$search], \Webklex\PHPIMAP\IMAP::ST_UID)->validatedData(); }
        catch (Throwable $error) { throw new MailRequestError(503, 'Hledání ve schránce se nepodařilo.'); }
        if (!is_array($uids)) $uids = [];
        $uids = array_values(array_filter(array_map('intval', $uids), function ($uid) { return $uid > 0; }));
        $markers = array_fill_keys($deletedKeys, true);
        $uids = array_values(array_filter($uids, function ($uid) use ($markers, $deleted) {
            return isset($markers[$this->validity . ':' . $uid]) === $deleted;
        }));
        rsort($uids, SORT_NUMERIC);
        $pages = max(1, (int)ceil(count($uids) / 25));
        $page = min($page, $pages);
        $selected = array_slice($uids, ($page - 1) * 25, 25);
        $metadata = $this->metadata($selected);
        $items = [];
        foreach ($selected as $uid) if (isset($metadata[$uid])) $items[] = $metadata[$uid];
        return ['messages' => $items, 'page' => $page, 'total' => count($uids), 'pages' => max(1, (int)ceil(count($uids) / 25))];
    }

    private function parsed(string $key, bool $allowSpam = false): array {
        $uid = $this->uid($key);
        $meta = $this->metadata([$uid])[$uid] ?? null;
        if (!$meta) throw new MailRequestError(404, 'Zpráva již ve schránce není.');
        if ($meta['spam'] && !$allowSpam) throw new MailRequestError(403, 'Přílohy spamu jsou z bezpečnostních důvodů blokované.');
        if ($meta['size'] <= 0 || $meta['size'] > 25 * 1024 * 1024)
            throw new MailRequestError(413, 'Velikost zprávy nelze ověřit nebo přesahuje 25 MB. Otevřete ji ve webmailu.');
        try {
            // Two fields ensure Webklex accepts the server response BODY[] for BODY.PEEK[].
            $items = $this->protocol->fetch(['UID', 'BODY.PEEK[]'], [$uid], null, \Webklex\PHPIMAP\IMAP::ST_UID)->validatedData();
        } catch (Throwable $error) { throw new MailRequestError(503, 'Obsah zprávy se nepodařilo načíst.'); }
        $raw = $items[$uid]['BODY[]'] ?? null;
        if (!is_string($raw) || strlen($raw) > 25 * 1024 * 1024) throw new MailRequestError(413, 'Zprávu nelze načíst nebo je příliš velká.');
        try { $parsed = \Webklex\PHPIMAP\Message::fromString($raw, $this->client->getConfig()); }
        catch (Throwable $error) { throw new MailRequestError(422, 'Zprávu se nepodařilo přečíst. Otevřete ji ve webmailu.'); }
        return [$meta, $parsed];
    }

    public function message(string $key): array {
        [$meta, $parsed] = $this->parsed($key, true);
        $html = (string)$parsed->getHTMLBody();
        // Never return a partial HTML document: fall back to the bounded text version.
        $meta['html'] = !$meta['spam'] && strlen($html) <= 200000 ? $html : '';
        $body = $parsed->getTextBody();
        if (trim((string)$body) === '') {
            $body = preg_replace('~<(script|style)\b[^>]*>.*?</\1>~is', '', $html);
            $body = preg_replace_callback('~<a\b[^>]*\bhref\s*=\s*([\'"])(.*?)\1[^>]*>(.*?)</a>~is', function ($match) {
                $url = html_entity_decode($match[2], ENT_QUOTES | ENT_HTML5, 'UTF-8');
                return $match[3] . (preg_match('~^(https?://|mailto:)~i', $url) ? ' (' . htmlspecialchars($url, ENT_QUOTES | ENT_HTML5, 'UTF-8') . ')' : '');
            }, $body);
            $body = preg_replace('~<br\s*/?>|</(?:p|div|tr|h[1-6])>~i', "\n", $body);
            $body = html_entity_decode(strip_tags($body), ENT_QUOTES | ENT_HTML5, 'UTF-8');
            $body = preg_replace('/[\h\x{200B}\x{200C}\x{200D}\x{FEFF}]+/u', ' ', $body);
            $body = preg_replace('/ *\R */u', "\n", $body);
            $body = preg_replace('/\n{3,}/', "\n\n", $body);
        }
        $body = trim($body);
        $meta['body'] = strlen($body) > 200000 ? substr($body, 0, 200000) . "\n[Zkráceno; celá zpráva je ve webmailu.]" : $body;
        $meta['attachments'] = [];
        if ($meta['spam']) return $meta;
        foreach ($parsed->getAttachments()->values() as $index => $file) {
            if ($index >= 200) throw new MailRequestError(413, 'Zpráva má příliš mnoho příloh.');
            $meta['attachments'][] = ['section' => (string)($index + 1), 'name' => mailboxHeader((string)$file->getName()) ?: 'priloha', 'size' => (int)$file->getSize()];
        }
        return $meta;
    }

    public function attachment(string $key, string $section): array {
        if (!preg_match('/^[1-9][0-9]{0,2}$/D', $section)) throw new MailRequestError(400, 'Neplatná příloha.');
        [, $parsed] = $this->parsed($key);
        $file = $parsed->getAttachments()->values()->get((int)$section - 1);
        if (!$file) throw new MailRequestError(404, 'Příloha neexistuje.');
        $bytes = $file->getContent();
        if (strlen($bytes) > DIPISTAV_ATTACHMENT_LIMIT) throw new MailRequestError(413, 'Příloha je větší než 10 MB. Stáhněte ji ve webmailu.');
        return ['name' => mailboxHeader((string)$file->getName()) ?: 'priloha', 'content' => base64_encode($bytes)];
    }
}
