$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$publicPath = Join-Path $project '.env.production.local'
$privateDir = Join-Path $project 'hosting/private'
$privatePath = Join-Path $privateDir 'contact-recaptcha.php'

$siteKey = (Read-Host 'reCAPTCHA v3 Site key').Trim()
if ($siteKey -cnotmatch '^[A-Za-z0-9_-]+$') { throw 'Neplatný Site key.' }

$secretInput = Read-Host 'reCAPTCHA v3 Secret key' -AsSecureString
$secretPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secretInput)
try {
    $secret = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secretPtr).Trim()
    if ($secret -cnotmatch '^[A-Za-z0-9_-]+$') { throw 'Neplatný Secret key.' }

    $null = New-Item -ItemType Directory -Force -Path $privateDir
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    [IO.File]::WriteAllText($privatePath, "<?php`nreturn '$secret';`n", $utf8)

    $lines = @()
    if (Test-Path -LiteralPath $publicPath) {
        $lines = @(Get-Content -LiteralPath $publicPath -Encoding UTF8 | Where-Object {
            $_ -cnotmatch '^\s*(?:export\s+)?VITE_CONTACT_RECAPTCHA_SITE_KEY\s*='
        })
    }
    $lines += "VITE_CONTACT_RECAPTCHA_SITE_KEY=$siteKey"
    [IO.File]::WriteAllLines($publicPath, [string[]]$lines, $utf8)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secretPtr)
    $secretInput.Dispose()
    Remove-Variable secret -ErrorAction SilentlyContinue
}

Write-Host 'Nahrajte hosting/private/contact-recaptcha.php pres SFTP do data/dipistav-private/ vedle mail-config.php.'
Write-Host 'Pak spustte npm run build a nahrajte obsah dist/client do verejne slozky webu.'
