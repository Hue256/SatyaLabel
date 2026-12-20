#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$project_root"

if ! command -v python3 >/dev/null 2>&1; then
  echo "Python 3 is required." >&2
  exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "Node.js and npm are required." >&2
  exit 1
fi

venv_path="$project_root/.venv"
if [[ ! -x "$venv_path/bin/python" ]]; then
  python3 -m venv "$venv_path"
fi

if ! "$venv_path/bin/python" -c "import fastapi, uvicorn, dotenv, google.genai, cv2, numpy, PIL, edge_tts, gtts, reportlab, bcrypt, jwt, slowapi, sklearn" >/dev/null 2>&1; then
  "$venv_path/bin/python" -m pip install -r backend/requirements.txt -r tests/requirements.txt
fi

if [[ ! -d "$project_root/frontend/node_modules" ]]; then
  if [[ -f "$project_root/frontend/package-lock.json" ]]; then
    (cd "$project_root/frontend" && npm ci)
  else
    (cd "$project_root/frontend" && npm install)
  fi
fi

"$venv_path/bin/python" -c "from backend.db import init_db; from backend.auth import initialize_auth_database; init_db(); initialize_auth_database()"

"$venv_path/bin/python" -m uvicorn backend.main:app --reload &
backend_pid=$!
node "$project_root/frontend/node_modules/vite/bin/vite.js" "$project_root/frontend" --host 0.0.0.0 --port 3000 &
frontend_pid=$!

cleanup() {
  kill "$backend_pid" "$frontend_pid" 2>/dev/null || true
  wait "$backend_pid" "$frontend_pid" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "SatyaLabel is running. Frontend: http://localhost:3000 | Backend: http://localhost:8000"
wait "$backend_pid" "$frontend_pid"
