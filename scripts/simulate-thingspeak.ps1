param(
  [string]$WriteApiKey = $env:THINGSPEAK_WRITE_API_KEY,
  [int]$IntervalSeconds = 20,
  [int]$Count = 0
)

# Simulates a moving water-monitoring device by posting random sensor readings + GPS
# to a ThingSpeak channel every N seconds.
#
# Usage:
#   $env:THINGSPEAK_WRITE_API_KEY="YOUR_WRITE_API_KEY"
#   .\scripts\simulate-thingspeak.ps1
#
# Or pass the key directly:
#   .\scripts\simulate-thingspeak.ps1 -WriteApiKey "YOUR_WRITE_API_KEY" -IntervalSeconds 20
#
# Count = 0 means run forever (Ctrl+C to stop).

if ([string]::IsNullOrWhiteSpace($WriteApiKey)) {
  Write-Error "Missing Write API key. Set THINGSPEAK_WRITE_API_KEY or pass -WriteApiKey."
  exit 1
}

if ($IntervalSeconds -lt 15) {
  Write-Warning "ThingSpeak free tier typically allows one update every 15 seconds. Using 15 seconds."
  $IntervalSeconds = 15
}

# Starting point (Penang area) - change if you want another location.
$lat = 5.4141
$lng = 100.3288

$sent = 0
Write-Host "Starting ThingSpeak simulator (interval: $IntervalSeconds s). Press Ctrl+C to stop."

while ($true) {
  $ph   = [math]::Round((Get-Random -Minimum 65 -Maximum 85) / 10, 2)    # 6.5 - 8.5
  $turb = [math]::Round((Get-Random -Minimum 5  -Maximum 40) / 10, 2)    # 0.5 - 4.0
  $temp = [math]::Round((Get-Random -Minimum 180 -Maximum 320) / 10, 1)  # 18.0 - 32.0 C
  $tds  = Get-Random -Minimum 200 -Maximum 500                           # ppm

  # Simulate small GPS movement
  $lat += (Get-Random -Minimum -5 -Maximum 6) / 10000
  $lng += (Get-Random -Minimum -5 -Maximum 6) / 10000

  $uri = "https://api.thingspeak.com/update?api_key=$([uri]::EscapeDataString($WriteApiKey))&field1=$ph&field2=$turb&field3=$temp&field4=$tds&field5=$lat&field6=$lng"

  try {
    $result = Invoke-RestMethod -Uri $uri -Method Get
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    if ([int]$result -gt 0) {
      Write-Host "[$timestamp] OK entry=$result ph=$ph turb=$turb temp=$temp tds=$tds lat=$lat lng=$lng"
    } else {
      Write-Warning "[$timestamp] ThingSpeak returned 0 (not saved). Check write key/rate limit/fields."
    }
  } catch {
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    Write-Warning "[$timestamp] Request failed: $($_.Exception.Message)"
  }

  $sent++
  if ($Count -gt 0 -and $sent -ge $Count) {
    Write-Host "Done. Sent $sent updates."
    break
  }

  Start-Sleep -Seconds $IntervalSeconds
}
