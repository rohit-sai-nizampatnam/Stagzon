// Malla Reddy Vishwavidyapeeth (MRV) — institutional catalogue for Qampus.
// Sources (read 1 Dec 2026):
//   • https://mrvv.edu.in/ (home, About, School programme pages)
//   • "Fee Details for the Academic Year 2025-26" — https://mrvv.edu.in/wp-content/uploads/2026/06/MRV-FEE-DETAILS.pdf
// Fees are per year in ₹. misc = miscellaneous fee; miscRule 'once' = 1st year one time, 'yearly' = every year.
// Programmes listed on the website without a row in the fee PDF have tuition: null ("as notified").

export const UNIVERSITY = {
  code: 'MRV',
  name: 'Malla Reddy Vishwavidyapeeth',
  shortName: 'MRV',
  tagline: '(Deemed to be University), Hyderabad',
  recognition: 'Recognised under section 3 of The UGC Act, 1956, vide Notification No.9-4/2024-U.3(A) by Department of Higher Education, Ministry of Education, Government of India.',
  sponsor: 'Chandramma Educational Society (CES), founded in 2002 by Shri. Ch. Malla Reddy',
  campusAcres: 73,
  city: 'Hyderabad',
  state: 'Telangana',
  location: { lat: 17.548281, lng: 78.431432 },
  website: 'https://mrvv.edu.in/',
  admissionsUG: 'https://admissions.mrvv.edu.in/application-form-academic-year-2026',
  admissionsPhD: 'https://admissions.mrvv.edu.in/mrvphd',
  academicFramework: ['Choice Based Credit System (CBCS)', 'Multiple Entry and Multiple Exit (MEME)', 'Academic Bank of Credits (ABC)', 'CUET – UG / PG admissions'],
  strengths: [
    { value: '7000+', label: 'Students under MRV' },
    { value: '75%', label: 'Girl students on campus' },
    { value: '70+', label: 'Acre lush green campus' },
    { value: '25+', label: 'National & international collaborations' },
    { value: '15+', label: 'Years in healthcare education' },
    { value: '10+', label: 'Countries represented on campus' },
    { value: '7', label: 'Constituent institutions' },
    { value: '3', label: 'Hospitals for hands-on training' },
  ],
  collaborators: ['IIT Hyderabad', 'BITS Pilani Hyderabad', 'IIIT Hyderabad', 'CSIR', 'IKP', 'Startoon Labs', 'Parisodhana', 'Schemetic', 'DECX', 'WE Hub', 'Prevest', 'Coltene', 'Mahindra University', 'Saveetha', 'Tufts University', 'AMIST', 'UAB', 'Medcubator', 'CPath', 'Momsoon', 'Clinosol', 'Bell Pharma', 'Sura Labs', 'Design Providence', 'Maker Global', 'DHCS', 'Atharv', 'University of Utah'],
  links: {
    about: 'https://mrvv.edu.in/about/', vision: 'https://mrvv.edu.in/about/vision-mission/', management: 'https://mrvv.edu.in/our-management/',
    ugcDisclosure: 'https://mrvv.edu.in/docs/UGCPublicSelf-Disclosure.pdf', policies: 'https://mrvv.edu.in/iqac/policies/', careers: 'https://mrvv.edu.in/careers/',
    contact: 'https://mrvv.edu.in/contact-us/', ombudsperson: 'https://mrvv.edu.in/ombudsperson/', feeDetails: 'https://mrvv.edu.in/wp-content/uploads/2026/06/MRV-FEE-DETAILS.pdf',
    grievance: 'https://docs.google.com/forms/d/1mGRPIvwT05SmhAtY4xo1WzzoJdGqCARfdcEETITCO8E/edit',
  },
  brand: { navy: '#0E0B4D', blue: '#22409A', orange: '#F26C22', magenta: '#E547C0', crimson: '#8A173E', deep: '#021536' },
};

