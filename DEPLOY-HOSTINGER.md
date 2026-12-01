# Deploying Qampus on Hostinger

Qampus runs as **one Node.js app** (API + React build). It needs a Hostinger plan with **Node.js Web Apps** (Business web hosting, Cloud hosting) or a **VPS**.

## Option A — Node.js Web App (hPanel)
1. Push this folder to a GitHub repository (the `.gitignore` already excludes secrets and data).
2. hPanel → **Websites → Add website → Node.js Apps** → *Import Git repository* (or upload the ZIP).
3. Build settings:
   - Node version: **20 or 22**
   - Root directory: `/`
   - Build command: `npm run build` (installs the client and runs Vite; if that fails it keeps the prebuilt `client/dist`)
   - Start command / entry file: `npm start` → `server/index.js`
4. Environment variables (from `.env.example`):
   - `JWT_SECRET` — **required**, a long random string
   - `DATA_DIR` — an absolute folder **outside** the app folder, e.g. `/home/u123456789/stag-data`, so redeploys don't erase data
   - `DEMO_MODE=true` for the demo (shows the OTP on screen and enables "Reset demo data")
   - Optional AI: `AWS_BEARER_TOKEN_BEDROCK`, `AWS_REGION`, `BEDROCK_MODEL_ID`
5. Deploy, then open `https://your-domain/api/health` — it should return `{"ok":true,...}`.
6. Sign in as `admin` / `Mrv@2026` → **System & Users → System health** should show *Storage: File (persistent)*.

Hostinger sets `PORT` automatically; the app reads it.

## Option B — VPS (Ubuntu)
```bash
sudo apt install -y nodejs npm nginx && sudo npm i -g pm2
git clone <repo> stag-erp && cd stag-erp
cp .env.example .env && nano .env        # set JWT_SECRET, DATA_DIR
npm run build && pm2 start server/index.js --name stag-erp && pm2 save && pm2 startup
```
Nginx: proxy `server_name erp.example.com;` → `proxy_pass http://127.0.0.1:3000;`, then `certbot --nginx` for HTTPS.

## Amazon Bedrock (optional)
1. AWS console → Amazon Bedrock → enable access to an Anthropic Claude model in your region.
2. Bedrock → **API keys** → create a key; put it in `AWS_BEARER_TOKEN_BEDROCK` (never in code).
3. Set `BEDROCK_MODEL_ID` to an inference-profile ID available in your region (default: Claude Haiku 4.5 US profile).
4. System health shows *AI provider: Amazon Bedrock*. If calls fail, the offline engine answers automatically.

## Going from demo to production
- Set `DEMO_MODE=false` once an SMS gateway sends OTPs (until then the reset OTP is shown on screen), and clear the starter records.
- Move storage to MySQL (Hostinger includes it; connect to `127.0.0.1:3306` from the app).
- Connect a real SMS gateway for OTPs and a payment gateway (Razorpay/PayU) in `server/routes/finance.js`.
