# FuelPulse – Smart Vehicle Fuel & Mileage Tracker
> **Smart Fuel. Smarter Journeys.**

FuelPulse is a modern, responsive, automotive-grade **Progressive Web App (PWA)** built for tracking fuel consumption, vehicle mileage, fuel expenses, trip distances, and maintenance schedules across motorcycles, scooters, cars, and other personal vehicles.

Optimized for Indian users with Indian fuel brands (IOCL, BPCL, HPCL, Shell, Nayara, Reliance, Jio-bp), Indian Rupees (₹), and kilometres (km).

---

## 🚀 Key Features

1. **Progressive Web App (PWA) — Install from Website**
   - Installs directly to iOS and Android home screens or desktop without requiring Google Play Store.
   - Offline service worker caching via Workbox and `vite-plugin-pwa`.
   - Native-app feel with standalone display mode, custom icons, and install prompts.

2. **Full-to-Full Mileage Engine**
   - Uses the industry-standard Full-to-Full refuelling algorithm.
   - Accumulates intermediate partial fills between full-tank events.
   - Calculates overall average mileage, latest mileage, best and worst mileage, cost per kilometre, and monthly trends.
   - Native EV support: tracks energy consumption in **kWh/100 km**.

3. **Multi-Vehicle Garage Management**
   - Manage unlimited vehicles (e.g. Royal Enfield Hunter 350, Honda Activa 6G, Tata Nexon, Hyundai i20).
   - Independent tracking history, odometers, fuel capacities, and photo uploads.
   - 1-click active vehicle switching with contextual data across all views.

4. **Dual-Mode Fuel Entry Form**
   - **Method A (Enter ₹):** Auto-calculates fuel volume from amount and pump price.
   - **Method B (Enter Litres):** Auto-calculates total expense from volume and pump price.
   - Full Tank, Half Tank, Partial Fill, and Custom quantity buttons.
   - Capacity overflow validation with explicit confirmation warning.
   - Fuel receipt image upload support.

5. **Trip Distance & Route Tracking**
   - Start and destination logging with purpose categorization (Personal, Office, Business).
   - Automatic distance calculation (`Ending Odometer - Starting Odometer`).
   - Overlap detection and duplicate trip warnings.

6. **Interactive Analytics & Recharts (8 Visualizations)**
   - Monthly Fuel Expenditure (Bar Chart)
   - Monthly Distance Travelled (Line Chart)
   - Monthly Mileage Performance (Line Chart)
   - Fuel Quantity Purchased per Month (Bar Chart)
   - Fuel Expense Distribution by Vehicle (Pie Chart)
   - Fuel Station Usage Distribution (Pie Chart)
   - Cost Per Kilometre Comparison (Bar Chart)
   - Yearly Fuel Expenditure Comparison (Bar Chart)
   - Switch between **Monthly**, **Quarterly**, and **Yearly** aggregations.

7. **Service & Maintenance Reminder System**
   - Automatic calculation: `Remaining km = Next Service Odo - Current Odo`.
   - Visual status indicators:
     - 🟢 **Green:** Service healthy (> 500 km remaining)
     - 🟡 **Yellow:** Service due soon (0 – 500 km remaining)
     - 🔴 **Red:** Service overdue (< 0 km remaining)
   - Configurable alert threshold in Settings.
   - Workshop bill/invoice photo upload.

8. **Indian Fuel Station Directory**
   - Commonly available Indian fuel brands preloaded (IOCL, BPCL, HPCL, Shell, Nayara, Reliance, Jio-bp).
   - Save favorite petrol bunks for 1-click entry.
   - Average pump price comparison based on recorded fill-ups.

9. **Bank-Statement Style PDF Reports**
   - High-fidelity PDF statements using `jsPDF` and `jspdf-autotable`.
   - Monthly, Yearly, Custom date range, and Consolidated Fleet statements.
   - Complete vehicle profile header, financial summary grid, detailed fuel transaction table, trip log table, and maintenance expense table.

10. **Data Privacy & Security**
    - Scoped under individual user accounts (`users/{uid}/...`).
    - Ready for Firebase Authentication and Firestore Security Rules.

