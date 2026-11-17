<#
.SYNOPSIS
  AHMS seed-account rotation runbook driver (OPERATOR RUN, production DB).

.DESCRIPTION
  Safely rotates the shared demo credentials that ship with AHMS:

    * Active *.demo@ahms.local accounts: log in with the known shared password,
      change to a unique strong random password, then deactivate the account
      (is_active = false). Audit trail is written by the backend.
    * Inactive demo.*@ahms.local accounts: already disabled; their stale
      password hash is reported for an optional SQL-level scrub (see runbook).
    * admin@ahms.local: password rotated to a unique strong value, account kept
      active. The new password is written ONCE to a secured file.

  The script NEVER deletes accounts (clinical FK references are preserved) and
  NEVER prints a password to the console. Credentials are written to a file
  under %LOCALAPPDATA%\ahms-ops with NTFS ACL restricted to the current user.

  Safety guards:
    - Refuses to run against a database that looks like the dev/qa database
      (presence of QA patient UHID 2026000101) unless -AllowNonProduction.
    - Dry run by default; pass -Apply to mutate.
    - Idempotent: accounts whose shared password no longer works are skipped.

  Companion: ops/seed_rotation_runbook.md
#>
param(
  [string]$BaseUrl            = "http://localhost:8080/api/v1",
  [string]$DbHost             = "localhost",
  [int]   $DbPort             = 5432,
  [string]$DbUser             = "postgres",
  [string]$DbPassword         = "postgres",
  [string]$DbName             = "postgres",
  [switch]$Apply,
  [switch]$AllowNonProduction,
  [string]$SharedDemoPassword = "Demo@12345",
  [string]$SharedAdminPassword= "ChangeMe123!"
)

