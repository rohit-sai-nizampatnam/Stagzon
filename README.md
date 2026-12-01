# STAG ERP — AI-powered Educational ERP (demo)

A working demo of a college/university ERP: **React** front end + **Node.js** back end, packaged to run as a single Node.js app on **Hostinger**.

## Modules
1. **Student Management** — admissions pipeline (applied → verified → admitted), profiles, documents & certificates, CSV import with row-level validation
2. **Academic Management** — programmes, regulations (attendance / pass rules, grade bands), sections, subjects, curriculum & syllabus coverage, academic calendar
3. **Timetable** — section and faculty timetables, slot editing with automatic faculty-clash detection
4. **Attendance** — period-wise marking, QR attendance (5-minute rotating code), missed-attendance tracker, shortage report, faculty check-in (Web/QR)
5. **Examination** — scheduling with clash checks, eligibility (attendance + fees), condonation, hall tickets, exam fees, seating plans, supplementary registration
6. **Evaluation** — marks entry with validation (nothing saves if any row is invalid), moderation flags, exam-cell verification & locking
7. **Results** — grades, SGPA/CGPA, backlogs, printable grade cards, subject-wise pass %
8. **Finance & Fees** — tuition/hostel/transport/exam fees, online payment (demo gateway), counter collection, receipts, bulk invoicing with duplicate protection
9. **Analytics & Reports** — department-wise KPIs, attendance trends, CGPA distribution, CSV exports
- **Extras:** Hostel (rooms, gender/capacity rules), Transport (routes, capacity, transport card), Placements (eligibility by CGPA/backlogs/year), Notices, Audit log, System health
- **AI:** Ask STAG assistant; students — study notebooks (PDF/text) with summary, quiz, flashcards and document chat, mock interviews, resume builder, skill assessments, job readiness; faculty — question-paper generator; leadership — AI insights. Uses **Amazon Bedrock** when configured, otherwise a built-in offline engine.

## Roles (password for all demo users: `Demo@123`)
| Role | Username |
|---|---|
| Administrator | `admin` |
| Principal / Dean | `principal` |
| HOD (CSE) | `hod.cse` |
| Faculty | `fac.cse1` |
| Exam Cell | `examcell` |
| Accounts | `accounts` |
| Warden | `warden` |
| Placement Officer | `tpo` |
| Student (topper) | `SOE25CS106` |
| Student (hall ticket on hold) | `SOE25CS101` |
| Student (backlog) | `SOE24CS201` |
| Parent | `p.SOE25CS106` |

Institution codes: `SOE` (Engineering) and `SOM` (Management) — two tenants to show data isolation.

## Run locally
```bash
npm start                 # API + prebuilt web app on http://localhost:3000
npm test                  # 137 end-to-end API checks incl. fallbacks
```
Develop the UI with hot reload:
```bash
cd client && npm install && npm run dev     # http://localhost:5173 (proxies /api)
npm run dev:api                              # in the project root
npm run build                                # rebuild client/dist
```

## Architecture
- `server/` — Node.js 18+ HTTP API, **zero npm dependencies** (built-in `http` + `crypto`): JWT auth (HS256), scrypt password hashing, role + row-level access, rate limiting, per-tenant JSON store with atomic writes, backup and self-recovery. Serves `client/dist` with SPA fallback and gzip.
- `client/` — React 19 + Vite. Dependency-free charts, offline cache, error boundaries.
- `scripts/` — `smoke-test.mjs` (API), `ui_test.py` / `ui_flows.py` (browser), `build-client.mjs`.

## Fallbacks built in
| Failure | What happens |
|---|---|
| API down / slow (15 s timeout) | Reads retry once, then show last cached data with a banner; writes show a clear error |
| Session expired / account disabled | Signed out with a message |
| Data file corrupted | Restored from `.bak`, else reseeded; event shown in System health |
| Data folder not writable | Runs in memory and warns admins |
| Missing `JWT_SECRET` | Random secret + warning (users re-login after restart) |
| Bedrock not configured / error / timeout | Retry once, circuit breaker after 3 failures, offline AI engine answers |
| PDF without text / PDF reader fails | Asks the user to paste text |
| Payment declined / double click | Clear failure message; idempotency key prevents double charge |
| QR image service unreachable | Code shown as text |
| Build tool missing on server | Uses prebuilt `client/dist` |
| UI crash in one screen | Error boundary keeps the rest of the app working |

See **DEPLOY-HOSTINGER.md** to go live.