---

## 🛠️ Technology Stack

- **Frontend:** React 18 with Vite
- **Styling:** Tailwind CSS with custom automotive dark navy palette (`#0a0e1a`) and electric blue/neon accents
- **PWA:** `vite-plugin-pwa` + Workbox
- **Backend:** Firebase (Authentication + Cloud Firestore + Cloud Storage)
- **Charts:** Recharts
- **PDF Generation:** jsPDF + jsPDF-AutoTable
- **Date Handling:** Day.js
- **Icons:** Lucide React
- **Notifications:** React Hot Toast

---

## 💻 Local Setup & Development

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Firebase Environment Variables
Create a `.env` file in the root directory:
```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

### 3. Deploy Firestore Security Rules
In your Firebase Console, paste the following rules in **Firestore Database → Rules**:
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

### 4. Run Development Server
```bash
npm run dev
```

### 5. Production Build & Preview
```bash
npm run build
npm run preview
```

### 6. Run PC Desktop Version (Electron)
```powershell
npm run electron
```
Launches FuelPulse as a standalone native Windows desktop application with its embedded local server and offline persistence.

---

## 🌐 Instant Cloud Deployment Options

The `dist/` production folder is already built and ready to deploy for free on any modern host:

### Option A: 1-Click Netlify Drag & Drop (Fastest — 30 seconds)
1. Go to [app.netlify.com/drop](https://app.netlify.com/drop) (login or free signup).
2. Drag and drop the `dist` folder (`C:\Users\ASUS\.gemini\antigravity\scratch\fuelpulse\dist`) directly into your browser window.
3. Netlify will immediately generate a live secure HTTPS URL (e.g. `https://fuelpulse-tracker.netlify.app`).

### Option B: Deploy via Vercel CLI
```powershell
cd C:\Users\ASUS\.gemini\antigravity\scratch\fuelpulse
npx vercel
```
Follow the 3 prompts:
- *Set up and deploy?* **Yes**
- *Which scope?* **[Your Account]**
- *Link to existing project?* **No**
- *Project name?* **fuelpulse**
Your production URL will be live instantly!

### Option C: GitHub Pages / GitHub Actions
Push this repository to GitHub. The included workflow `.github/workflows/build-apk.yml` will automatically build your Android APK on every push!

---

## 📱 Generating an Android APK (.apk)

### Method 1: Instant Cloud Packaging via PWABuilder (No Android Studio required)
1. Deploy your app to Netlify or Vercel (see above).
2. Open [PWABuilder.com](https://www.pwabuilder.com).
3. Paste your live URL and click **Start**.
4. PWABuilder will score the PWA (100% compliant) and give you a **"Package for Android"** button.
5. Download your signed, ready-to-install Android APK file!

### Method 2: GitHub Actions Automated Build
The `.github/workflows/build-apk.yml` file is already in your repository. When you push to GitHub, go to the **Actions** tab to download the compiled `app-debug.apk` artifact directly.

---

## 🎨 Color Palette & Logo Design

### "Stormy Morning" Palette
- **Deep Storm Navy:** `#384959`
- **Slate Steel Blue:** `#6A89A7`
- **Sky Blue Accent:** `#88BDF2`
- **Ice Sky Blue:** `#BDDDFC`
- **Fuel Red Accent:** `#E63946`

### Theme Switching
Toggle between Dark Mode and Light Mode anytime:
- Click the **Sun / Moon** icon in the top navigation bar.
- Or switch under **Settings → Appearance & Theme**.

---

## 📱 Installing the PWA from Website

When accessed in modern web browsers:
- **Android (Chrome / Edge / Firefox):** Tap the **"Install"** button on the bottom prompt, or tap the three dots menu `⋮` → **"Install App"** / **"Add to Home screen"**.
- **iOS (Safari):** Tap the **Share** button at the bottom of Safari → scroll down and tap **"Add to Home Screen"**.
- **Desktop (Chrome / Edge):** Click the install icon in the URL address bar or run `npm run electron`.

---

## 📄 License
MIT License. Built for drivers and fleet managers.
