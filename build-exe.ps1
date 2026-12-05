$ErrorActionPreference = "Stop"

Write-Host "==> Building SoundCloud Aura frontend (Vite)..." -ForegroundColor Cyan
npm.cmd run build

Write-Host "==> Compiling native Rust binary (release, MSVC)..." -ForegroundColor Cyan
cargo +stable-x86_64-pc-windows-msvc build --release

New-Item -ItemType Directory -Force -Path "release" | Out-Null
Copy-Item "target\release\soundcloud-aura.exe" "release\SoundCloud Aura.exe" -Force

$sizeMb = [Math]::Round((Get-Item "release\SoundCloud Aura.exe").Length / 1MB, 2)
Write-Host "==> Done! Standalone portable EXE: release\SoundCloud Aura.exe ($sizeMb MB)" -ForegroundColor Green
Write-Host "    User data & DPAPI-encrypted session are stored on disk at %LOCALAPPDATA%\SoundCloudAura" -ForegroundColor Gray
