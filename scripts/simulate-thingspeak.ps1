param(
  [string]$WriteApiKey = $env:THINGSPEAK_WRITE_API_KEY,
  [int]$IntervalSeconds = 20,
  [int]$Count = 0,
  [int]$MaxSeconds = 0,
  # Optional: GitHub API URL of the workflow running this script. When the workflow
  # is no longer active (switch turned off), the script stops after the current reading.
  [string]$StopCheckUrl = '',
  # Optional: GitHub API URL listing runs of the short manual demo workflow. While one of
  # those runs is active, this script pauses so the two never fight over ThingSpeak's
  # one-update-per-15s limit.
  [string]$PauseWhileUrl = '',
  # Optional token used for the stop check (needs Actions read).
  [string]$GitHubToken = ''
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
# Count = 0 means run until stopped (Ctrl+C).
# MaxSeconds = 0 means no time limit; otherwise stop after that many seconds.

if ([string]::IsNullOrWhiteSpace($WriteApiKey)) {
  Write-Error "Missing Write API key. Set THINGSPEAK_WRITE_API_KEY or pass -WriteApiKey. In GitHub Actions, add the repository secret THINGSPEAK_WRITE_API_KEY."
  exit 1
}

if ($IntervalSeconds -lt 15) {
  Write-Warning "ThingSpeak free tier typically allows one update every 15 seconds. Using 15 seconds."
  $IntervalSeconds = 15
}

$inv = [System.Globalization.CultureInfo]::InvariantCulture

# Starting point (Penang area) - change if you want another location.
$lat = 5.4141
$lng = 100.3288

function Get-ApiHeaders {
  $headers = @{ 'Accept' = 'application/vnd.github+json'; 'User-Agent' = 'demo-simulator' }
  if (-not [string]::IsNullOrWhiteSpace($GitHubToken)) {
    $headers['Authorization'] = "Bearer $GitHubToken"
  }
  return $headers
}

function Test-WorkflowStillActive {
  if ([string]::IsNullOrWhiteSpace($StopCheckUrl)) { return $true }
  try {
    $state = (Invoke-RestMethod -Uri $StopCheckUrl -Headers (Get-ApiHeaders) -TimeoutSec 15).state
    if (-not [string]::IsNullOrWhiteSpace($state) -and $state -ne 'active') { return $false }
    return $true
  } catch {
    # Fail open: a failed state check should not stop an active demo.
    Write-Warning "Could not check workflow state ($($_.Exception.Message)); continuing."
    return $true
  }
}

function Test-OtherDemoRunActive {
  if ([string]::IsNullOrWhiteSpace($PauseWhileUrl)) { return $false }
  try {
    $runs = (Invoke-RestMethod -Uri $PauseWhileUrl -Headers (Get-ApiHeaders) -TimeoutSec 15).workflow_runs
    foreach ($run in $runs) {
      if ($run.status -eq 'in_progress' -or $run.status -eq 'queued') { return $true }
    }
    return $false
  } catch {
    Write-Warning "Could not check for other demo runs ($($_.Exception.Message)); continuing."
    return $false
  }
}

$sent = 0
$ok = 0
$started = Get-Date
Write-Host "Starting ThingSpeak simulator (interval: $IntervalSeconds s). Press Ctrl+C to stop."

while ($true) {
  if (-not (Test-WorkflowStillActive)) {
    Write-Host "Workflow is no longer active (switch turned off). Stopping after $sent updates."
    break
  }

  if (Test-OtherDemoRunActive) {
    Write-Host "A manual demo run is active; pausing to avoid ThingSpeak rate-limit clashes."
    Start-Sleep -Seconds $IntervalSeconds
    if ($MaxSeconds -gt 0 -and ((Get-Date) - $started).TotalSeconds -ge $MaxSeconds) {
      Write-Host "Done. Sent $sent updates."
      break
    }
    continue
  }

  $ph   = [math]::Round((Get-Random -Minimum 65 -Maximum 85) / 10, 2)    # 6.5 - 8.5
  $turb = [math]::Round((Get-Random -Minimum 5  -Maximum 40) / 10, 2)    # 0.5 - 4.0
  $temp = [math]::Round((Get-Random -Minimum 180 -Maximum 320) / 10, 1)  # 18.0 - 32.0 C
  $tds  = Get-Random -Minimum 200 -Maximum 500                           # ppm

  # Simulate small GPS movement
  $lat += (Get-Random -Minimum -5 -Maximum 6) / 10000
  $lng += (Get-Random -Minimum -5 -Maximum 6) / 10000

  $query = @{
    api_key = $WriteApiKey
    field1  = $ph.ToString("0.##", $inv)
    field2  = $turb.ToString("0.##", $inv)
    field3  = $temp.ToString("0.#", $inv)
    field4  = $tds.ToString($inv)
    field5  = $lat.ToString("0.######", $inv)
    field6  = $lng.ToString("0.######", $inv)
  }

  $queryString = ($query.GetEnumerator() | ForEach-Object {
    "$($_.Key)=$([uri]::EscapeDataString([string]$_.Value))"
  }) -join "&"
  $uri = "https://api.thingspeak.com/update?$queryString"

  try {
    $result = Invoke-RestMethod -Uri $uri -Method Get
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    if ([int]$result -gt 0) {
      $ok++
      Write-Host "[$timestamp] OK entry=$result ph=$($query.field1) turb=$($query.field2) temp=$($query.field3) tds=$($query.field4) lat=$($query.field5) lng=$($query.field6)"
    } else {
      Write-Warning "[$timestamp] ThingSpeak returned 0 (not saved). Common causes: wrong write key, rate limit (<15s), or channel not accepting updates."
    }
  } catch {
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    $msg = $_.Exception.Message
    $resp = $_.Exception.Response
    if ($resp) {
      try {
        $stream = $resp.GetResponseStream()
        if ($stream) {
          $reader = New-Object System.IO.StreamReader($stream)
          $body = $reader.ReadToEnd()
          $reader.Close()
          if ($body) { $msg = "$msg | Response: $body" }
        }
      } catch {
        # Ignore response-read errors; keep original message.
      }
    }
    Write-Warning "[$timestamp] Request failed: $msg"
    Write-Warning "Check that the Write API key is correct and has no extra spaces/quotes."
  }

  $sent++
  $countReached = $Count -gt 0 -and $sent -ge $Count
  $timeReached = $MaxSeconds -gt 0 -and ((Get-Date) - $started).TotalSeconds -ge $MaxSeconds
  if ($countReached -or $timeReached) {
    Write-Host "Done. Sent $sent updates."
    break
  }

  Start-Sleep -Seconds $IntervalSeconds
}

if ($sent -gt 0 -and $ok -eq 0) {
  Write-Error "ThingSpeak rejected every update ($sent attempted). Check the write key, the channel, and the 15-second rate limit."
  exit 1
}

Write-Host "Finished. Sent $sent updates, $ok accepted."