// type: constituent college or School of Eminence. color = school flag colour on mrvv.edu.in
export const UNITS = [
  { code: 'MRIMS', name: 'Malla Reddy Institute of Medical Sciences', type: 'constituent', domain: 'Medical', color: '#C0392B', website: 'https://www.mrims.edu.in/' },
  { code: 'MRMCW', name: 'Malla Reddy Medical College for Women', type: 'constituent', domain: 'Medical', color: '#D0459B', website: 'https://mrmcw.edu.in/', women: true },
  { code: 'MRIDS', name: 'Malla Reddy Institute of Dental Sciences', type: 'constituent', domain: 'Dental', color: '#2E86C1', website: 'https://mrids.edu.in/' },
  { code: 'MRDCW', name: 'Malla Reddy Dental College for Women', type: 'constituent', domain: 'Dental', color: '#27AE60', website: 'https://mrdcw.edu.in/', women: true },
  { code: 'MRCON', name: 'Malla Reddy College of Nursing', type: 'constituent', domain: 'Nursing', color: '#E74C3C', website: 'https://mrcon.edu.in/' },
  { code: 'MRIPS', name: 'Malla Reddy Institute of Pharmaceutical Sciences', type: 'constituent', domain: 'Pharmacy', color: '#A569BD', website: 'https://www.mrips.edu.in/' },
  { code: 'MRTC', name: 'Malla Reddy Technical Campus', type: 'constituent', domain: 'Engineering & Management', color: '#E5A100', website: 'https://www.mrtc.edu.in/', note: 'formerly Malla Reddy College of Engineering for Women' },
  { code: 'SMST', name: 'School of Medical Sciences & Technology', type: 'school', domain: 'Medical Sciences', color: '#D63AAF', website: 'https://mrvv.edu.in/school-of-medical-sciences-technology/' },
  { code: 'SDST', name: 'School of Dental Sciences & Technology', type: 'school', domain: 'Dental Sciences', color: '#9B59D0', website: 'https://mrvv.edu.in/school-of-dental-sciences-and-technology/' },
  { code: 'SNST', name: 'School of Nursing Sciences & Technology', type: 'school', domain: 'Nursing Sciences', color: '#1F8A70', website: 'https://mrvv.edu.in/school-of-nursing-sciences-technology/' },
  { code: 'SPST', name: 'School of Pharmaceutical Sciences & Technology', type: 'school', domain: 'Pharmaceutical Sciences', color: '#2EA043', website: 'https://mrvv.edu.in/school-of-pharmaceutical-sciences-technology/' },
  { code: 'SAHST', name: 'School of Allied Healthcare Sciences & Technology', type: 'school', domain: 'Allied Healthcare', color: '#C9A400', website: 'https://mrvv.edu.in/school-of-allied-healthcare-sciences-technology/' },
  { code: 'SPHEHT', name: 'School of Public Health, Emerging Healthcare & Technology', type: 'school', domain: 'Public Health', color: '#EE7E1A', website: 'https://mrvv.edu.in/school-of-public-health-emerging-healthcare-technology/' },
  { code: 'SDHST', name: 'School of Digital Health Sciences & Technology', type: 'school', domain: 'Digital Health', color: '#E8505B', website: 'https://mrvv.edu.in/school-of-digital-health-sciences-technology/' },
  { code: 'SEST', name: 'School of Engineering Sciences & Technology', type: 'school', domain: 'Engineering Sciences', color: '#E59866', website: 'https://mrvv.edu.in/' },
];

let seq = 0;
const P = (unit, level, name, intake, years, tuition, misc = 0, miscRule = 'once', extra = {}) => ({ code: `${unit}-${String(++seq).padStart(3, '0')}`, unit, level, name, intake, years, tuition, misc, miscRule, ...extra });
const MED = (unit, list, nri) => list.map(([n, i, t]) => P(unit, 'PG', n, i, 3, t, 100000, 'once', { quota: 'MQ', nri: nri[n] }));

