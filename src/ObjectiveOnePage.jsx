import React, { useState, useCallback, useRef } from "react";
import {
  ChevronLeft,
  UploadCloud,
  FileStack,
  X,
  ArrowUpRight,
  LayoutDashboard,
  Target,
  Search,
} from "lucide-react";

// =============================================================================
// ObjectiveOnePage — "Ice Probability Map" input screen.
// Reskinned to the "Lunar Command" design system (see DESIGN.md): abyssal-black
// surfaces, Source Serif 4 for headlines, Inter for body copy, JetBrains Mono
// for labels/telemetry, sharp (0px radius) geometry throughout except the
// circular sequence markers. Keeps the mission sidebar shell (Atmospheric /
// Sub-Surface / Thermal / Chemical / Logistics + EXECUTE SCAN + System Status)
// so this screen still lives inside the same app frame as the rest of the
// mission dashboard.
//
// All upload / analyze logic is unchanged from the previous version: it still
// posts DFSAR .tif band(s) to the Flask backend at API_BASE and hands the
// parsed JSON result back to the parent (ObjectiveOneContainer) via onAnalyze.
// =============================================================================

const API_BASE = "http://localhost:5050";

const FONTS = `
@import url('https://fonts.googleapis.com/css2?family=Source+Serif+4:ital,wght@0,600;0,700;1,600&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap');
`;

// Design tokens pulled straight from DESIGN.md ("Lunar Command")
const C = {
  background: "#131313",
  surfaceDim: "#131313",
  surfaceContainerLowest: "#0e0e0e",
  surfaceContainerLow: "#1c1b1b",
  surfaceContainer: "#201f1f",
  surfaceContainerHigh: "#2a2a2a",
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
  @keyframes lc-scan {
    0% { top: 0%; opacity: 0; }
    10% { opacity: 1; }
    90% { opacity: 1; }
    100% { top: 100%; opacity: 0; }
  }
  @keyframes lc-pulse-dot {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.35; }
  }
  @keyframes lc-spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
  .lc-scan-line {
    width: 100%; height: 2px; position: absolute; top: 0; left: 0; z-index: 10;
    background: linear-gradient(to right, transparent, ${C.primary}, transparent);
    animation: lc-scan 4s linear infinite;
  }
  .lc-nav-link {
    color: ${C.onSurfaceVariant};
    transition: color .2s ease, background .2s ease, border-color .2s ease;
  }
  .lc-nav-link:hover { color: ${C.primary}; background: ${C.surfaceContainerLow}; }
  .lc-back:hover { opacity: 0.7; }
  .lc-back { transition: opacity .2s ease; }
  .lc-ghost-btn {
    transition: background .2s ease, color .2s ease, transform .15s ease;
  }
  .lc-ghost-btn:hover:not(:disabled) { background: ${C.primary}; color: ${C.onPrimary}; }
  .lc-ghost-btn:active:not(:disabled) { transform: scale(.98); }
  .lc-drop-zone { transition: border-color .2s ease, background .2s ease; }
  .lc-data-card { transition: box-shadow .2s ease, border-color .2s ease; }
  .lc-data-card:hover { border-color: rgba(242,202,80,0.4); box-shadow: 0 0 20px rgba(212,175,55,0.15); }
  .lc-file-row-remove:hover { color: ${C.primary}; }
