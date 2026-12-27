<?php
declare(strict_types=1);
require __DIR__ . '/../public/api/mailbox-lib.php';
$manager = new \Webklex\PHPIMAP\ClientManager();
// Loopback fixture only; production explicitly requires TLS and validates certificates.
$client = $manager->make(['host' => '127.0.0.1', 'port' => (int)getenv('TEST_IMAP_PORT'), 'encryption' => false,
    'username' => 'fixture', 'password' => 'fixture', 'protocol' => 'imap', 'timeout' => 5]);
$client->connect();
$box = new DipistavMailbox(['mailbox_enabled' => true, 'imap_password' => 'fixture'], $client);
$list = $box->messages(1, '');
if (count($list['messages']) !== 1 || $list['messages'][0]['key'] !== '42:7') throw new RuntimeException('list failed');
if ($box->unread([]) !== 1) throw new RuntimeException('unread failed');
$message = $box->message('42:7');
if ($message['body'] !== 'Dobrý den' || $message['replyTo'] !== 'customer@example.com') throw new RuntimeException('message failed');
if (base64_decode($box->attachment('42:7', '1')['content']) !== '%PDF-fake-test') throw new RuntimeException('attachment failed');
unset($box);
echo "Wire protocol, MIME and read-only handling passed.\n";