export const PROGRAMMES = [
  // ---- MRIMS
  P('MRIMS', 'UG', 'MBBS', 170, 5.5, 2150000, 50000, 'once', { duration: '4.5 Years + 1 Year Internship', feeYears: 4.5, nri: { intake: 30, tuition: 2150000 } }),
  ...MED('MRIMS', [['MD General Medicine', 18, 5500000], ['MD Pediatrics', 10, 5000000], ['MD Respiratory Medicine', 2, 3500000], ['MD Dermatology', 2, 6500000], ['MD Psychiatry', 2, 2500000], ['MD Anesthesiology', 23, 3000000], ['MD Radio Diagnosis', 10, 6000000], ['MD Emergency Medicine', 3, 3500000], ['MD Pathology', 7, 1100000], ['MD Microbiology', 4, 250000], ['MD Community Medicine', 4, 250000], ['MS General Surgery', 24, 4000000], ['MS Orthopedics', 6, 4000000], ['MS Ophthalmology', 8, 4000000], ['MS ENT', 8, 3000000], ['MS Obstetrics and Gynaecology', 14, 5000000]],
    { 'MD General Medicine': { intake: 6, tuition: 10788000 }, 'MD Pediatrics': { intake: 4, tuition: 9889000 }, 'MD Dermatology': { intake: 4, tuition: 13485000 }, 'MD Radio Diagnosis': { intake: 5, tuition: 13485000 }, 'MS Orthopedics': { intake: 1, tuition: 7641500 }, 'MS Ophthalmology': { intake: 1, tuition: 7641500 }, 'MS Obstetrics and Gynaecology': { intake: 4, tuition: 9889000 } }),
  // ---- MRMCW
  P('MRMCW', 'UG', 'MBBS', 170, 5.5, 2050000, 50000, 'once', { duration: '4.5 Years + 1 Year Internship', feeYears: 4.5, nri: { intake: 30, tuition: 2050000 } }),
  ...MED('MRMCW', [['MD General Medicine', 9, 5500000], ['MD Pediatrics', 6, 5000000], ['MD Respiratory Medicine', 2, 3500000], ['MD Dermatology', 2, 6500000], ['MD Psychiatry', 2, 2500000], ['MD Anesthesiology', 10, 3000000], ['MD Radio Diagnosis', 6, 6000000], ['MD Emergency Medicine', 3, 3500000], ['MD Pathology', 3, 1100000], ['MD Radiation Oncology', 8, 2500000], ['MD Anatomy', 9, 100000], ['MD Pharmacology', 8, 250000], ['MS General Surgery', 12, 4000000], ['MS Orthopedics', 7, 4000000], ['MS Ophthalmology', 5, 4000000], ['MS ENT', 5, 3000000], ['MS Obstetrics and Gynaecology', 10, 5000000]],
    { 'MD General Medicine': { intake: 5, tuition: 10624800 }, 'MD Pediatrics': { intake: 2, tuition: 9739400 }, 'MD Dermatology': { intake: 4, tuition: 13281000 }, 'MD Radio Diagnosis': { intake: 4, tuition: 13281000 }, 'MS General Surgery': { intake: 1, tuition: 7525900 }, 'MS Ophthalmology': { intake: 1, tuition: 7525900 }, 'MS Obstetrics and Gynaecology': { intake: 2, tuition: 9739400 } }),
  P('MRMCW', 'Super-speciality', 'DM Cardiology', 3, 2, 2500000, 100000, 'once'),
  // ---- Dental
  P('MRIDS', 'UG', 'BDS', 85, 5, 400000, 40000, 'once', { duration: '4 Years + 1 Year Internship', feeYears: 4, nri: { intake: 15, tuition: 400000 } }),
  P('MRIDS', 'PG', 'MDS (OMFS / Prosthodontics / Endodontics / Orthodontics)', 8, 3, 1100000, 80000, 'once', { nri: { intake: 2, tuition: 2000000 } }),
  P('MRIDS', 'PG', 'MDS (Periodontics / Pedodontics)', 2, 3, 800000, 80000, 'once'),
  P('MRDCW', 'UG', 'BDS', 85, 5, 375000, 40000, 'once', { duration: '4 Years + 1 Year Internship', feeYears: 4, nri: { intake: 15, tuition: 375000 } }),
  P('MRDCW', 'PG', 'MDS (OMFS / Prosthodontics / Endodontics / Orthodontics)', 11, 3, 1100000, 80000, 'once', { nri: { intake: 1, tuition: 2000000 } }),
  P('MRDCW', 'PG', 'MDS (Periodontics / Pedodontics)', 5, 3, 800000, 80000, 'once'),
  // ---- Nursing, Pharmacy
  P('MRCON', 'UG', 'B.Sc. Nursing', 40, 4, 150000, 0),
  P('MRIPS', 'UG', 'B.Pharm', 100, 4, 150000, 10000, 'yearly'),
  P('MRIPS', 'UG', 'Pharm.D', 30, 6, 250000, 10000, 'yearly', { duration: '5 Years + 1 Year Internship', feeYears: 5 }),
  ...['Pharmaceutics', 'Pharmaceutical Analysis', 'Pharma Quality Assurance', 'Industrial Pharmacy', 'Pharmacology', 'Pharma Practice', 'Regulatory Affairs'].map((s) => P('MRIPS', 'PG', `M.Pharm – ${s}`, 15, 2, 120000, 10000, 'yearly')),
  P('MRIPS', 'PG', 'Pharm.D (Post Baccalaureate)', 10, 3, 120000, 10000, 'yearly'),
  // ---- MRTC
  ...[['B.Tech. Computer Science and Engineering', 720, 250000], ['B.Tech. CSE (Artificial Intelligence and Machine Learning)', 720, 250000], ['B.Tech. CSE (Data Science)', 720, 300000], ['B.Tech. CSE (Artificial Intelligence)', 120, 300000], ['B.Tech. CSE (Artificial Intelligence and Data Science)', 120, 300000], ['B.Tech. CSE (IoT and Cyber Security including Block Chain Technology)', 60, 200000], ['B.Tech. Computer Science and Medical Engineering', 60, 200000], ['B.Tech. Computer Science and Biosciences', 60, 200000], ['B.Tech. Computer Science and Business Systems', 60, 200000], ['B.Tech. CSE (Cyber Security)', 60, 300000], ['B.Tech. Computer Science and Information Technology', 60, 300000], ['B.Tech. Electronics and Communication Engineering', 90, 200000], ['B.Tech. Robotics and Artificial Intelligence', 60, 200000]].map(([n, i, t]) => P('MRTC', 'UG', n, i, 4, t, 0)),
  P('MRTC', 'UG', 'Bachelor of Business Administration (BBA)', 60, 3, 100000, 0),
  P('MRTC', 'UG', 'Bachelor of Computer Applications (BCA)', 60, 3, 100000, 0),
  P('MRTC', 'PG', 'M.Tech. Computer Science and Engineering', 36, 2, 100000, 0),
  P('MRTC', 'PG', 'M.Tech. CSE (Artificial Intelligence and Machine Learning)', 36, 2, 100000, 0),
  P('MRTC', 'PG', 'Master of Business Administration (MBA)', 60, 2, 100000, 0),
  P('MRTC', 'PG', 'Master of Computer Applications (MCA)', 60, 2, 100000, 0),
  // ---- SMST
  P('SMST', 'Integrated', 'Integrated B.Sc. – M.Sc. Clinical Embryology & Assisted Reproductive Technology', 20, 5, 200000, 10000, 'yearly'),
  ...[['B.Sc. Clinical Nutrition and Dietetics'], ['B.Sc. Cosmetology and Dermatology'], ['B.Sc. Forensic Science & Toxicology'], ['B.Sc. Osteopathy'], ['B.Sc. Reproductive Sciences & Clinical Embryology']].map(([n]) => P('SMST', 'UG', n, 20, 4, 125000, 10000, 'yearly')),
  P('SMST', 'UG', 'B.Sc. Molecular Medicine & Stem Cell Technology', 20, 4, 125000, 10000, 'yearly'),
  P('SMST', 'PG', 'M.Sc. Clinical Embryology & ART', 10, 2, 450000, 10000, 'yearly'),
  ...['M.Sc. Clinical Research', 'M.Sc. Clinical Nutrition and Dietetics', 'M.Sc. Forensic Science & Toxicology', 'M.Sc. Human Genetics', 'M.Sc. Medical Microbiology', 'M.Sc. Reproductive Sciences & Clinical Embryology'].map((n) => P('SMST', 'PG', n, 10, 2, 150000, 10000, 'yearly')),
  P('SMST', 'PG', 'M.Sc. Molecular Medicine & Stem Cell Technology', 10, 2, 150000, 10000, 'yearly'),
  P('SMST', 'PG', 'M.Sc. Osteopathy', 10, 2, null, 0),
  // ---- SDST / SPST (website programmes)
  P('SDST', 'UG', 'B.Sc. Dental Technology', 20, 4, null, 0),
  P('SPST', 'UG', 'B.Sc. Digital Pharmaceutical Management', 20, 4, null, 0),
  P('SPST', 'UG', 'B.Sc. Pharma Supply Chain Management', 20, 4, null, 0),
  // ---- SAHST
  ...[['B.Sc. Anaesthesia and Operation Theatre Technology', 160000], ['B.Sc. Cardio Perfusion Technology (Perfusionist)', 160000], ['B.Sc. Cardiovascular Technology (Cath Lab)', 160000], ['B.Sc. Dialysis Therapy Technology', 125000], ['B.Sc. Medical Equipment Technology', 90000], ['B.Sc. Medical Laboratory Technology', 100000], ['B.Sc. Neuroscience Technology', 125000], ['B.Sc. Physician Assistant', 100000], ['B.Sc. Radiation Therapy Technology', 125000], ['B.Sc. Radiology and Imaging Technology', 160000], ['B.Sc. Respiratory / Pulmonology Technology', 150000], ['B.Sc. Emergency Medicine and Critical Care Technology', 125000]].map(([n, t]) => P('SAHST', 'UG', n, 20, 4, t, 10000, 'yearly')),
  P('SAHST', 'UG', 'Bachelor of Optometry (B.Optom.)', 20, 4, null, 0),
  P('SAHST', 'UG', 'Bachelor of Nutrition and Dietetics (Honours)', 20, 4, null, 0),
  P('SAHST', 'UG', 'Bachelor of Occupational Therapy (B.OT)', 20, 4, null, 0),
  P('SAHST', 'UG', 'Bachelor of Physiotherapy (BPT)', 70, 5, 160000, 10000, 'yearly'),
  ...[['M.Sc. Cardiology Technology (ECG, 2D Echo, TMT and Holter)', 200000], ['M.Sc. Cardiovascular Technology (Cath Lab)', 200000], ['M.Sc. Echo Cardiography Technology (2D Echo)', 200000], ['M.Sc. Emergency Medicine and Critical Care Technology', 200000], ['M.Sc. Physician Associates', 200000], ['Master of Physiotherapy (MPT) – Neuro', 200000], ['Master of Physiotherapy (MPT) – Ortho', 200000], ['M.Sc. Medical Lab Technology', 200000]].map(([n, t]) => P('SAHST', 'PG', n, 10, 2, t, 10000, 'yearly')),
  // ---- SPHEHT
  P('SPHEHT', 'UG', 'Bachelor of Public Health (BPH)', 20, 4, 125000, 10000, 'yearly'),
  P('SPHEHT', 'PG', 'Master of Public Health (MPH)', 10, 2, 125000, 10000, 'yearly'),
  P('SPHEHT', 'PG', 'Master of Hospital Administration (MHA)', 10, 2, null, 0),
  ...[['B.Sc. Cardiology Technology Non-Invasive (ECG, 2D Echo, TMT & Holter)', 160000], ['B.Sc. Surgical Laparoscopic Technology', 125000], ['B.Sc. Surgical Assistant', 100000], ['B.Sc. Surgical Robotic Technology', 125000], ['B.Sc. Orthopedic Technology (C-ARM)', 125000]].map(([n, t]) => P('SPHEHT', 'UG', n, 20, 4, t, 10000, 'yearly')),
  P('SPHEHT', 'UG', 'B.Sc. Cosmetic and Aesthetic Skin Care Technology', 20, 4, null, 0),
  // ---- SDHST
  P('SDHST', 'UG', 'B.Sc. Digital Health', 20, 4, 160000, 10000, 'yearly'),
  P('SDHST', 'UG', 'B.Sc. Medical Robotics', 20, 4, 160000, 10000, 'yearly'),
  P('SDHST', 'UG', 'B.Sc. Digital Forensic & Cyber Security', 20, 4, null, 0),
  P('SDHST', 'PG', 'M.Sc. Digital Health', 10, 2, 200000, 10000, 'yearly'),
  // ---- SEST
  P('SEST', 'PG', 'M.Sc. CSE (Cyber Security)', 10, 2, 125000, 10000, 'yearly'),
  P('SEST', 'PG', 'M.Sc. Digital Forensic and Cyber Security', 20, 2, 125000, 10000, 'yearly'),
  // ---- Ph.D. (each School of Eminence in the fee PDF: external part time ₹90,000 · full time ₹60,000 · internal part time ₹65,000 per year, 8 seats each)
  ...['SAHST', 'SDST', 'SDHST', 'SEST', 'SPHEHT', 'SMST'].flatMap((u) => [['External part time', 90000], ['Full time', 60000], ['Internal part time', 65000]].map(([m, t]) => P(u, 'PhD', `Ph.D. (${m})`, 8, 4, t, 0))),
  // ---- Fellowships (listed on each School page)
  ...['SMST', 'SDST', 'SNST', 'SPST', 'SAHST', 'SPHEHT', 'SDHST'].map((u) => P(u, 'Fellowship', 'Fellowship Programmes', null, 1, null, 0)),
];

export const unitByCode = (c) => UNITS.find((u) => u.code === c);
export const progByName = (unit, name) => PROGRAMMES.find((p) => p.unit === unit && p.name === name);

// First-year cost as billed: tuition + misc (misc once in year 1, or every year)
export const firstYearFee = (p) => (p.tuition == null ? null : p.tuition + (p.misc || 0));
