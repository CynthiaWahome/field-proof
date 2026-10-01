<p align="center">
  <picture>
    <!-- The white wordmark on GitHub's dark theme, forest on light. BRAND.md:
         white mark on dark surfaces, forest on white or amber. -->
    <source media="(prefers-color-scheme: dark)" srcset="src/assets/brand/logo-horizontal-dark.svg">
    <img src="src/assets/brand/logo-horizontal.svg" alt="FieldProof" width="340">
  </picture>
</p>

<p align="center"><strong>Trust-as-a-Service for Field Operations</strong></p>

[![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://reactjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![shadcn/ui](https://img.shields.io/badge/shadcn%2Fui-000000?style=for-the-badge&logo=shadcnui&logoColor=white)](https://ui.shadcn.com/)
[![TanStack Query](https://img.shields.io/badge/TanStack_Query-FF4154?style=for-the-badge&logo=react-query&logoColor=white)](https://tanstack.com/query)
[![Recharts](https://img.shields.io/badge/Recharts-22b5bf?style=for-the-badge&logo=recharts&logoColor=white)](https://recharts.org/)
[![Zod](https://img.shields.io/badge/Zod-3068b7?style=for-the-badge&logo=zod&logoColor=white)](https://zod.dev/)
[![Dexie.js](https://img.shields.io/badge/Dexie.js-3b82f6?style=for-the-badge&logo=dexie&logoColor=white)](https://dexie.org/)
[![PWA](https://img.shields.io/badge/PWA-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white)](https://developer.chrome.com/docs/workbox/)
[![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)](https://vitest.dev/)

FieldProof is a high-integrity field-activity monitoring and verification platform designed for industries requiring verifiable physical proof-of-work (e.g., construction, maintenance, logistics, and site inspections). It bridges the "trust gap" between off-site management and on-site labor through **immutable, GPS-verified evidence**.

Unlike traditional Field Service Management (FSM) tools that focus on scheduling and invoicing, FieldProof is an **Audit & Governance** tool. It prioritizes the **validity** of the work over the **billing** of the work.

---

## 🚀 Quick Start

### 1. Install Dependencies
```bash
git clone git@github.com:CynthiaWahome/field-proof.git && cd field-proof
npm install
```

### 2. Environment Setup
```bash
cp .env.example .env
```
> **Action Required:** Open `.env` and fill in your Supabase credentials:
> - `VITE_SUPABASE_PROJECT_ID`: Your unique project identifier.
> - `VITE_SUPABASE_URL`: Your project's API endpoint.
> - `VITE_SUPABASE_ANON_KEY`: Your project's anonymous public key.

### 3. Database Sync (Supabase)
```bash
supabase link --project-ref YOUR_VITE_SUPABASE_PROJECT_ID
supabase db push
```

### 4. Launch
```bash
npm run dev
```

---

## 🛠️ Tech Stack

- **Backend-as-a-Service:** Supabase (Auth, PostgreSQL, Storage, Edge Functions)
- **Frontend & Core:** React 18, TypeScript, Vite
- **UI & Styling:** Tailwind CSS, shadcn/ui, Radix UI, Lucide React, Recharts
- **State & Validation:** TanStack Query v5, React Hook Form, Zod
- **Reporting & Data:** jspdf, xlsx, pptxgenjs, docx
- **Infrastructure & Testing:** Vitest, React Testing Library, Workbox (PWA)

---

## 🛡️ Key Features

### 1. Verification & Integrity
- **Immutable Proof-of-Work:** Mandatory GPS-tagged, time-stamped photo submissions (Before/After) with EXIF integrity checks.
- **Fraud Detection:** Automated flagging for suspicious entries and site-specific GPS-geofencing.
- **Digital Sign-offs:** Integrated signature capture for on-site approvals and verification.

### 2. Financial Management
- **Budgeting & Allocation:** Transparent tracking of project budgets, earnings, and resource allocations.
- **Worker Portfolio:** Empowering field workers with a verifiable digital history of their completed projects and earnings.

### 3. Governance & Reporting
- **Enterprise Hierarchy:** Robust governance flows for Field Workers, Supervisors, Regional Managers, and Administrators.
- **Automated Reporting:** Instant generation of professional audit-ready reports in PDF, PPTX, DOCX, and Excel formats.

### 4. Reliability & Infrastructure
- **Offline-First:** Designed for field use with inconsistent network coverage via background sync and local caching (PWA).
- **Native Readiness:** Architecture optimized for Android deployment via Capacitor for superior camera and GPS stability.

---

## 🧪 Testing
```bash
npm run test
```
