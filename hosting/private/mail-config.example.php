<?php
// Copy as mail-config.php OUTSIDE the public web directory. Never commit the filled file.
return [
    'enabled' => false,
    'mailbox_enabled' => false,
    'imap_password' => '', // Password for info@dipistav.cz; private server file only.
    'supabase_url' => 'https://vhroaqyystfajeeqpnlu.supabase.co',
    'service_role_key' => 'FILL_PRIVATE_SERVICE_ROLE_KEY',
    'webhook_secret' => 'FILL_RANDOM_SECRET_AT_LEAST_32_CHARACTERS',
    'allowed_origins' => ['https://dipistav.cz', 'https://www.dipistav.cz'],
];
