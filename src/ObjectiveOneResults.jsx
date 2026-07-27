import React, { useState, useEffect, useCallback } from "react";
import {
  ChevronLeft,
  Download,
  Snowflake,
  Grid3x3,
  Radar,
  Layers,
  LayoutDashboard,
  Target,
  Search,
} from "lucide-react";

// =============================================================================
// ObjectiveOneResults — result screen for the Ice Probability Map objective.
// Uses the same "Lunar Command" shell as ObjectiveOnePage (sidebar with
// Dashboard + Objective 01-04, top bar with Telemetry / Map View / Analytics).
// The three top-bar tabs are now functional and switch the main panel:
//   - Telemetry   -> scene statistics (the summary cards)
//   - Map View    -> the rendered Ice Probability Score image
//   - Analytics   -> the per-pixel CSV, parsed and shown as a table
// =============================================================================

const API_BASE = "http://localhost:5050";

const FONTS = `
@import url('https://fonts.googleapis.com/css2?family=Source+Serif+4:ital,wght@0,600;0,700;1,600&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap');
`;

const C = {
  background: "#131313",
  surfaceContainerLowest: "#0e0e0e",
  surfaceContainerLow: "#1c1b1b",
  onSurface: "#e5e2e1",
  onSurfaceVariant: "#d0c5af",
  outline: "#99907c",
  outlineVariant: "#4d4635",
  primary: "#f2ca50",
  onPrimary: "#3c2f00",
  secondary: "#b0cade",
  error: "#ffb4ab",
};

const GLOBAL_CSS = `
  .lc-serif { font-family: 'Source Serif 4', Georgia, serif; }
  .lc-mono { font-family: 'JetBrains Mono', ui-monospace, monospace; }
  .lc-sans { font-family: 'Inter', system-ui, sans-serif; }
  .lc-nav-link { color: ${C.onSurfaceVariant}; transition: color .2s ease, background .2s ease; }
  .lc-nav-link:hover { color: ${C.primary}; background: ${C.surfaceContainerLow}; }
  .lc-tab { transition: color .2s ease, border-color .2s ease; cursor: pointer; background: none; border: none; }
  .lc-back:hover { opacity: 0.7; }
  .lc-back { transition: opacity .2s ease; }
  .lc-ghost-btn { transition: background .2s ease, color .2s ease, transform .15s ease; }
  .lc-ghost-btn:hover:not(:disabled) { background: ${C.primary}; color: ${C.onPrimary}; }
  .lc-ghost-btn:active:not(:disabled) { transform: scale(.98); }
  .lc-data-card { transition: box-shadow .2s ease, border-color .2s ease; }
  .lc-data-card:hover { border-color: rgba(242,202,80,0.4); box-shadow: 0 0 20px rgba(212,175,55,0.15); }
  .lc-table-wrap::-webkit-scrollbar { height: 8px; width: 8px; }
  .lc-table-wrap::-webkit-scrollbar-thumb { background: ${C.outlineVariant}; }
  @keyframes lc-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
`;

const SIDEBAR_NAV = [
  { label: "Dashboard", icon: LayoutDashboard, page: "dashboard" },
  { label: "Objective 01", icon: Target, page: "objective1", active: true },
  { label: "Objective 02", icon: Target, page: "objective2" },
  { label: "Objective 03", icon: Target, page: "objective3" },
  { label: "Objective 04", icon: Target, page: "objective4" },
];

const TABS = [
  { key: "telemetry", label: "TELEMETRY" },
  { key: "map", label: "MAP VIEW" },
  { key: "analytics", label: "ANALYTICS" },
];

// Naive CSV parser — fine for a flat, unquoted per-pixel numeric export.
function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = lines[0].split(",").map((h) => h.trim());
  const rows = lines.slice(1).map((line) => line.split(","));
  return { headers, rows };
}

