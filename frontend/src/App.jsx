import React, { useState } from "react";
import DashboardPage from "./pages/DashboardPage.jsx";
import SubmitDataPage from "./pages/SubmitDataPage.jsx";
import RecordsPage from "./pages/RecordsPage.jsx";
import GovernancePage from "./pages/GovernancePage.jsx";

const TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "submit", label: "Submit Data" },
  { id: "records", label: "Records & Overrides" },
  { id: "governance", label: "Audit & Data Quality" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [refreshKey, setRefreshKey] = useState(0);

  function triggerRefresh() {
    setRefreshKey((k) => k + 1);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">CT</div>
          <div>
            <div className="brand-title">CarbonTrack AI</div>
            <div className="brand-sub">GHG Emissions Reporting &amp; Analytics</div>
          </div>
        </div>
        <nav className="nav-tabs" aria-label="Primary navigation">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`nav-tab ${activeTab === tab.id ? "active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="main-content">
        {activeTab === "dashboard" && <DashboardPage refreshKey={refreshKey} />}
        {activeTab === "submit" && <SubmitDataPage onDataChanged={triggerRefresh} />}
        {activeTab === "records" && (
          <RecordsPage refreshKey={refreshKey} onDataChanged={triggerRefresh} />
        )}
        {activeTab === "governance" && <GovernancePage refreshKey={refreshKey} />}
      </main>

      <footer className="footer">
        CarbonTrack AI · GHG Protocol Scope 1, 2 &amp; 3 Reporting Platform · Data sources explicitly separated
      </footer>
    </div>
  );
}
