$proc = Start-Process -FilePath "cloudflared" -ArgumentList "tunnel","--url","http://localhost:8000" -RedirectStandardOutput "$env:TEMP\cf_stdout.txt" -RedirectStandardError "$env:TEMP\cf_stderr.txt" -PassThru
$proc.Id | Out-File "$env:TEMP\cf_pid.txt"
# Wait for tunnel URL to appear
for ($i=0; $i -lt 60; $i++) {
    Start-Sleep -Seconds 2
    $out = Get-Content "$env:TEMP\cf_stdout.txt" -ErrorAction SilentlyContinue
    if ($out -match "https://[^\s]+\.trycloudflare\.com") {
        $matches = $out | Select-String "https://[^\s]+\.trycloudflare\.com"
        $matches.Matches.Value | Out-File "$env:TEMP\cf_url.txt"
        break
    }
}
