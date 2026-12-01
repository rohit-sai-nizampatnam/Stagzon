# Qampus — ERP of Malla Reddy Vishwavidyapeeth

Qampus is the AI-powered ERP for **Malla Reddy Vishwavidyapeeth (Deemed to be University), Hyderabad**. It is built with React and Node.js and runs as one Node.js app on Hostinger.

## What comes from mrvv.edu.in
- University profile, UGC recognition, sponsor, campus and "Strengths" figures
- 7 constituent colleges (MRIMS, MRMCW, MRIDS, MRDCW, MRCON, MRIPS, MRTC) and 8 Schools of Eminence (SMST, SDST, SNST, SPST, SAHST, SPHEHT, SDHST, SEST), each with its flag colour
- 155 programmes with intake, duration, tuition, miscellaneous and NRI fees from the official **Fee Details 2025-26** notification (`server/lib/mrv-catalog.js`)
- Academic framework (CBCS, MEME, ABC, CUET), collaborators and official links
- Brand colours: navy `#0E0B4D`, MRV blue `#22409A`, orange `#F26C22`, magenta band `#8A173E → #E547C0`

## Starter records
To make every module usable on day one, Qampus starts with 17 running classes, 204 students, 72 faculty and their attendance, marks and fee records. These are placeholder people, not real MRV records. Before go-live, an admin goes to **System & Users → Go-live data controls → Clear starter records** and imports MRV's student data (**Students → Import CSV**).

## Sign-in
Every account starts with the password `Mrv@2026` and is asked to change it.

| Role | Username |
|---|---|
| ERP Administrator | `admin` |
| Vice-Chancellor | `vc` |
| Controller of Examinations | `coe` |
| Finance Office | `finance` |
| Chief Warden | `warden` |
| Training & Placement | `tpo` |
| Dean / Principal of a unit | `dean.<unit>`, e.g. `dean.smst`, `dean.mrims` |
| Faculty | `fac.<unit><n>`, e.g. `fac.mrtc1` |
| Student | roll number, e.g. `MRV25MBBS002` |
| Parent | `p.<roll number>` |

## Run
```bash
npm start          # http://localhost:3000 — landing page at /, sign-in at /login
npm test           # 137 end-to-end API checks
npm run build      # rebuild the React app (Vite; falls back to esbuild or the prebuilt app)
```
See DEPLOY-HOSTINGER.md for deployment and environment variables.
