# Non-destructive local verification runner for Gates 2, 3, and 4-readiness.
# Never mutates Neon DB, never edits .env, never commits or pushes.
$ErrorActionPreference = 'Stop'

function Invoke-Step {
  param([string]$Label, [scriptblock]$Action)
  Write-Host "`n=== $Label ===" -ForegroundColor Cyan
  & $Action
  if ($LASTEXITCODE -ne 0) {
    throw "Step failed ($LASTEXITCODE): $Label"
  }
}

$metaDir = (Resolve-Path 'db/migrations/meta').Path
$snap19 = Join-Path $metaDir '0019_snapshot.json'
if (-not (Test-Path $snap19)) {
  Write-Host '=== Creating db/migrations/meta/0019_snapshot.json from 0018_snapshot.json ===' -ForegroundColor Cyan
  $raw = Get-Content -Raw 'db/migrations/meta/0018_snapshot.json'
  $updated = $raw.Replace('"prevId": "671ad1cd-97d1-47b1-bfc1-870a8b90471f"', '"prevId": "8d4a015d-33bd-4329-a668-5b74e6682953"').Replace('"id": "8d4a015d-33bd-4329-a668-5b74e6682953"', '"id": "' + [guid]::NewGuid().ToString() + '"')
  [System.IO.File]::WriteAllText($snap19, $updated)
}

$testFiles = @()
foreach ($dir in @('scripts/phase2', 'scripts/phase3', 'scripts/visual-context')) {
  if (Test-Path $dir) {
    $testFiles += Get-ChildItem -Path $dir -Recurse -Filter '*.test.mjs' | Sort-Object FullName | ForEach-Object { $_.FullName }
  }
}

Invoke-Step "Unit test suite ($($testFiles.Count) files)" {
  & node --test @testFiles
}

Invoke-Step 'App TypeScript typecheck' {
  npm run typecheck
}

Invoke-Step 'Extension TypeScript typecheck' {
  npm run ext:typecheck
}

Invoke-Step 'Read-only media preflight' {
  npm run media:preflight
}

Invoke-Step 'Default-off production build' {
  Remove-Item Env:FLANEUR_STAGE_MEDIA_DECODER -ErrorAction SilentlyContinue
  npm run build
}

Invoke-Step 'Default-off route trace verification' {
  npm run media:verify-traces
}

try {
  Invoke-Step 'Stage native decoder package' {
    npm run media:stage-app
  }
  Invoke-Step 'Staged decoder production build (FLANEUR_STAGE_MEDIA_DECODER=1)' {
    $env:FLANEUR_STAGE_MEDIA_DECODER = '1'
    npm run build
  }
  Invoke-Step 'Staged route trace verification' {
    npm run media:verify-traces -- --staged
  }
} finally {
  Remove-Item Env:FLANEUR_STAGE_MEDIA_DECODER -ErrorAction SilentlyContinue
  Write-Host "`n=== Restoring default-off state ===" -ForegroundColor Cyan
  npm run media:stage-app -- --clean
}

Invoke-Step 'Clean default-off rebuild & trace check' {
  npm run build
  if ($LASTEXITCODE -ne 0) { return }
  npm run media:verify-traces
}

Write-Host "`nAll local Gates 2, 3, and 4-readiness checks passed." -ForegroundColor Green