`;

const PIPELINE_STEPS = [
  { label: "DFSAR data", detail: "Calibrated quad-pol scattering matrix (HH · HV · VH · VV)" },
  { label: "Campbell eqn. & Stokes parameters", detail: "Circular backscatter, S1–S4" },
  { label: "CPR & DOP", detail: "Circular Polarization Ratio + Degree of Polarization, per pixel" },
  { label: "Gaussian KDE", detail: "Likelihood ratio of ice vs non-ice given (CPR, DOP)" },
  { label: "High-probability ice map", detail: "Ranked, spatially-boosted Ice Probability Score" },
];

const SIDEBAR_NAV = [
  { label: "Dashboard", icon: LayoutDashboard, page: "dashboard" },
  { label: "Objective 01", icon: Target, page: "objective1", active: true },
  { label: "Objective 02", icon: Target, page: "objective2" },
  { label: "Objective 03", icon: Target, page: "objective3" },
  { label: "Objective 04", icon: Target, page: "objective4" },
];

const ACCEPTED = [".tif", ".tiff"];

export default function ObjectiveOnePage({ onBack, onAnalyze, onNavigate }) {
  const [files, setFiles] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState(null);
  const inputRef = useRef(null);

  const isTif = (name) => ACCEPTED.some((ext) => name.toLowerCase().endsWith(ext));

  const addFiles = useCallback((fileList) => {
    const incoming = Array.from(fileList).filter((f) => isTif(f.name));
    if (incoming.length === 0) return;
    setFiles((prev) => {
      const existingNames = new Set(prev.map((f) => f.name));
      const merged = [...prev, ...incoming.filter((f) => !existingNames.has(f.name))];
      return merged;
    });
  }, []);

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
  };

  const removeFile = (name) => {
    setFiles((prev) => prev.filter((f) => f.name !== name));
  };

  const handleAnalyze = async () => {
    if (files.length === 0) return;
    setIsAnalyzing(true);
    setAnalyzeError(null);

    try {
      const formData = new FormData();
      files.forEach((f) => formData.append("files", f));

      const res = await fetch(`${API_BASE}/api/objective1/analyze`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok || data.error) {
        throw new Error(data.error || "Analysis failed on the server.");
      }

      if (onAnalyze) onAnalyze(data);
    } catch (err) {
      setAnalyzeError(
        err.message === "Failed to fetch"
          ? "Could not reach the backend. Is it running on " + API_BASE + "?"
          : err.message
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const canGenerate = files.length > 0 && !isAnalyzing;

  return (
    <div
      className="lc-sans"
      style={{
        position: "fixed",
        inset: 0,
        background: C.background,
        color: C.onSurface,
        overflow: "auto",
      }}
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
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: 0,
              color: C.onSurfaceVariant,
            }}
          >
            <ChevronLeft size={18} />
          </button>
          <span
            className="lc-serif"
            style={{ fontSize: 22, fontWeight: 700, color: C.primary, letterSpacing: "-0.02em" }}
          >
            LUNAR-ICE-MCTRL
          </span>
          <nav style={{ display: "flex", gap: 24 }}>
            <a
              href="#"
              onClick={(e) => e.preventDefault()}
              className="lc-mono"
              style={{
                fontSize: 12,
                letterSpacing: "0.1em",
                color: C.primary,
                borderBottom: `2px solid ${C.primary}`,
                paddingBottom: 4,
              }}
            >
              TELEMETRY
            </a>
            <a
              href="#"
              onClick={(e) => e.preventDefault()}
              className="lc-mono lc-nav-link"
              style={{ fontSize: 12, letterSpacing: "0.1em", paddingBottom: 4 }}
            >
              MAP VIEW
            </a>
            <a
              href="#"
              onClick={(e) => e.preventDefault()}
              className="lc-mono lc-nav-link"
              style={{ fontSize: 12, letterSpacing: "0.1em", paddingBottom: 4 }}
            >
              ANALYTICS
            </a>
          </nav>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
            <Search
              size={14}
              color={C.onSurfaceVariant}
              style={{ position: "absolute", left: 10, pointerEvents: "none" }}
            />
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
          <p
            className="lc-mono"
            style={{ fontSize: 10, letterSpacing: "0.15em", color: C.onSurfaceVariant, marginTop: 4 }}
          >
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

        <div style={{ padding: 24 }}>
          <button
            onClick={handleAnalyze}
            disabled={!canGenerate}
            className="lc-ghost-btn"
            style={{
              width: "100%",
              padding: "12px 20px",
              background: "transparent",
              border: `1px solid ${canGenerate ? C.primary : C.outlineVariant}`,
              color: canGenerate ? C.primary : C.onSurfaceVariant,
              cursor: canGenerate ? "pointer" : "not-allowed",
            }}
          >
            <span className="lc-mono" style={{ fontSize: 12, letterSpacing: "0.1em" }}>
              {isAnalyzing ? "SCANNING…" : "EXECUTE SCAN"}
            </span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main style={{ marginLeft: 256, paddingTop: 96, paddingBottom: 48, paddingLeft: 64, paddingRight: 64 }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          {/* Header section */}
          <div style={{ marginBottom: 48 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: C.primary,
                  display: "inline-block",
                  animation: "lc-pulse-dot 2s ease-in-out infinite",
                }}
              />
              <span className="lc-mono" style={{ fontSize: 12, letterSpacing: "0.1em", color: C.onSurfaceVariant }}>
                CURRENT PHASE: SUB-SURFACE MAPPING
              </span>
            </div>
            <h1 className="lc-serif" style={{ margin: 0, fontSize: "clamp(2rem, 4vw, 3rem)", fontStyle: "italic", fontWeight: 600 }}>
              Ice Probability Map
            </h1>
            <p style={{ marginTop: 16, maxWidth: 560, fontSize: 14.5, lineHeight: 1.7, color: C.onSurfaceVariant }}>
              Upload Chandrayaan-2 DFSAR imagery for the region of interest. We derive the Circular
              Polarization Ratio and Degree of Polarization per pixel, score each against a Gaussian KDE
              ice / non-ice model, and return a spatially-boosted{" "}
              <span style={{ color: C.onSurface }}>Ice Probability Score</span>.
            </p>
          </div>

          {/* Bento grid */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 24 }}>
            {/* Upload zone / visualization panel */}
            <div
              style={{
                gridColumn: "span 8",
                position: "relative",
                minHeight: 500,
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                background: C.surfaceContainerLowest,
                border: `1px solid ${C.outlineVariant}30`,
              }}
            >
              <div className="lc-scan-line" />

              <div
                className="lc-drop-zone"
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => inputRef.current?.click()}
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  textAlign: "center",
                  padding: 32,
                  cursor: "pointer",
                  background: dragActive ? "rgba(242,202,80,0.05)" : "transparent",
                }}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept=".tif,.tiff"
                  multiple
                  onChange={(e) => e.target.files && addFiles(e.target.files)}
                  style={{ display: "none" }}
                />
                <div
                  style={{
                    width: 80,
                    height: 80,
                    marginBottom: 24,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: `1px dashed ${dragActive ? C.primary : C.primary + "80"}`,
                  }}
                >
                  <UploadCloud size={32} color={C.primary} />
                </div>
                <h3 className="lc-serif" style={{ fontSize: 24, fontWeight: 600, margin: 0 }}>
                  DFSAR Imagery Ingest
                </h3>
                <p style={{ color: C.onSurfaceVariant, maxWidth: 420, marginTop: 8, fontSize: 14 }}>
                  Drop polarimetric radar datasets here, or click to browse — .tif / .tiff, one file
                  per polarization band.
                </p>

                {files.length > 0 && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{ marginTop: 28, width: "100%", maxWidth: 480, textAlign: "left" }}
                  >
                    <div
                      className="lc-mono"
                      style={{ fontSize: 10, letterSpacing: "0.15em", color: C.onSurfaceVariant, marginBottom: 10 }}
                    >
                      {files.length} FILE{files.length > 1 ? "S" : ""} SELECTED
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {files.map((f) => (
                        <div
                          key={f.name}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            padding: "8px 12px",
                            background: C.surfaceContainerLow,
                            border: `1px solid ${C.outlineVariant}30`,
                          }}
                        >
                          <FileStack size={14} color={C.secondary} style={{ flexShrink: 0 }} />
                          <span
                            className="lc-mono"
                            style={{
                              fontSize: 12,
                              flex: 1,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {f.name}
                          </span>
                          <span style={{ fontSize: 11, color: C.onSurfaceVariant, flexShrink: 0 }}>
                            {(f.size / (1024 * 1024)).toFixed(1)} MB
                          </span>
                          <button
                            className="lc-file-row-remove"
                            onClick={() => removeFile(f.name)}
                            style={{
                              background: "none",
                              border: "none",
                              color: C.onSurfaceVariant,
                              cursor: "pointer",
                              display: "flex",
                              padding: 2,
                              flexShrink: 0,
                            }}
                            aria-label={`Remove ${f.name}`}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom status bar */}
              <div
                style={{
                  height: 64,
                  background: C.surfaceContainerLow,
                  borderTop: `1px solid ${C.outlineVariant}30`,
                  padding: "0 24px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <span className="lc-mono" style={{ fontSize: 10, color: C.onSurfaceVariant, display: "block" }}>
                    STATUS
                  </span>
                  <span className="lc-mono" style={{ fontSize: 14, color: C.primary }}>
                    {isAnalyzing ? "PROCESSING…" : files.length > 0 ? "READY TO SCAN" : "AWAITING INPUT"}
                  </span>
                </div>
                <button
                  onClick={handleAnalyze}
                  disabled={!canGenerate}
                  className="lc-ghost-btn"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "10px 20px",
                    background: "transparent",
                    border: `1px solid ${canGenerate ? C.primary : C.outlineVariant}`,
                    color: canGenerate ? C.primary : C.onSurfaceVariant,
                    cursor: canGenerate ? "pointer" : "not-allowed",
                  }}
                >
                  {isAnalyzing ? (
                    <span
                      style={{
                        width: 13,
                        height: 13,
                        border: `2px solid ${C.onSurfaceVariant}40`,
                        borderTopColor: C.onSurfaceVariant,
                        borderRadius: "50%",
                        display: "inline-block",
                        animation: "lc-spin 0.8s linear infinite",
                      }}
                    />
                  ) : (
                    <ArrowUpRight size={14} />
                  )}
                  <span className="lc-mono" style={{ fontSize: 11, letterSpacing: "0.08em" }}>
                    GENERATE ICE PROBABILITY MAP
                  </span>
                </button>
              </div>
            </div>

            {/* Active sequence panel */}
            <div
              style={{
                gridColumn: "span 4",
                display: "flex",
                flexDirection: "column",
                gap: 24,
              }}
            >
              <div
                className="lc-data-card"
                style={{
                  background: C.surfaceContainerLowest,
                  border: `1px solid ${C.outlineVariant}30`,
                  padding: 24,
                }}
              >
                <h5 className="lc-mono" style={{ fontSize: 12, letterSpacing: "0.1em", color: C.primary, margin: "0 0 20px" }}>
                  ACTIVE SEQUENCE
                </h5>
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 18 }}>
                  {PIPELINE_STEPS.map((step, i) => (
                    <li key={step.label} style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
                      <div
                        className="lc-mono"
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: "50%",
                          border: `1px solid ${i === PIPELINE_STEPS.length - 1 ? C.primary : C.outlineVariant}`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 10,
                          color: i === PIPELINE_STEPS.length - 1 ? C.primary : C.onSurfaceVariant,
                          flexShrink: 0,
                          boxShadow: i === PIPELINE_STEPS.length - 1 ? "0 0 8px rgba(212,175,55,0.15)" : "none",
                        }}
                      >
                        {String(i + 1).padStart(2, "0")}
                      </div>
                      <div>
                        <div style={{ fontSize: 13.5, color: C.onSurface, fontWeight: 500 }}>{step.label}</div>
                        <div style={{ fontSize: 11.5, color: C.onSurfaceVariant, marginTop: 2, lineHeight: 1.5 }}>
                          {step.detail}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {analyzeError && (
                <div
                  style={{
                    padding: 16,
                    background: "rgba(255,180,171,0.08)",
                    border: `1px solid ${C.error}60`,
                    color: C.error,
                    fontSize: 12.5,
                    lineHeight: 1.6,
                  }}
                >
                  {analyzeError}
                </div>
              )}

              <div
                style={{
                  padding: 20,
                  background: C.surfaceContainerLowest,
                  border: `1px solid ${C.outlineVariant}30`,
                  fontSize: 11.5,
                  lineHeight: 1.7,
                  color: C.onSurfaceVariant,
                }}
              >
                <span className="lc-mono" style={{ color: C.primary, letterSpacing: "0.08em", fontSize: 11 }}>
                  BAND REQUIREMENTS
                </span>
                <p style={{ marginTop: 8, marginBottom: 0 }}>
                  Best results with all four calibrated bands (HH, HV, VH, VV) from the same DFSAR
                  pass. Single-band uploads still run, with reduced CPR/DOP confidence.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
