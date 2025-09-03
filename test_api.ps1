# PowerShell script to test task-related API endpoints

$baseUrl = "http://localhost:3001"
$headers = @{ "Content-Type" = "application/json" }

# Test data
$providerId = 1
$taskId = 1

Write-Host "Expressing interest in task $taskId by provider $providerId..."
$body = @{ providerId = $providerId } | ConvertTo-Json
Invoke-RestMethod -Uri "$baseUrl/tasks/$taskId/express-interest" -Method POST -Headers $headers -Body $body

Write-Host "Accepting task $taskId by provider $providerId..."
Invoke-RestMethod -Uri "$baseUrl/tasks/$taskId/accept" -Method POST -Headers $headers -Body $body

Write-Host "Confirming provider $providerId for task $taskId..."
Invoke-RestMethod -Uri "$baseUrl/tasks/$taskId/confirm" -Method POST -Headers $headers -Body $body

Write-Host "Fetching tasks for client (userId=1)..."
Invoke-RestMethod -Uri "$baseUrl/tasks?userId=1&role=client" -Method GET -Headers $headers

Write-Host "Fetching tasks for provider (userId=1)..."
Invoke-RestMethod -Uri "$baseUrl/tasks?userId=1&role=provider" -Method GET -Headers $headers
