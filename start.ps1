$ErrorActionPreference = "Stop"
$projectRoot = $PSScriptRoot
$venvPath = Join-Path $projectRoot ".venv"
$venvPython = Join-Path $venvPath "Scripts\python.exe"
$frontendPath = Join-Path $projectRoot "frontend"

if (-not (Test-Path $venvPython)) {
    if (Get-Command py -ErrorAction SilentlyContinue) {
        & py -3 -m venv $venvPath
    } elseif (Get-Command python -ErrorAction SilentlyContinue) {
        & python -m venv $venvPath
    } else {
        throw "Python 3 is required. Install Python and run start.ps1 again."
    }
    if ($LASTEXITCODE -ne 0) {
        throw "Could not create the Python virtual environment."
    }
}

Push-Location $projectRoot
try {
    & $venvPython -c "import fastapi, uvicorn, dotenv, google.genai, cv2, numpy, PIL, edge_tts, gtts, reportlab, bcrypt, jwt, slowapi, sklearn" 2>$null
    if ($LASTEXITCODE -ne 0) {
        & $venvPython -m pip install -r backend\requirements.txt -r tests\requirements.txt
        if ($LASTEXITCODE -ne 0) {
            throw "Could not install backend and test dependencies."
        }
    }

    if (-not (Test-Path (Join-Path $frontendPath "node_modules"))) {
        if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
            throw "Node.js and npm are required to install frontend dependencies."
        }
        Push-Location $frontendPath
        try {
            if (Test-Path "package-lock.json") {
                & npm ci
            } else {
                & npm install
            }
            if ($LASTEXITCODE -ne 0) {
                throw "Could not install frontend dependencies."
            }
        } finally {
            Pop-Location
        }
    }

    & $venvPython -c "from backend.db import init_db; from backend.auth import initialize_auth_database; init_db(); initialize_auth_database()"
    if ($LASTEXITCODE -ne 0) {
        throw "Could not initialize backend database."
    }

    $node = Get-Command node -ErrorAction SilentlyContinue
    if (-not $node) {
        throw "Node.js is required to start the frontend."
    }
    $viteEntry = Join-Path $frontendPath "node_modules\vite\bin\vite.js"
    $backend = Start-Process -FilePath $venvPython -ArgumentList @("-m", "uvicorn", "backend.main:app", "--reload") -WorkingDirectory $projectRoot -PassThru
    try {
        $frontend = Start-Process -FilePath $node.Source -ArgumentList @($viteEntry, "--host", "0.0.0.0", "--port", "3000") -WorkingDirectory $frontendPath -PassThru
    } catch {
        Stop-Process -Id $backend.Id
        throw
    }
    Write-Host "SatyaLabel is starting. Frontend: http://localhost:3000 | Backend: http://localhost:8000"
    Write-Host "Backend PID: $($backend.Id) | Frontend PID: $($frontend.Id)"
} finally {
    Pop-Location
}
