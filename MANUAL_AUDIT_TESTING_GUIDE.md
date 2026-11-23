# AHMS (Ayurvedic Hospital Management System) — Manual Testing & Audit Guide

**Document Status:** Ready for Manual End-to-End Testing  
**Database State:** Clean (Dummy clinical test records wiped; 35 Real Doctors & Staff preserved)  
**Hospital Instance:** Maitri Ayurveda Hospital  
**Frontend URL:** [http://localhost:5173](http://localhost:5173)  
**Backend API:** [http://localhost:8080](http://localhost:8080)

---

## 1. Database Cleanup Verification

All dummy and auto-generated QA testing records have been safely cleared while keeping **100% of real doctors, staff accounts, departments, wards, beds, and masters intact**.

| Module / Relation | Status Before | Status Now | Note |
|---|:---:|:---:|---|
| **Patients** | 112 | **0** | Clean slate for real patient registration |
| **Appointments** | 85 | **0** | Clean calendar & OPD queue |
| **Encounters / Consultations** | 55 | **0** | Ready for fresh doctor entries |
| **Prescriptions & Rx Items** | 30 | **0** | Ready for fresh e-prescriptions |
| **Bills & Payments** | 53 | **0** | Billing ledger & financial daybook reset |
| **Admissions (IPD)** | 36 | **0** | All ward beds reset to `AVAILABLE` |
| **Treatment Plans & Sessions** | 21 | **0** | Clean Panchakarma pipeline |
| **Investigation / Lab Orders** | 42 | **0** | Ready for manual pathology tests |
| **Diet Plans & Meal Orders** | 10 | **0** | Ready for fresh diet scheduling |
| **Dummy Test Medicines** | 50 | **0** | Test items with timestamp suffixes cleared |
| **Real Doctors** | 35 | **35 (PRESERVED)** | **All 35 real doctors intact** |
| **Staff & User Accounts** | 87 | **87 (PRESERVED)** | **All real staff logins intact** |
| **Sequence Counters** | Active | **Reset** | UHID & Bills start fresh from `000001` |

> [!NOTE]
> A full database snapshot backup was taken before cleanup and is safely stored at:  
> `ahms-backend-complete/ahms-backend/backup/backup_before_demo_cleanup.sql` (2.48 MB).

---

## 2. Vite WebSocket `ECONNRESET` Explanation

If you see:
```text
[vite] ws proxy error: Error: read ECONNRESET
```
This is a standard informational log from Vite's proxy. It happens whenever the backend container restarts or closes an idle WebSocket connection. Vite automatically reconnects as soon as the backend is responsive. The system is currently fully healthy and connected.

---

## 3. Master Access Credentials for Manual Testing

Every role can be logged in directly at: **[http://localhost:5173/admin/login](http://localhost:5173/admin/login)**  
*(On development mode, you can also use the convenient 1-click role buttons on the login page!)*

### Primary Testing Accounts:
| Role | Email / Username | Password | Default Landing Page |
|---|---|---|---|
| **Super Admin** | `admin@ahms.local` | `ChangeMe123!` | `/admin/super-admin/dashboard` |
| **Hospital Admin** | `hadmin.demo@ahms.local` | `Demo@12345` | `/admin/hospital-admin/dashboard` |
| **Receptionist** | `demo.reception@ahms.local` *(or `kamini.sahu@maitriayurveda.in`)* | `Demo@12345` | `/admin/receptionist/dashboard` |
| **Doctor (OPD)** | `doctor.demo@ahms.local` *(or `hiraman.banjare@maitriayurveda.in`)* | `Demo@12345` | `/admin/doctor/dashboard` |
| **Panchakarma Doctor**| `pkdoctor.demo@ahms.local` | `Demo@12345` | `/admin/treatment-plans` |
| **Therapist** | `therapist.demo@ahms.local` | `Demo@12345` | `/admin/treatment-plans` |
| **Pharmacist** | `pharmacist.demo@ahms.local` *(or `thalesh.kumar@maitriayurveda.in`)* | `Demo@12345` | `/admin/pharmacy/dashboard` |
| **Billing / Accounts**| `billing.demo@ahms.local` *(or `bhoj.sahu@maitriayurveda.in`)* | `Demo@12345` | `/admin/billing/dashboard` |
| **Nurse** | `nurse.demo@ahms.local` *(or `meenakshi.sahu@maitriayurveda.in`)* | `Demo@12345` | `/admin/nurse/dashboard` |
| **Ward Staff** | `wardstaff.demo@ahms.local` *(or `devendra.kumar@maitriayurveda.in`)* | `Demo@12345` | `/admin/wards` |
| **Lab Technician** | `lab.demo@ahms.local` *(or `deepika.thakur@maitriayurveda.in`)* | `Demo@12345` | `/admin/lab/dashboard` |
| **Diet / Kitchen** | `diet.demo@ahms.local` | `Demo@12345` | `/admin/kitchen/dashboard` |

### Real Doctors Master (All set to `Demo@12345`):
- **Dr. Hiraman Das Banjare** (`hiraman.banjare@maitriayurveda.in`) — Principal / MS — Kayachikitsa
- **Dr. Darshna Bharati** (`darshna.bharati@maitriayurveda.in`) — Specialist — Swasthavritta & Yoga
- **Dr. Diksha Singh** (`diksha.singh@maitriayurveda.in`) — Specialist — Prasuti & Stri Roga
- **Dr. Manju Jangde** (`manju.jangde@maitriayurveda.in`) — Specialist — Agad Tantra
- **Dr. Rashmi Chhaturvedi** (`rashmi.chhaturvedi@maitriayurveda.in`) — Specialist — Kayachikitsa
- **Dr. Ravindra Prasad Gupta** (`ravindra.gupta@maitriayurveda.in`) — Specialist — Shalya Tantra
- **Dr. Shilpa Shetty** (`shilpa.shetty@maitriayurveda.in`) — Specialist
- **Dr. Vinod Kumar Nishad** (`vinod.nishad@maitriayurveda.in`) — Specialist
- **Dr. Damini Gayakwad** (`damini.gayakwad@maitriayurveda.in`) — Specialist
- **Dr. Deepesh Chandraul** (`deepesh.chandraul@maitriayurveda.in`) — Specialist
- **Dr. Neelofar Haque** (`neelofar.haque@maitriayurveda.in`) — Specialist
- **Dr. Ravindra Singh Patil** (`ravindra.patil@maitriayurveda.in`) — Specialist
- **Dr. Tridevdhar** (`tridevdhar@maitriayurveda.in`) — Specialist

*(And 22 additional verified faculty and visiting doctors)*

---

## 4. End-to-End Hospital Manual Testing Checklist

Follow this workflow to test the hospital operations from start to finish:

### Phase 1: Reception & Registration
- [ ] **Login as Receptionist** (`demo.reception@ahms.local` / `Demo@12345`)
- [ ] Go to **Patients** -> Click **+ Register Patient**
- [ ] Enter a manual test patient (Name, Mobile, Age, Gender, Address)
- [ ] Verify UHID generation (should start with `MCAH-2026-000001`)
- [ ] Book an **OPD Appointment** with Dr. Hiraman Das Banjare or Dr. Darshna Bharati
- [ ] Verify that appointment shows in **Today's Queue** with token number

### Phase 2: Doctor OPD Consultation & Prescription
- [ ] **Login as Doctor** (`hiraman.banjare@maitriayurveda.in` / `Demo@12345`)
- [ ] Navigate to **Doctor Dashboard** -> **Queue Management**
- [ ] Call the patient from queue -> Click **Start Consultation**
- [ ] Fill in **Ayurvedic Vitals** (Nadi, Mutra, Mala, Jihva, Shabda, Sparsha, Drik, Akriti)
- [ ] Add **Diagnosis** (e.g., Amavata / Sandhigata Vata)
- [ ] Add **Prescription Medicines** and dosage
- [ ] Click **Save & Complete Consultation**
- [ ] Verify prescription status is set to `PRESCRIBED` or `VERIFIED`

### Phase 3: Pharmacy Stock & Dispensing
- [ ] **Login as Pharmacist** (`thalesh.kumar@maitriayurveda.in` / `Demo@12345`)
- [ ] Go to **Pharmacy** -> **Inventory** -> Click **+ Add Medicine** (e.g. Ashwagandha Churna)
- [ ] Click **+ Add Stock** to record an opening batch with batch number & expiry
- [ ] Go to **Dispensing Queue** (`/admin/pharmacy?tab=dispensing`)
- [ ] View the patient's prescription -> Click **Dispense**
- [ ] Verify batch deduction and FEFO allocation

### Phase 4: Billing & Cashier
- [ ] **Login as Billing / Accounts** (`bhoj.sahu@maitriayurveda.in` / `Demo@12345`)
- [ ] Go to **Billing** -> Find the pending invoice for consultation/pharmacy
- [ ] Collect payment (Cash or UPI) -> Click **Add Payment**
- [ ] Verify receipt generation, invoice status updates to `PAID`, and print preview works

### Phase 5: Panchakarma Treatment
- [ ] **Login as Panchakarma Doctor** (`pkdoctor.demo@ahms.local` / `Demo@12345`)
- [ ] Go to **Panchakarma** -> Click **+ New Treatment Plan**
- [ ] Select patient and prescribe procedures (e.g. Abhyanga + Shirodhara, 7 sessions)
- [ ] Assign Therapist (`therapist.demo@ahms.local`)
- [ ] Mark session 1 as **Completed** with therapist observations

### Phase 6: IPD Admission & Ward Management
- [ ] **Login as Hospital Admin or Receptionist**
- [ ] Go to **Admissions** -> Click **+ Admit Patient**
- [ ] Select patient, admitting doctor, and assign an available Bed in General/Special Ward
- [ ] **Login as Nurse** (`meenakshi.sahu@maitriayurveda.in` / `Demo@12345`)
- [ ] View IPD Medication Administration Record (MAR)
- [ ] Record vital signs and nurse shift notes
- [ ] Discharge patient when ready and verify bed returns to `AVAILABLE`

### Phase 7: Kitchen & Diet Management
- [ ] **Login as Diet / Kitchen** (`diet.demo@ahms.local` / `Demo@12345`)
- [ ] Open **Kitchen Dashboard**
- [ ] Review active inpatient diet orders (e.g. Laghu Pathya / Kitchari)
- [ ] Mark meal status as **Prepared** and **Delivered**

### Phase 8: Reports & Audit Logs
- [ ] **Login as Super Admin** (`admin@ahms.local` / `ChangeMe123!`)
- [ ] Check **Reports** (Daily Collections, OPD Footfall, IPD Census, Pharmacy Consumption)
- [ ] Check **Audit Logs** to verify that staff actions are immutably logged with user, IP, and timestamp
- [ ] Check **Page Management** to confirm toggling visibility of public modules works as expected

---

## 5. Audit Sign-Off Form

| Verification Area | Tester Name | Date | Status (PASS / FAIL) | Remarks |
|---|---|---|:---:|---|
| Patient Registration & UHID Format | | | [ ] | |
| OPD Queue & Token Calling | | | [ ] | |
| Doctor Consultation & Prakriti | | | [ ] | |
| E-Prescription & Printout | | | [ ] | |
| Pharmacy Inventory & Batch Expiry | | | [ ] | |
| Billing, Payments & GST Receipts | | | [ ] | |
| Panchakarma Plan & Therapist Sessions | | | [ ] | |
| IPD Admission, Bed Tracking & MAR | | | [ ] | |
| Lab Investigation & Report Entry | | | [ ] | |
| Kitchen Meal Planning | | | [ ] | |
| Role-Based Access Control (RBAC) | | | [ ] | |
| Mobile & Tablet Responsiveness | | | [ ] | |
