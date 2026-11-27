# Campass

- `server/` (Render): Express + MongoDB
- `client/` (Vercel): React + Vite

## Run locally
1. `cd server && cp .env.example .env && npm i && npm run dev`
2. `cd client && cp .env.example .env && npm i && npm run dev`

## Accounts
Students sign up with email and password. Name and USN are saved on first sign-up; the database starts empty.
Email ownership and USNs are not verified. First admin: sign up, then set `role: "ADMIN"` on your record in MongoDB.

## Payments (direct UPI)
1. Set `UPI_ID` and `UPI_PAYEE_NAME` on the server (an event may override with `upiId` / `upiName`).
2. The student pays by UPI link or QR and submits the 12-digit UTR.
3. The organizer checks the bank/UPI statement and approves in Organizer Dashboard -> Payments to verify.
Refunds are made by hand. A UTR on its own is not proof of payment.

Run one server instance (in-process queue and cron jobs).