export default function ObjectiveOneResults({ result, onBack, onNavigate }) {
  const { image_url, csv_url, stats, warnings } = result;
  const [activeTab, setActiveTab] = useState("map");

  const [csvData, setCsvData] = useState(null); // { headers, rows }
  const [csvLoading, setCsvLoading] = useState(false);
  const [csvError, setCsvError] = useState(null);

  const ROW_LIMIT = 500;

  const loadCsv = useCallback(async () => {
    if (csvData || csvLoading) return;
    setCsvLoading(true);
    setCsvError(null);
    try {
      const res = await fetch(`${API_BASE}${csv_url}`);
      if (!res.ok) throw new Error(`Could not load the CSV (status ${res.status}).`);
      const text = await res.text();
      setCsvData(parseCsv(text));
    } catch (err) {
      setCsvError(err.message || "Failed to load the CSV.");
    } finally {
      setCsvLoading(false);
    }
  }, [csv_url, csvData, csvLoading]);

  useEffect(() => {
    if (activeTab === "analytics") loadCsv();
  }, [activeTab, loadCsv]);

  return (
    <div
      className="lc-sans"
      style={{ position: "fixed", inset: 0, background: C.background, color: C.onSurface, overflow: "auto" }}
    >
      <style>{FONTS}{GLOBAL_CSS}</style>

      {/* Top app bar */}
      <header
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          height: 64,
          zIndex: 50,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 32px",
          background: C.background,
          borderBottom: `1px solid ${C.outlineVariant}30`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <button
            onClick={onBack}
            className="lc-back"
            style={{ display: "flex", alignItems: "center", gap: 8, background: "none", border: "none", cursor: "pointer", padding: 0, color: C.onSurfaceVariant }}
          >
            <ChevronLeft size={18} />
          </button>
          <span className="lc-serif" style={{ fontSize: 22, fontWeight: 700, color: C.primary, letterSpacing: "-0.02em" }}>
            LUNAR-ICE-MCTRL
          </span>
          <nav style={{ display: "flex", gap: 24 }}>
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key)}
                className="lc-mono lc-tab"
                style={{
                  fontSize: 12,
                  letterSpacing: "0.1em",
                  padding: "0 0 4px",
                  color: activeTab === t.key ? C.primary : C.onSurfaceVariant,
                  borderBottom: activeTab === t.key ? `2px solid ${C.primary}` : "2px solid transparent",
                }}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
            <Search size={14} color={C.onSurfaceVariant} style={{ position: "absolute", left: 10, pointerEvents: "none" }} />
            <input
              className="lc-mono"
              placeholder="SEARCH COORDINATES..."
              style={{
                background: C.surfaceContainerLow,
                border: "none",
                borderBottom: `1px solid ${C.outlineVariant}`,
                color: C.onSurface,
                padding: "6px 12px 6px 32px",
                fontSize: 12,
                width: 220,
                outline: "none",
              }}
            />
          </div>
        </div>
      </header>

      {/* Side nav */}
      <aside
        style={{
          position: "fixed",
          left: 0,
          top: 64,
          bottom: 0,
          width: 256,
          zIndex: 40,
          display: "flex",
          flexDirection: "column",
          background: C.surfaceContainerLowest,
          borderRight: `1px solid ${C.outlineVariant}30`,
        }}
      >
        <div style={{ padding: 24, borderBottom: `1px solid ${C.outlineVariant}20` }}>
          <h2 className="lc-mono" style={{ fontSize: 12, letterSpacing: "0.1em", color: C.primary, margin: 0 }}>
            MISSION LUNAR-4
          </h2>
          <p className="lc-mono" style={{ fontSize: 10, letterSpacing: "0.15em", color: C.onSurfaceVariant, marginTop: 4 }}>
            ICE PROBABILITY ANALYSIS
          </p>
        </div>

        <nav style={{ flex: 1, padding: "16px 0" }}>
          {SIDEBAR_NAV.map(({ label, icon: Icon, active, page }) => (
            <a
              key={label}
              href="#"
              onClick={(e) => {
                e.preventDefault();
                if (!active && onNavigate) onNavigate(page);
              }}
              className={active ? "" : "lc-nav-link"}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "12px 16px",
                color: active ? C.primary : C.onSurfaceVariant,
                background: active ? "rgba(212,175,55,0.08)" : "transparent",
                borderLeft: active ? `2px solid ${C.primary}` : "2px solid transparent",
                textDecoration: "none",
              }}
            >
              <Icon size={17} />
              <span className="lc-mono" style={{ fontSize: 12, letterSpacing: "0.1em" }}>
                {label}
              </span>
            </a>
          ))}
        </nav>
      </aside>

      {/* Main content */}
      <main style={{ marginLeft: 256, paddingTop: 96, paddingBottom: 48, paddingLeft: 64, paddingRight: 64 }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <div style={{ marginBottom: 32 }}>
            <div className="lc-mono" style={{ fontSize: 12, letterSpacing: "0.1em", color: C.onSurfaceVariant, marginBottom: 8 }}>
              OBJECTIVE 01 · SUBSURFACE ICE DETECTION RESULT
            </div>
            <h1 className="lc-serif" style={{ margin: 0, fontSize: "clamp(2rem, 4vw, 3rem)", fontStyle: "italic", fontWeight: 600 }}>
              Ice Probability Map
            </h1>
          </div>

          {warnings?.length > 0 && (
            <div
              style={{
                marginBottom: 24,
                padding: "12px 16px",
                background: "rgba(242,202,80,0.08)",
                border: `1px solid ${C.primary}60`,
                color: C.primary,
                fontSize: 13,
                lineHeight: 1.6,
              }}
            >
              {warnings.map((w, i) => (
                <div key={i}>{w}</div>
              ))}
            </div>
          )}

          {activeTab === "telemetry" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 20 }}>
              <Stat icon={<Snowflake size={15} color={C.secondary} />} label="High-probability ice pixels" value={stats.pixels_high_probability_ice.toLocaleString()} />
              <Stat icon={<Layers size={15} color={C.primary} />} label="% of scene" value={`${stats.pct_high_probability_ice}%`} highlight />
              <Stat icon={<Radar size={15} color={C.secondary} />} label="DOP mode" value={stats.dop_mode} />
              <Stat icon={<Grid3x3 size={15} color={C.onSurfaceVariant} />} label="Scene shape" value={stats.scene_shape.join(" × ")} />
            </div>
          )}

          {activeTab === "map" && (
            <div
              className="lc-data-card"
              style={{ background: C.surfaceContainerLowest, border: `1px solid ${C.outlineVariant}30`, padding: 12 }}
            >
              <img src={`${API_BASE}${image_url}`} alt="Ice Probability Score map" style={{ width: "100%", display: "block" }} />
            </div>
          )}

          {activeTab === "analytics" && (
            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                <span className="lc-mono" style={{ fontSize: 12, letterSpacing: "0.1em", color: C.primary }}>
                  PER-PIXEL DATA
                </span>
                <a
                  href={`${API_BASE}${csv_url}`}
                  download
                  className="lc-ghost-btn lc-mono"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "8px 16px",
                    border: `1px solid ${C.primary}`,
                    color: C.primary,
                    fontSize: 11,
                    letterSpacing: "0.08em",
                    textDecoration: "none",
                  }}
                >
                  <Download size={14} /> DOWNLOAD FULL CSV
                </a>
              </div>

              {csvLoading && (
                <div style={{ display: "flex", alignItems: "center", gap: 10, color: C.onSurfaceVariant, fontSize: 13 }}>
                  <span
                    style={{
                      width: 14,
                      height: 14,
                      border: `2px solid ${C.outlineVariant}`,
                      borderTopColor: C.primary,
                      borderRadius: "50%",
                      display: "inline-block",
                      animation: "lc-spin 0.8s linear infinite",
                    }}
                  />
                  Loading CSV…
                </div>
              )}

              {csvError && (
                <div style={{ padding: 16, background: "rgba(255,180,171,0.08)", border: `1px solid ${C.error}60`, color: C.error, fontSize: 13 }}>
                  {csvError}
                </div>
              )}

              {csvData && (
                <>
                  <div
                    className="lc-table-wrap"
                    style={{
                      overflow: "auto",
                      maxHeight: 560,
                      border: `1px solid ${C.outlineVariant}30`,
                      background: C.surfaceContainerLowest,
                    }}
                  >
                    <table className="lc-mono" style={{ borderCollapse: "collapse", width: "100%", fontSize: 12 }}>
                      <thead>
                        <tr>
                          {csvData.headers.map((h) => (
                            <th
                              key={h}
                              style={{
                                position: "sticky",
                                top: 0,
                                textAlign: "left",
                                padding: "10px 14px",
                                background: C.surfaceContainerLow,
                                color: C.primary,
                                borderBottom: `1px solid ${C.outlineVariant}30`,
                                whiteSpace: "nowrap",
                              }}
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {csvData.rows.slice(0, ROW_LIMIT).map((row, i) => (
                          <tr key={i} style={{ borderBottom: `1px solid ${C.outlineVariant}15` }}>
                            {row.map((cell, j) => (
                              <td key={j} style={{ padding: "8px 14px", color: C.onSurface, whiteSpace: "nowrap" }}>
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div style={{ marginTop: 10, fontSize: 11.5, color: C.onSurfaceVariant }}>
                    Showing {Math.min(ROW_LIMIT, csvData.rows.length).toLocaleString()} of{" "}
                    {csvData.rows.length.toLocaleString()} rows — download the full CSV above for the complete
                    dataset.
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Stat({ label, value, icon, highlight }) {
  const bg = highlight ? "rgba(242,202,80,0.06)" : "rgba(255,255,255,0.03)";
  const border = highlight ? "rgba(242,202,80,0.3)" : `${C.outlineVariant}30`;
  return (
    <div style={{ background: bg, border: `1px solid ${border}`, padding: "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: C.onSurfaceVariant }}>
        {icon}
        {label}
      </div>
      <div className="lc-serif" style={{ fontSize: 22, marginTop: 8, fontWeight: 600 }}>
        {value}
      </div>
    </div>
  );
}
