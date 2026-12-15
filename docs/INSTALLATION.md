# Installation — EvidenceFusion AI

## Prerequisites
- Windows 11 (or Linux/macOS)
- Python 3.10+ (pip)
- Node.js 18+ (npm)
- Git

> On this machine, Python is installed at `C:\Users\ABHISHEK\AppData\Local\Programs\Python\Python310\python.exe` (not on PATH). Invoke it by full path or add it to PATH.

## 1. Clone the repository
```powershell
git clone https://github.com/forensicscyber13-hue/MINOR-PROJECT.git
cd MINOR-PROJECT
```

## 2. Backend setup
```powershell
cd backend
copy .env.example .env
# Edit .env: set GEMINI_API_KEY (optional, for AI summaries) and SECRET_KEY
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

If Python is not on PATH, use:
```powershell
& "C:\Users\ABHISHEK\AppData\Local\Programs\Python\Python310\python.exe" -m pip install -r requirements.txt
& "C:\Users\ABHISHEK\AppData\Local\Programs\Python\Python310\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

## 3. Frontend setup
```powershell
cd ../frontend
npm install
npm run dev          # http://localhost:5173
```

For production single-origin, build the frontend and let the backend serve it:
```powershell
cd ../frontend
npm run build
# then start the backend; it serves /frontend/dist on :8000
```

## 4. Verify
- Application: http://127.0.0.1:8000
- API docs: http://127.0.0.1:8000/docs
- Health: http://127.0.0.1:8000/health

## 5. First-run accounts
Two accounts (`admin`, `investigator`) are created automatically on
first startup by the server-side seed in `backend/app/main.py`
(`seed_default_users`). Their passwords exist only in that backend seed - they
are never published in the UI, README, docs, or the frontend bundle. You can
also register your own account from the login screen ("Create an account") —
new registrations are always `investigator`.

## Environment variables (backend/.env)
| Variable | Purpose | Example |
|----------|---------|---------|
| SECRET_KEY | JWT signing secret | `replace-with-strong-secret` |
| DATABASE_URL | SQLAlchemy DB URL | `sqlite:///./evidencefusion.db` |
| STORAGE_BACKEND | `local` or `r2` | `local` |
| EVIDENCE_ROOT | Working-copy storage dir | `./storage/evidence` |
| GEMINI_API_KEY | Google Gemini API key (server-side) | `AI...` |
| GEMINI_MODEL | Gemini model | `gemini-1.5-flash` |
| R2_* | Cloudflare R2 credentials (prod) | — |

> Never commit `.env`. It is gitignored.