$ErrorActionPreference = "Continue"
$credDir = Join-Path $env:LOCALAPPDATA "ahms-ops"
New-Item -ItemType Directory -Path $credDir -Force | Out-Null
$credFile = Join-Path $credDir ("seed-rotation-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".txt")

function New-StrongPassword {
  $bytes = New-Object byte[] 24
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $p = [Convert]::ToBase64String($bytes) -replace '[/+=]', ''
  # guarantee a letter + digit so it passes the (lenient) policy if reused
  return "Ahms-" + $p.Substring(0, 20) + "9x"
}

function Invoke-Api([string]$method, [string]$url, $headers, $body) {
  try {
    if ($body) {
      return Invoke-RestMethod -Uri $url -Method $method -Headers $headers -Body ($body | ConvertTo-Json -Depth 5) -ContentType "application/json" -TimeoutSec 15
    } else {
      return Invoke-RestMethod -Uri $url -Method $method -Headers $headers -TimeoutSec 15
    }
  } catch {
    return @{ __error = $_.Exception.Response.StatusCode.value__; __msg = $_.Exception.Message }
  }
}

function Is-Error($r) { return $r -is [hashtable] -and $r.__error }

# ---------------------------------------------------------------- safety guard
Write-Host "AHMS seed-account rotation" -ForegroundColor Cyan
Write-Host "target db: $DbHost`:$DbPort/$DbName  apply=$($Apply.IsPresent)" -ForegroundColor DarkGray

$qaProbe = docker exec ahms_postgres psql -U $DbUser -d $DbName -At -c "SELECT count(*) FROM patients WHERE uhid='2026000101';" 2>$null
if ($qaProbe -eq "1" -and -not $AllowNonProduction) {
  Write-Host ""
  Write-Host "REFUSED: target database contains QA patient UHID 2026000101 (looks like dev/qa)." -ForegroundColor Red
  Write-Host "Re-run with -AllowNonProduction if you really intend to rotate the dev database." -ForegroundColor Red
  exit 1
}

# ---------------------------------------------------------------- inventory
Write-Host ""
Write-Host "1. Inventory" -ForegroundColor Cyan
$inventorySql = @"
SELECT u.id, u.email, r.name, u.is_active,
  (SELECT count(*) FROM doctors d WHERE d.user_id=u.id) AS doctor_rows,
  (SELECT count(*) FROM audit_logs a WHERE a.user_id=u.id) AS audit_rows,
  (SELECT count(*) FROM bills b WHERE b.billed_by_user_id=u.id) AS bills,
  (SELECT count(*) FROM payments p WHERE p.received_by_user_id=u.id) AS payments
FROM users u JOIN roles r ON r.id=u.role_id
WHERE u.email = 'admin@ahms.local'
   OR u.email LIKE '%.demo@ahms.local'
   OR u.email LIKE 'demo.%@ahms.local'
ORDER BY r.name, u.email;
"@
$inv = docker exec ahms_postgres psql -U $DbUser -d $DbName -F "|" -A -t -c $inventorySql 2>$null
$rows = @()
foreach ($line in $inv) {
  if (-not $line.Trim()) { continue }
  $parts = $line.Trim().Split("|")
  $rows += [pscustomobject]@{
    Id          = $parts[0]
    Email       = $parts[1]
    Role        = $parts[2]
    IsActive    = ($parts[3] -eq "t")
    DoctorRows  = [int]$parts[4]
    AuditRows   = [int]$parts[5]
    Bills       = [int]$parts[6]
    Payments    = [int]$parts[7]
  }
}
"Found $($rows.Count) seed/shared accounts."
$rows | Format-Table Email, Role, IsActive, DoctorRows, AuditRows, Bills, Payments -AutoSize

$activeDemo  = $rows | Where-Object { $_.IsActive -and $_.Email -like "*.demo@ahms.local" }
$inactiveDemo = $rows | Where-Object { -not $_.IsActive -and ($_.Email -like "demo.*@ahms.local" -or $_.Email -like "*.demo@ahms.local") }
$adminRow    = $rows | Where-Object { $_.Email -eq "admin@ahms.local" }

Write-Host "Active demo accounts to rotate+disable: $($activeDemo.Count)"
Write-Host "Already-inactive demo accounts (password scrub optional): $($inactiveDemo.Count)"
Write-Host ""

if (-not $Apply) {
  Write-Host "DRY RUN. Re-run with -Apply to perform rotation." -ForegroundColor Yellow
  Write-Host "Planned actions:" -ForegroundColor Yellow
  foreach ($a in $activeDemo) { Write-Host "  - rotate+disable $($a.Email) ($($a.Role))" }
  if ($adminRow) { Write-Host "  - rotate (keep active) admin@ahms.local" }
  foreach ($i in $inactiveDemo) { Write-Host "  - (manual) scrub password hash for $($i.Email)" }
  Write-Host ""
  Write-Host "Inactive-account SQL scrub (run manually after generating a hash):" -ForegroundColor DarkGray
  Write-Host "  -- generate a hash with:  cd backend && go run ./cmd/rotate-hash '<burner password>'" -ForegroundColor DarkGray
  Write-Host "  UPDATE users SET password_hash='<hash>', updated_at=NOW() WHERE email LIKE 'demo.%@ahms.local' OR email LIKE '%.demo@ahms.local';" -ForegroundColor DarkGray
  exit 0
}

# ---------------------------------------------------------------- apply
Write-Host "2. Apply rotation" -ForegroundColor Cyan
$lines = @()
$lines += "AHMS seed-account rotation - $(Get-Date -Format o)"
$lines += "Target DB: $DbHost`:$DbPort/$DbName"
$lines += ""
$lines += "ROTATED (account kept active):"
$lines += "  admin@ahms.local  ->  (see below)"
$lines += ""
$lines += "ROTATED + DISABLED (shared demo credential removed):"

# Admin first? No - do demo accounts first (admin token needed for deactivation),
# then admin last (its own password change revokes all admin sessions).
$adminToken = $null
# log in as admin with OLD password
$adminLogin = Invoke-Api "Post" "$BaseUrl/auth/login" $null @{ email="admin@ahms.local"; password=$SharedAdminPassword }
if (Is-Error $adminLogin) {
  Write-Host "Cannot log in as admin@ahms.local with the shared password - already rotated? ($($adminLogin.__error))" -ForegroundColor Yellow
} else {
  $adminToken = $adminLogin.data.access_token
  Write-Host "Admin session established."
}

# rotate + disable each active demo account
foreach ($acct in $activeDemo) {
  Write-Host "  rotating $($acct.Email) ..." -NoNewline
  Start-Sleep -Seconds 7
  $login = Invoke-Api "Post" "$BaseUrl/auth/login" $null @{ email=$acct.Email; password=$SharedDemoPassword }
  if (Is-Error $login) {
    Write-Host " SKIP (login failed: $($login.__error))" -ForegroundColor Yellow
    continue
  }
  $newPw = New-StrongPassword
  $uid = $login.data.user.id
  $cp = Invoke-Api "Post" "$BaseUrl/auth/change-password" @{ Authorization = "Bearer $($login.data.access_token)" } @{ old_password=$SharedDemoPassword; new_password=$newPw }
  if (Is-Error $cp) {
    Write-Host " CHANGE-PASSWORD FAILED ($($cp.__error))" -ForegroundColor Red
    continue
  }
  # deactivate via admin
  if ($adminToken) {
    $del = Invoke-Api "Delete" "$BaseUrl/users/$uid" @{ Authorization = "Bearer $adminToken" } $null
    if (Is-Error $del) { Write-Host " (deactivate failed: $($del.__error))" -NoNewline -ForegroundColor Yellow }
    else { Write-Host " (deactivated)" -NoNewline -ForegroundColor Green }
  }
  $lines += "  $($acct.Email)  ->  $newPw"
  Write-Host " OK" -ForegroundColor Green
}

# rotate admin password last
if ($adminToken) {
  Write-Host "  rotating admin@ahms.local ..." -NoNewline
  Start-Sleep -Seconds 7
  $newAdminPw = New-StrongPassword
  $cp = Invoke-Api "Post" "$BaseUrl/auth/change-password" @{ Authorization = "Bearer $adminToken" } @{ old_password=$SharedAdminPassword; new_password=$newAdminPw }
  if (Is-Error $cp) {
    Write-Host " FAILED ($($cp.__error))" -ForegroundColor Red
  } else {
    $lines = $lines -replace "  admin@ahms.local  ->  \(see below\)", "  admin@ahms.local  ->  $newAdminPw"
    Write-Host " OK" -ForegroundColor Green
  }
}

# secured credential file
$lines += ""
$lines += "Inactive demo accounts (password scrub optional - see runbook):"
foreach ($i in $inactiveDemo) { $lines += "  $($i.Email)" }
$lines += ""
$lines += "Store this file in a password manager, then delete it."
$lines | Set-Content -Path $credFile -Encoding UTF8

# restrict ACL to current user
try {
  $acl = Get-Acl $credFile
  $acl.SetAccessRuleProtection($true, $false)
  $rule = New-Object System.Security.AccessControl.FileSystemAccessRule($env:USERNAME, "FullControl", "Allow")
  $acl.AddAccessRule($rule)
  Set-Acl $credFile $acl
} catch { Write-Host "ACL hardening failed (manual): $($_.Exception.Message)" -ForegroundColor Yellow }

Write-Host ""
Write-Host "Rotation complete." -ForegroundColor Green
Write-Host "Credentials written to: $credFile" -ForegroundColor Yellow
Write-Host "Move them into the hospital's password manager, then delete that file." -ForegroundColor Yellow
Write-Host ""
Write-Host "Inactive-account SQL scrub (optional, see runbook):" -ForegroundColor DarkGray
Write-Host "  go run ./cmd/rotate-hash '<burner password>'   # prints a bcrypt hash" -ForegroundColor DarkGray
Write-Host "  UPDATE users SET password_hash='<hash>' WHERE email LIKE 'demo.%@ahms.local';" -ForegroundColor DarkGray
