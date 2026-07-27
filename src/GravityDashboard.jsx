import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import gsap from 'gsap';
import {
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ComposedChart, Area, Bar
} from "recharts";
import {
  Radar as RadarIcon, MapPin, Route, Layers, Download, Play,
  ChevronRight, Circle, Activity, Snowflake, Rocket, CheckCircle2,
  Clock, CircleDashed, Home, FileText, ArrowRight, Sun, Moon as MoonIcon, Copy,
  X, Gauge, Battery, Signal, Compass, Target, Globe, FileUp, Database
} from "lucide-react";
import ObjectiveOneContainer from "./ObjectiveOneContainer";

// =============================================================================
// GOLDEN THEME
// =============================================================================

const NAV = [
  { id: "overview", label: "Mission Overview", obj: "00", icon: Home },
  { id: "ice", label: "Ice Detection", obj: "01", icon: Layers },
  { id: "site", label: "Landing Sites", obj: "02", icon: MapPin },
  { id: "path", label: "Rover Traverse", obj: "03", icon: Route },
  { id: "volume", label: "Ice Volume", obj: "04", icon: Snowflake },
  { id: "isru", label: "ISRU Yield", obj: "05", icon: Rocket },
  { id: "report", label: "Final Report", obj: "06", icon: FileText },
];

// =============================================================================
// DATA LOADER UTILITIES
// =============================================================================

const DataLoader = {
  loadGeoTIFF: async (filePath) => {
    return '/api/geotiff/' + encodeURIComponent(filePath);
  },

  loadGeoJSON: async (filePath) => {
    const mockGeoJSON = {
      type: "FeatureCollection",
      features: [
        { type: "Feature", properties: { id: "S1", name: "de Gerlache-TL", score: 0.91, rank: 1 }, geometry: { type: "Point", coordinates: [15.1, -88.5] } },
        { type: "Feature", properties: { id: "S2", name: "Shackleton-L", score: 0.88, rank: 2 }, geometry: { type: "Point", coordinates: [-12.4, -89.7] } },
        { type: "Feature", properties: { id: "S3", name: "Haworth H1", score: 0.84, rank: 3 }, geometry: { type: "Point", coordinates: [4.2, -87.4] } },
        { type: "Feature", properties: { id: "S4", name: "Shoemaker S1", score: 0.81, rank: 4 }, geometry: { type: "Point", coordinates: [44.6, -88.1] } },
        { type: "Feature", properties: { id: "S5", name: "Faustini F1", score: 0.79, rank: 5 }, geometry: { type: "Point", coordinates: [77.0, -87.2] } }
      ]
    };
    return mockGeoJSON;
  },

  loadJSON: async (filePath) => {
    const mockData = {
      'ice_stats.json': { mean_ips: 0.62, ice_pixel_count: 12480, area_m2: 3120000, threshold: 0.7, max_ips: 0.94, min_ips: 0.12 },
      'landing_best.json': {
        site_name: "de Gerlache-TL", lat: -88.5, lon: 15.1, score: 0.91,
        justification: "Highest ice proximity, low slope (4.2°), good illumination (38%), minimal rock hazards",
        criteria_scores: { distance_to_ice: 0.95, rock_distribution: 0.60, slope: 0.90, illumination: 0.88, max_temperature: 0.70 }
      },
      'ice_volume.json': {
        conservative: { volume_m3: 41200, mass_kt: 37.8, depth_m: 2, porosity: 0.45 },
        nominal: { volume_m3: 96500, mass_kt: 88.5, depth_m: 5, porosity: 0.40 },
        optimistic: { volume_m3: 118400, mass_kt: 108.6, depth_m: 5, porosity: 0.35 },
        uncertainty_percent: 14.2, ensemble_std: 0.08
      },
      'isru_yield.json': {
        water_kg: 88500, oxygen_kg: 78600, lh2_kg: 9800,
        extraction_efficiency: 0.85, electrolysis_efficiency: 0.90
      }
    };
    return mockData[filePath] || null;
  },

  loadCSV: async (filePath) => {
    return Array.from({ length: 20 }, (_, i) => ({
      time: i, x: 100 + i * 15 + Math.sin(i * 0.5) * 5, y: 200 + i * 8 + Math.cos(i * 0.3) * 10,
      battery: Math.max(8, 92 - i * 3.6 + (i > 14 ? -6 : 0)),
      illumination: 35 + 20 * Math.sin(i * 0.2) + 10 * Math.cos(i * 0.15),
      slip_risk: Math.min(0.9, 0.05 + i * 0.03 + (i > 15 ? 0.2 : 0)),
      phase: i < 12 ? 1 : 2, elevation: 200 - i * 5 + Math.sin(i * 0.4) * 3
    }));
  }
};

// =============================================================================
// 3D MOON COMPONENT - WITH WORKING LIGHTING
// =============================================================================

function Moon3D({ sites, onPositionChange, illuminationMode = "sunlit" }) {
  const containerRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const controlsRef = useRef(null);
  const moonRef = useRef(null);
  const lightsRef = useRef({});
  const raycasterRef = useRef(new THREE.Raycaster());
  const mouseRef = useRef(new THREE.Vector2());

  // Initialize Three.js scene
  useEffect(() => {
    if (!containerRef.current) return;

    const container = containerRef.current;
    const width = container.clientWidth;
    const height = container.clientHeight;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 1000);
    camera.position.set(0, 0.3, 3.8);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.4;
    controls.minDistance = 1.8;
    controls.maxDistance = 6;
    controls.target.set(0, 0, 0);
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.3;
    controlsRef.current = controls;

    // Create lights
    const ambientLight = new THREE.AmbientLight(0x404060, 0.5);
    scene.add(ambientLight);
    
    const mainLight = new THREE.DirectionalLight(0xffeedd, 2.5);
    mainLight.position.set(5, 5, 5);
    mainLight.castShadow = true;
    scene.add(mainLight);

    const fillLight = new THREE.DirectionalLight(0x6080cc, 0.3);
    fillLight.position.set(-3, 0, -3);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x88bbff, 0.15);
    rimLight.position.set(0, -2, -4);
    scene.add(rimLight);

    lightsRef.current = { ambientLight, mainLight, fillLight, rimLight };

    // Stars
    const starsGeometry = new THREE.BufferGeometry();
    const starsCount = 2000;
    const starPositions = new Float32Array(starsCount * 3);
    for (let i = 0; i < starsCount * 3; i++) {
      starPositions[i] = (Math.random() - 0.5) * 200;
    }
    starsGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starsMaterial = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.1,
      transparent: true,
      opacity: 0.8,
    });
    const stars = new THREE.Points(starsGeometry, starsMaterial);
    scene.add(stars);

    // Create Moon
    const geometry = new THREE.SphereGeometry(1.5, 64, 64);
    const textureLoader = new THREE.TextureLoader();
    const moonTexture = textureLoader.load('https://threejs.org/examples/textures/planets/moon_1024.jpg');
    const material = new THREE.MeshStandardMaterial({
      map: moonTexture,
      roughness: 0.7,
      metalness: 0.05,
      emissive: new THREE.Color(0x222244),
      emissiveIntensity: 0.05,
    });
    const moon = new THREE.Mesh(geometry, material);
    moon.castShadow = true;
    moon.receiveShadow = true;
    scene.add(moon);
    moonRef.current = moon;

    // Create markers for sites
    sites.forEach((site) => {
      const lat = site.lat * Math.PI / 180;
      const lon = site.lon * Math.PI / 180;
      const radius = 1.52;
      const x = radius * Math.cos(lat) * Math.cos(lon);
      const y = radius * Math.sin(lat);
      const z = radius * Math.cos(lat) * Math.sin(lon);

      const group = new THREE.Group();
      group.position.set(x, y, z);
      const direction = new THREE.Vector3(x, y, z).normalize();
      group.lookAt(direction);

      const isRecommended = site.id === "S1";
      const color = isRecommended ? 0xD7A75C : 0xF6B83D;

      const ringGeometry = new THREE.RingGeometry(0.04, 0.06, 24);
      const ringMaterial = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeometry, ringMaterial);
      group.add(ring);

      const dotGeometry = new THREE.SphereGeometry(0.03, 12, 12);
      const dotMaterial = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 1,
      });
      const dot = new THREE.Mesh(dotGeometry, dotMaterial);
      group.add(dot);

      scene.add(group);
    });

    let animationId;
    const animate = () => {
      animationId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      if (animationId) cancelAnimationFrame(animationId);
      if (renderer.domElement && renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [sites]);

  // Update lighting when illumination mode changes
  useEffect(() => {
    const lights = lightsRef.current;
    if (!lights.mainLight) return;

    const { mainLight, ambientLight, fillLight, rimLight } = lights;

    switch(illuminationMode) {
      case "sunlit":
        // Bright, warm sunlight from top-right
        mainLight.position.set(5, 5, 5);
        mainLight.intensity = 2.5;
        mainLight.color.setHex(0xffeedd);
        ambientLight.intensity = 0.5;
        ambientLight.color.setHex(0x404060);
        fillLight.intensity = 0.3;
        fillLight.position.set(-3, 0, -3);
        rimLight.intensity = 0.15;
        rimLight.color.setHex(0x88bbff);
        break;
        
      case "grazing":
        // Low-angle light from the side - creates dramatic shadows
        mainLight.position.set(8, 0.3, 2);
        mainLight.intensity = 2.0;
        mainLight.color.setHex(0xff8844);
        ambientLight.intensity = 0.3;
        ambientLight.color.setHex(0x303050);
        fillLight.intensity = 0.15;
        fillLight.position.set(-2, -1, -4);
        rimLight.intensity = 0.1;
        rimLight.color.setHex(0x88bbff);
        break;
        
      case "shadow":
        // Dark, cold light - PSR shadow simulation
        mainLight.position.set(-3, -0.5, -6);
        mainLight.intensity = 0.6;
        mainLight.color.setHex(0x4466aa);
        ambientLight.intensity = 0.15;
        ambientLight.color.setHex(0x1a1a3a);
        fillLight.intensity = 0.05;
        fillLight.position.set(-5, -2, -3);
        rimLight.intensity = 0.3;
        rimLight.color.setHex(0x4466aa);
        break;
        
      default:
        break;
    }

    // Force update by setting position again
    mainLight.position.needsUpdate = true;
    mainLight.color.needsUpdate = true;
    ambientLight.color.needsUpdate = true;
    fillLight.color.needsUpdate = true;
    rimLight.color.needsUpdate = true;

  }, [illuminationMode]);

  const handleClick = useCallback((event) => {
    if (!containerRef.current || !cameraRef.current || !sceneRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycasterRef.current.setFromCamera(mouseRef.current, cameraRef.current);
    
    if (moonRef.current) {
      const intersects = raycasterRef.current.intersectObject(moonRef.current);
      if (intersects.length > 0) {
        const point = intersects[0].point;
        const lat = Math.asin(Math.max(-1, Math.min(1, point.y / 1.5))) * 180 / Math.PI;
        const lon = Math.atan2(point.z, point.x) * 180 / Math.PI;
        if (onPositionChange) onPositionChange({ lat, lon });
      }
    }
  }, [onPositionChange]);

  useEffect(() => {
    const container = containerRef.current;
    if (container) {
      container.addEventListener('click', handleClick);
      return () => container.removeEventListener('click', handleClick);
    }
  }, [handleClick]);

  useEffect(() => {
    const handleResize = () => {
      if (containerRef.current && cameraRef.current && rendererRef.current) {
        const width = containerRef.current.clientWidth;
        const height = containerRef.current.clientHeight;
        cameraRef.current.aspect = width / height;
        cameraRef.current.updateProjectionMatrix();
        rendererRef.current.setSize(width, height);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div 
      ref={containerRef} 
      style={{ 
        width: '100%', 
        height: '100%', 
        position: 'relative',
        cursor: 'crosshair',
        background: 'radial-gradient(circle at center, #0B1629, #060A12)',
        borderRadius: '12px',
        overflow: 'hidden',
      }}
    >
      {/* Current illumination mode indicator */}
      <div style={{
        position: 'absolute',
        top: '12px',
        right: '12px',
        background: 'rgba(11, 16, 24, 0.85)',
        padding: '4px 10px',
        borderRadius: '4px',
        border: '1px solid rgba(215, 167, 92, 0.15)',
        fontSize: '9px',
        color: '#D7A75C',
        fontFamily: 'monospace',
        pointerEvents: 'none',
        zIndex: 10,
      }}>
        {illuminationMode === "sunlit" && "☀️ SUNLIT"}
        {illuminationMode === "grazing" && "🌅 GRAZING"}
        {illuminationMode === "shadow" && "🌑 PSR SHADOW"}
      </div>

      <div style={{
        position: 'absolute',
        bottom: '16px',
        left: '50%',
        transform: 'translateX(-50%)',
        background: 'rgba(11, 16, 24, 0.85)',
        padding: '6px 14px',
        borderRadius: '6px',
        border: '1px solid rgba(215, 167, 92, 0.2)',
        fontSize: '10px',
        color: '#D7A75C',
        fontFamily: 'monospace',
        pointerEvents: 'none',
        zIndex: 10,
      }}>
        <span>🖱 Click on moon for coordinates</span>
      </div>
    </div>
  );
}

// =============================================================================
// DASHBOARD COMPONENTS
// =============================================================================

function StatusBadge() {
  return (
    <div style={{
      display: "flex",
      alignItems: "center",
      gap: "8px",
      borderRadius: "4px",
      border: "1px solid rgba(215, 167, 92, 0.2)",
      background: "rgba(215, 167, 92, 0.05)",
      padding: "4px 12px",
    }}>
      <span style={{ position: "relative", display: "flex", height: "6px", width: "6px" }}>
        <span style={{
          position: "absolute",
          display: "inline-flex",
          height: "100%",
          width: "100%",
          borderRadius: "50%",
          background: "#D7A75C",
          opacity: 0.6,
          animation: "ping 1.5s ease-in-out infinite",
        }} />
        <span style={{
          position: "relative",
          display: "inline-flex",
          height: "6px",
          width: "6px",
          borderRadius: "50%",
          background: "#D7A75C",
        }} />
      </span>
      <span style={{ fontFamily: "monospace", fontSize: "9px", letterSpacing: "0.05em", color: "#D7A75C" }}>LIVE</span>
    </div>
  );
}

function MissionClock() {
  const [t, setT] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setT(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <span style={{ fontFamily: "monospace", fontSize: "11px", color: "#C7CCD9" }}>
      {t.toISOString().slice(11, 19)} UTC
    </span>
  );
}

// ILLUMINATION MODES
const ILLUM_MODES = [
  { id: "sunlit", label: "SUNLIT", icon: Sun, desc: "☀️ High sun angle, warm light" },
  { id: "grazing", label: "GRAZING", icon: Sun, desc: "🌅 Low-angle, dramatic shadows" },
  { id: "shadow", label: "PSR SHADOW", icon: MoonIcon, desc: "🌑 Permanent shadow region" },
];

function IlluminationToggle({ mode, setMode }) {
  return (
    <div style={{
      display: "flex",
      alignItems: "center",
      gap: "2px",
      borderRadius: "4px",
      border: "1px solid rgba(215, 167, 92, 0.1)",
      background: "rgba(6, 10, 18, 0.6)",
      padding: "2px",
    }}>
      {ILLUM_MODES.map((m) => {
        const Icon = m.icon;
        const active = mode === m.id;
        return (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            title={m.desc}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "4px",
              borderRadius: "3px",
              padding: "4px 10px",
              fontFamily: "monospace",
              fontSize: "9px",
              letterSpacing: "0.05em",
              border: "none",
              cursor: "pointer",
              background: active ? "rgba(215, 167, 92, 0.15)" : "transparent",
              color: active ? "#D7A75C" : "#7C879C",
              transition: "all 0.3s ease",
            }}
          >
            <Icon size={10} /> {m.label}
          </button>
        );
      })}
    </div>
  );
}

function SectionEyebrow({ obj, title }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "20px" }}>
      <span style={{ fontFamily: "monospace", fontSize: "11px", color: "#D7A75C", letterSpacing: "0.05em" }}>OBJ.{obj}</span>
      <span style={{ width: "24px", height: "1px", background: "rgba(215, 167, 92, 0.2)" }} />
      <h2 style={{ fontSize: "20px", fontWeight: 600, letterSpacing: "-0.02em", color: "#EDEFF4", margin: 0 }}>{title}</h2>
    </div>
  );
}

// =============================================================================
// VIEW: Landing Sites
// =============================================================================

function LandingSitesView() {
  const [sites, setSites] = useState([]);
  const [bestSite, setBestSite] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const geojson = await DataLoader.loadGeoJSON('landing_sites.geojson');
        setSites(geojson.features || []);
        const best = await DataLoader.loadJSON('landing_best.json');
        setBestSite(best);
      } catch (error) {
        console.error('Error loading landing sites data:', error);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '400px' }}>
        <div style={{ color: '#D7A75C', fontFamily: 'monospace' }}>Loading Landing Sites Data...</div>
      </div>
    );
  }

  return (
    <div>
      <SectionEyebrow obj="02" title="Feasible Landing Sites" />
      <p style={{ maxWidth: "600px", marginBottom: "20px", fontSize: "14px", lineHeight: 1.7, color: "#C7CCD9" }}>
        Ranked candidate sites from Entropy-weighted Fuzzy Cognitive Map (FCM) across five criteria.
      </p>

      {bestSite && (
        <div style={{ 
          borderRadius: "8px", 
          border: "2px solid rgba(215, 167, 92, 0.3)", 
          background: "rgba(215, 167, 92, 0.05)", 
          padding: "16px", 
          marginBottom: "20px" 
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
            <Target size={20} color="#D7A75C" />
            <span style={{ fontSize: "16px", fontWeight: 600, color: "#D7A75C" }}>Recommended Landing Site</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <div>
              <div style={{ fontSize: "20px", fontWeight: 600, color: "#EDEFF4" }}>{bestSite.site_name}</div>
              <div style={{ fontFamily: "monospace", fontSize: "13px", color: "#C7CCD9" }}>
                {bestSite.lat}°S · {bestSite.lon}°E
              </div>
              <div style={{ marginTop: "4px", fontFamily: "monospace", fontSize: "14px", color: "#D7A75C" }}>
                Score: {bestSite.score.toFixed(2)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#7C879C" }}>Justification</div>
              <div style={{ fontSize: "13px", color: "#C7CCD9", lineHeight: 1.5 }}>{bestSite.justification}</div>
            </div>
          </div>
        </div>
      )}

      <div style={{ borderRadius: "8px", border: "1px solid rgba(215, 167, 92, 0.08)", background: "#131B2C", overflow: "hidden" }}>
        <table style={{ width: "100%", fontSize: "13px", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ borderBottom: "1px solid rgba(215, 167, 92, 0.08)", background: "rgba(215, 167, 92, 0.02)", textAlign: "left", fontSize: "11px", color: "#7C879C" }}>
              <th style={{ padding: "12px 16px", fontWeight: 500 }}>Rank</th>
              <th style={{ padding: "12px 16px", fontWeight: 500 }}>Site</th>
              <th style={{ padding: "12px 16px", fontWeight: 500 }}>Score</th>
              <th style={{ padding: "12px 16px", fontWeight: 500 }}>Latitude</th>
              <th style={{ padding: "12px 16px", fontWeight: 500 }}>Longitude</th>
            </tr>
          </thead>
          <tbody>
            {sites.map((feature, i) => {
              const props = feature.properties || {};
              const coords = feature.geometry?.coordinates || [0, 0];
              return (
                <tr
                  key={i}
                  style={{
                    borderBottom: i < sites.length - 1 ? "1px solid rgba(215, 167, 92, 0.05)" : "none",
                    background: props.rank === 1 ? "rgba(215, 167, 92, 0.05)" : "transparent",
                  }}
                >
                  <td style={{ padding: "10px 16px", fontFamily: "monospace", color: props.rank === 1 ? "#D7A75C" : "#7C879C" }}>
                    {String(props.rank || i + 1).padStart(2, "0")}
                  </td>
                  <td style={{ padding: "10px 16px", color: props.rank === 1 ? "#D7A75C" : "#EDEFF4" }}>
                    {props.name || `Site ${i + 1}`}
                  </td>
                  <td style={{ padding: "10px 16px", fontFamily: "monospace", color: "#D7A75C" }}>
                    {(props.score || 0).toFixed(2)}
                  </td>
                  <td style={{ padding: "10px 16px", fontFamily: "monospace", fontSize: "11px", color: "#7C879C" }}>
                    {coords[1]?.toFixed(1)}°
                  </td>
                  <td style={{ padding: "10px 16px", fontFamily: "monospace", fontSize: "11px", color: "#7C879C" }}>
                    {coords[0]?.toFixed(1)}°
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// =============================================================================
// VIEW: Rover Path
// =============================================================================

function RoverPathView() {
  const [trace, setTrace] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const data = await DataLoader.loadCSV('rover_trace.csv');
        setTrace(data);
      } catch (error) {
        console.error('Error loading rover trace:', error);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '400px' }}>
        <div style={{ color: '#D7A75C', fontFamily: 'monospace' }}>Loading Rover Trace Data...</div>
      </div>
    );
  }

  const phase1 = trace.filter(d => d.phase === 1);
  const phase2 = trace.filter(d => d.phase === 2);
  const phase1End = phase1.length > 0 ? phase1[phase1.length - 1] : null;

  return (
    <div>
      <SectionEyebrow obj="03" title="Rover Traverse Path" />
      <p style={{ maxWidth: "600px", marginBottom: "20px", fontSize: "14px", lineHeight: 1.7, color: "#C7CCD9" }}>
        DIC3D-A* global path (Phase 1) + PPO-DRL battery-gated descent (Phase 2).
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "20px" }}>
        <div style={{ borderRadius: "8px", border: "1px solid rgba(215, 167, 92, 0.08)", background: "#131B2C", padding: "16px" }}>
          <div style={{ fontSize: "11px", color: "#7C879C" }}>Total Waypoints</div>
          <div style={{ fontFamily: "monospace", fontSize: "24px", fontWeight: 600, color: "#EDEFF4" }}>{trace.length}</div>
        </div>
        <div style={{ borderRadius: "8px", border: "1px solid rgba(215, 167, 92, 0.08)", background: "#131B2C", padding: "16px" }}>
          <div style={{ fontSize: "11px", color: "#7C879C" }}>Phase 1 → Phase 2 Handoff</div>
          <div style={{ fontFamily: "monospace", fontSize: "16px", color: "#D7A75C" }}>
            {phase1End ? `Battery: ${phase1End.battery.toFixed(0)}%` : 'N/A'}
          </div>
        </div>
      </div>

      <div style={{ borderRadius: "8px", border: "1px solid rgba(215, 167, 92, 0.08)", background: "#131B2C", padding: "16px", marginBottom: "20px" }}>
        <div style={{ marginBottom: "12px", fontSize: "13px", color: "#EDEFF4" }}>Trajectory & Telemetry</div>
        <ResponsiveContainer width="100%" height={250}>
          <ComposedChart data={trace}>
            <CartesianGrid stroke="rgba(215, 167, 92, 0.05)" />
            <XAxis dataKey="time" tick={{ fill: "#7C879C", fontSize: 10 }} />
            <YAxis yAxisId="left" tick={{ fill: "#7C879C", fontSize: 10 }} domain={[0, 100]} />
            <YAxis yAxisId="right" orientation="right" tick={{ fill: "#7C879C", fontSize: 10 }} domain={[0, 1]} />
            <Tooltip contentStyle={{ background: "#131B2C", border: "1px solid rgba(215, 167, 92, 0.08)", fontSize: 12 }} />
            <Area type="monotone" dataKey="battery" stroke="#D7A75C" fill="rgba(215, 167, 92, 0.1)" yAxisId="left" name="Battery %" />
            <Line type="monotone" dataKey="slip_risk" stroke="#F6B83D" strokeWidth={2} dot={false} yAxisId="right" name="Slip Risk" />
          </ComposedChart>
        </ResponsiveContainer>
        <div style={{ marginTop: "8px", display: "flex", gap: "16px", fontFamily: "monospace", fontSize: "10px" }}>
          <span style={{ color: "#D7A75C" }}>— Battery %</span>
          <span style={{ color: "#F6B83D" }}>— Slip Risk</span>
          <span style={{ color: "#4A6580", marginLeft: "auto" }}>Phase 1 (sunlit) → Phase 2 (shadow)</span>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
        <div style={{ borderRadius: "8px", border: "1px solid rgba(215, 167, 92, 0.08)", background: "#131B2C", padding: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
            <Sun size={16} color="#D7A75C" />
            <span style={{ fontSize: "13px", fontWeight: 500, color: "#EDEFF4" }}>Phase 1: DIC3D-A*</span>
          </div>
          <div style={{ fontSize: "12px", color: "#7C879C" }}>Sunlit path to crater rim</div>
          <div style={{ fontFamily: "monospace", fontSize: "11px", color: "#C7CCD9", marginTop: "4px" }}>
            {phase1.length} waypoints · Battery: {phase1End?.battery?.toFixed(0) || 'N/A'}%
          </div>
        </div>
        <div style={{ borderRadius: "8px", border: "1px solid rgba(215, 167, 92, 0.08)", background: "#131B2C", padding: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
            <MoonIcon size={16} color="#F6B83D" />
            <span style={{ fontSize: "13px", fontWeight: 500, color: "#EDEFF4" }}>Phase 2: PPO-DRL</span>
          </div>
          <div style={{ fontSize: "12px", color: "#7C879C" }}>Battery-gated descent into PSR</div>
          <div style={{ fontFamily: "monospace", fontSize: "11px", color: "#C7CCD9", marginTop: "4px" }}>
            {phase2.length} waypoints · Final battery: {phase2[phase2.length-1]?.battery?.toFixed(0) || 'N/A'}%
          </div>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// VIEW: Ice Volume
// =============================================================================

function IceVolumeView() {
  const [volumeData, setVolumeData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const data = await DataLoader.loadJSON('ice_volume.json');
        setVolumeData(data);
      } catch (error) {
        console.error('Error loading ice volume:', error);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '400px' }}>
        <div style={{ color: '#D7A75C', fontFamily: 'monospace' }}>Loading Ice Volume Data...</div>
      </div>
    );
  }

  if (!volumeData) return <div>No volume data available</div>;

  const scenarios = [
    { key: 'conservative', label: 'Conservative', color: '#4A6580' },
    { key: 'nominal', label: 'Nominal', color: '#D7A75C' },
    { key: 'optimistic', label: 'Optimistic', color: '#F6B83D' }
  ];

  return (
    <div>
      <SectionEyebrow obj="04" title="Subsurface Ice Volume & Mass" />
      <p style={{ maxWidth: "600px", marginBottom: "20px", fontSize: "14px", lineHeight: 1.7, color: "#C7CCD9" }}>
        IEM + ANN dielectric inversion with Looyenga-Landau-Lifshitz mixing.
      </p>

      <div style={{ 
        borderRadius: "8px", 
        border: "1px solid rgba(215, 167, 92, 0.1)", 
        background: "rgba(215, 167, 92, 0.03)", 
        padding: "16px", 
        marginBottom: "20px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center"
      }}>
        <div>
          <div style={{ fontSize: "12px", color: "#7C879C" }}>Uncertainty</div>
          <div style={{ fontFamily: "monospace", fontSize: "28px", fontWeight: 600, color: "#D7A75C" }}>
            ± {volumeData.uncertainty_percent}%
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: "12px", color: "#7C879C" }}>Ensemble Members</div>
          <div style={{ fontFamily: "monospace", fontSize: "16px", color: "#EDEFF4" }}>2D Gaussian · 3D Gaussian · Exponential</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "16px" }}>
        {scenarios.map(({ key, label, color }) => {
          const data = volumeData[key];
          if (!data) return null;
          return (
            <div key={key} style={{ 
              borderRadius: "8px", 
              border: `1px solid ${color}40`, 
              background: "rgba(19, 27, 44, 0.6)", 
              padding: "20px",
              boxShadow: key === 'nominal' ? '0 0 30px rgba(215, 167, 92, 0.05)' : 'none'
            }}>
              <div style={{ 
                fontSize: "11px", 
                textTransform: "uppercase", 
                letterSpacing: "0.08em", 
                color: color,
                marginBottom: "8px"
              }}>
                {label}
              </div>
              <div style={{ fontFamily: "monospace", fontSize: "24px", fontWeight: 600, color: "#EDEFF4" }}>
                {data.volume_m3.toLocaleString()} <span style={{ fontSize: "14px", color: "#7C879C" }}>m³</span>
              </div>
              <div style={{ marginTop: "4px", fontFamily: "monospace", fontSize: "14px", color: "#D7A75C" }}>
                {data.mass_kt.toFixed(1)} <span style={{ color: "#7C879C" }}>kt ice</span>
              </div>
              <div style={{ marginTop: "12px", display: "flex", gap: "12px", fontSize: "11px", color: "#7C879C" }}>
                <span>Depth: {data.depth_m}m</span>
                <span>Porosity: {data.porosity}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// =============================================================================
// VIEW: ISRU Yield
// =============================================================================

function ISRUView() {
  const [isruData, setIsruData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const data = await DataLoader.loadJSON('isru_yield.json');
        setIsruData(data);
      } catch (error) {
        console.error('Error loading ISRU data:', error);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '400px' }}>
        <div style={{ color: '#D7A75C', fontFamily: 'monospace' }}>Loading ISRU Data...</div>
      </div>
    );
  }

  if (!isruData) return <div>No ISRU data available</div>;

  return (
    <div>
      <SectionEyebrow obj="05" title="ISRU Extraction & Utilization" />
      <p style={{ maxWidth: "600px", marginBottom: "20px", fontSize: "14px", lineHeight: 1.7, color: "#C7CCD9" }}>
        Mass-balance flow from RASSOR excavation → Thermal extraction → Electrolysis → Cryogenic storage.
        <span style={{ display: "block", marginTop: "4px", fontSize: "12px", color: "#4A6580", fontStyle: "italic" }}>
          ⚠️ Conceptual mass-balance representation — not a simulated chemical process.
        </span>
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "16px", marginBottom: "20px" }}>
        <div style={{ borderRadius: "8px", border: "1px solid rgba(215, 167, 92, 0.08)", background: "#131B2C", padding: "16px" }}>
          <div style={{ fontSize: "11px", color: "#7C879C" }}>Water Yield</div>
          <div style={{ fontFamily: "monospace", fontSize: "24px", fontWeight: 600, color: "#EDEFF4" }}>
            {isruData.water_kg.toLocaleString()} <span style={{ fontSize: "14px", color: "#7C879C" }}>kg</span>
          </div>
        </div>
        <div style={{ borderRadius: "8px", border: "1px solid rgba(215, 167, 92, 0.08)", background: "#131B2C", padding: "16px" }}>
          <div style={{ fontSize: "11px", color: "#7C879C" }}>Oxygen Yield</div>
          <div style={{ fontFamily: "monospace", fontSize: "24px", fontWeight: 600, color: "#EDEFF4" }}>
            {isruData.oxygen_kg.toLocaleString()} <span style={{ fontSize: "14px", color: "#7C879C" }}>kg</span>
          </div>
        </div>
        <div style={{ borderRadius: "8px", border: "1px solid rgba(215, 167, 92, 0.08)", background: "#131B2C", padding: "16px" }}>
          <div style={{ fontSize: "11px", color: "#7C879C" }}>LH₂ Yield</div>
          <div style={{ fontFamily: "monospace", fontSize: "24px", fontWeight: 600, color: "#EDEFF4" }}>
            {isruData.lh2_kg.toLocaleString()} <span style={{ fontSize: "14px", color: "#7C879C" }}>kg</span>
          </div>
        </div>
        <div style={{ borderRadius: "8px", border: "1px solid rgba(215, 167, 92, 0.08)", background: "#131B2C", padding: "16px" }}>
          <div style={{ fontSize: "11px", color: "#7C879C" }}>Extraction Efficiency</div>
          <div style={{ fontFamily: "monospace", fontSize: "24px", fontWeight: 600, color: "#D7A75C" }}>
            {(isruData.extraction_efficiency * 100).toFixed(0)}%
          </div>
        </div>
      </div>

      <div style={{ 
        borderRadius: "8px", 
        border: "1px solid rgba(215, 167, 92, 0.08)", 
        background: "#131B2C", 
        padding: "20px",
        display: "grid",
        gridTemplateColumns: "repeat(5, 1fr)",
        gap: "12px",
        alignItems: "center"
      }}>
        {[
          { label: "RASSOR Excavation", icon: "⛏️", color: "#D7A75C" },
          { label: "Thermal Extraction", icon: "🔥", color: "#F6B83D" },
          { label: "Electrolysis", icon: "⚡", color: "#D7A75C" },
          { label: "Cryogenic Storage", icon: "❄️", color: "#4A6580" },
          { label: "Utilization", icon: "🚀", color: "#EDEFF4" }
        ].map((step, i) => (
          <div key={i} style={{ textAlign: "center" }}>
            <div style={{ fontSize: "28px", marginBottom: "4px" }}>{step.icon}</div>
            <div style={{ fontSize: "10px", color: step.color, fontWeight: 500 }}>{step.label}</div>
            {i < 4 && <div style={{ marginTop: "4px", fontSize: "11px", color: "#4A6580" }}>→</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

// =============================================================================
// VIEW: Report
// =============================================================================

function ReportView() {
  const [stats, setStats] = useState(null);
  const [bestSite, setBestSite] = useState(null);
  const [volumeData, setVolumeData] = useState(null);
  const [isruData, setIsruData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const [s, bs, v, i] = await Promise.all([
          DataLoader.loadJSON('ice_stats.json'),
          DataLoader.loadJSON('landing_best.json'),
          DataLoader.loadJSON('ice_volume.json'),
          DataLoader.loadJSON('isru_yield.json')
        ]);
        setStats(s);
        setBestSite(bs);
        setVolumeData(v);
        setIsruData(i);
      } catch (error) {
        console.error('Error loading report data:', error);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '400px' }}>
        <div style={{ color: '#D7A75C', fontFamily: 'monospace' }}>Loading Report Data...</div>
      </div>
    );
  }

  return (
    <div>
      <SectionEyebrow obj="06" title="Final Mission Report" />
      <p style={{ maxWidth: "600px", marginBottom: "20px", fontSize: "14px", lineHeight: 1.7, color: "#C7CCD9" }}>
        Aggregated scorecard across all objectives.
      </p>

      <div style={{ borderRadius: "8px", border: "1px solid rgba(215, 167, 92, 0.08)", background: "#131B2C", padding: "24px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "20px" }}>
          <div>
            <div style={{ fontSize: "11px", color: "#7C879C" }}>Recommended Landing Site</div>
            <div style={{ fontFamily: "monospace", fontSize: "18px", fontWeight: 600, color: "#EDEFF4" }}>
              {bestSite?.site_name || 'N/A'}
            </div>
            <div style={{ fontSize: "12px", color: "#D7A75C" }}>
              Score: {bestSite?.score?.toFixed(2) || 'N/A'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: "11px", color: "#7C879C" }}>Ice Detection</div>
            <div style={{ fontFamily: "monospace", fontSize: "18px", fontWeight: 600, color: "#EDEFF4" }}>
              {stats?.mean_ips?.toFixed(3) || 'N/A'}
            </div>
            <div style={{ fontSize: "12px", color: "#7C879C" }}>
              Mean IPS · {stats?.ice_pixel_count?.toLocaleString() || '0'} pixels
            </div>
          </div>
          <div>
            <div style={{ fontSize: "11px", color: "#7C879C" }}>Ice Volume (Nominal)</div>
            <div style={{ fontFamily: "monospace", fontSize: "18px", fontWeight: 600, color: "#EDEFF4" }}>
              {volumeData?.nominal?.volume_m3?.toLocaleString() || 'N/A'} m³
            </div>
            <div style={{ fontSize: "12px", color: "#7C879C" }}>
              ± {volumeData?.uncertainty_percent || 'N/A'}% uncertainty
            </div>
          </div>
          <div>
            <div style={{ fontSize: "11px", color: "#7C879C" }}>Ice Mass (Nominal)</div>
            <div style={{ fontFamily: "monospace", fontSize: "18px", fontWeight: 600, color: "#EDEFF4" }}>
              {volumeData?.nominal?.mass_kt?.toFixed(1) || 'N/A'} kt
            </div>
            <div style={{ fontSize: "12px", color: "#7C879C" }}>
              Conservative: {volumeData?.conservative?.mass_kt?.toFixed(1) || 'N/A'} kt
            </div>
          </div>
          <div>
            <div style={{ fontSize: "11px", color: "#7C879C" }}>Water Yield</div>
            <div style={{ fontFamily: "monospace", fontSize: "18px", fontWeight: 600, color: "#EDEFF4" }}>
              {isruData?.water_kg?.toLocaleString() || 'N/A'} kg
            </div>
            <div style={{ fontSize: "12px", color: "#7C879C" }}>
              O₂: {isruData?.oxygen_kg?.toLocaleString() || 'N/A'} kg
            </div>
          </div>
          <div>
            <div style={{ fontSize: "11px", color: "#7C879C" }}>Mission Status</div>
            <div style={{ fontFamily: "monospace", fontSize: "18px", fontWeight: 600, color: "#4ADE80" }}>✅ Active</div>
            <div style={{ fontSize: "12px", color: "#7C879C" }}>All modules complete</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// OVERVIEW VIEW
// =============================================================================

function OverviewView({ setTab, illuminationMode, onIlluminationChange }) {
  const [moonPosition, setMoonPosition] = useState({ lat: -88.5, lon: 15.1 });
  const [selectedSite, setSelectedSite] = useState(null);
  const [sites, setSites] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const geojson = await DataLoader.loadGeoJSON('landing_sites.geojson');
        setSites(geojson.features || []);
        const s = await DataLoader.loadJSON('ice_stats.json');
        setStats(s);
      } catch (error) {
        console.error('Error loading overview data:', error);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const handlePositionChange = (pos) => {
    setMoonPosition(pos);
    let nearest = null;
    let minDist = Infinity;
    sites.forEach(feature => {
      const coords = feature.geometry?.coordinates || [0, 0];
      const dist = Math.hypot(coords[0] - pos.lon, coords[1] - pos.lat);
      if (dist < minDist) {
        minDist = dist;
        nearest = feature;
      }
    });
    setSelectedSite(nearest?.properties || null);
  };

  const stages = [
    { id: "ice", label: "Ice Detection", metric: stats ? `Mean IPS ${stats.mean_ips.toFixed(2)}` : "Loading...", status: "done" },
    { id: "site", label: "Landing Site", metric: "10 candidates", status: "done" },
    { id: "path", label: "Rover Traverse", metric: "2-phase profile", status: "in-progress" },
    { id: "volume", label: "Ice Volume", metric: "96,500 m³", status: "pending" },
    { id: "isru", label: "ISRU Yield", metric: "88.5 kt water", status: "pending" },
    { id: "report", label: "Final Report", metric: "Ready", status: "pending" },
  ];

  const moonSites = sites.map((f, i) => {
    const coords = f.geometry?.coordinates || [0, 0];
    return {
      id: f.properties?.id || `S${i+1}`,
      name: f.properties?.name || `Site ${i+1}`,
      score: f.properties?.score || 0,
      lat: coords[1] || 0,
      lon: coords[0] || 0,
      c: [0.5, 0.5, 0.5, 0.5, 0.5]
    };
  });

  const fallbackSites = [
    { id: "S1", name: "de Gerlache-TL", score: 0.91, lat: -88.5, lon: 15.1, c: [0.95, 0.6, 0.9, 0.88, 0.7] },
    { id: "S2", name: "Shackleton-L", score: 0.88, lat: -89.7, lon: -12.4, c: [0.9, 0.55, 0.85, 0.8, 0.75] },
    { id: "S3", name: "Haworth H1", score: 0.84, lat: -87.4, lon: 4.2, c: [0.8, 0.7, 0.75, 0.82, 0.65] },
  ];

  const displaySites = moonSites.length > 0 ? moonSites : fallbackSites;

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
            <span style={{ fontFamily: "monospace", fontSize: "10px", color: "#7C879C", letterSpacing: "0.05em" }}>MISSION CONTROL</span>
            <span style={{ width: "20px", height: "1px", background: "rgba(215, 167, 92, 0.1)" }} />
            <span style={{ fontFamily: "monospace", fontSize: "9px", color: "#7C879C" }}>GRAVITY · BAH 2026</span>
          </div>
          <h1 style={{ fontSize: "26px", fontWeight: 600, color: "#EDEFF4", margin: 0 }}>Lunar Mission Overview</h1>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "6px 14px", borderRadius: "4px", border: "1px solid rgba(215, 167, 92, 0.08)", background: "rgba(215, 167, 92, 0.02)" }}>
          <Globe size={14} color="#D7A75C" />
          <span style={{ fontFamily: "monospace", fontSize: "10px", color: "#7C879C" }}>South Pole · PSR</span>
        </div>
      </div>

      {/* 3D Moon Panel */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: "20px", marginBottom: "24px" }}>
        <div style={{ position: "relative", borderRadius: "8px", border: "1px solid rgba(215, 167, 92, 0.08)", background: "rgba(8, 14, 26, 0.6)", padding: "12px", height: "420px" }}>
          <Moon3D 
            sites={displaySites} 
            onPositionChange={handlePositionChange} 
            illuminationMode={illuminationMode}
          />
          
          <div style={{
            position: "absolute",
            top: "20px",
            left: "20px",
            background: "rgba(11, 16, 24, 0.9)",
            padding: "12px 16px",
            borderRadius: "6px",
            border: "1px solid rgba(215, 167, 92, 0.1)",
            pointerEvents: "none",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
              <Compass size={14} color="#D7A75C" />
              <span style={{ fontFamily: "monospace", fontSize: "10px", color: "#7C879C" }}>POSITION</span>
            </div>
            <div style={{ fontFamily: "monospace", fontSize: "13px", color: "#EDEFF4" }}>
              {moonPosition.lat.toFixed(4)}° {moonPosition.lat < 0 ? 'S' : 'N'} · {moonPosition.lon.toFixed(4)}° {moonPosition.lon < 0 ? 'W' : 'E'}
            </div>
            {selectedSite && (
              <div style={{ marginTop: "4px", paddingTop: "4px", borderTop: "1px solid rgba(215, 167, 92, 0.08)", fontSize: "10px", color: "#D7A75C", fontFamily: "monospace" }}>
                <Target size={12} style={{ display: "inline", marginRight: "4px" }} />
                {selectedSite.name} · score {selectedSite.score?.toFixed(2) || 'N/A'}
              </div>
            )}
          </div>
        </div>

        {/* Side panel */}
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ borderRadius: "8px", border: "1px solid rgba(215, 167, 92, 0.08)", background: "#131B2C", padding: "16px" }}>
            <div style={{ fontSize: "11px", color: "#7C879C", marginBottom: "8px" }}>ILLUMINATION MODE</div>
            <IlluminationToggle mode={illuminationMode} setMode={onIlluminationChange} />
            <div style={{ marginTop: "8px", fontSize: "10px", color: "#4A6580", fontFamily: "monospace" }}>
              {illuminationMode === "sunlit" && "☀️ High sun angle, warm light"}
              {illuminationMode === "grazing" && "🌅 Low-angle, dramatic shadows"}
              {illuminationMode === "shadow" && "🌑 Permanent shadow region"}
            </div>
          </div>

          <div style={{ borderRadius: "8px", border: "1px solid rgba(215, 167, 92, 0.08)", background: "#131B2C", padding: "16px", flex: 1 }}>
            <div style={{ fontSize: "11px", color: "#7C879C", marginBottom: "8px" }}>CANDIDATE SITES</div>
            <div>
              {displaySites.slice(0, 5).map((site, i) => (
                <div
                  key={i}
                  style={{
                    padding: "6px 8px",
                    borderRadius: "4px",
                    cursor: "pointer",
                    background: selectedSite?.id === site.id ? "rgba(215, 167, 92, 0.05)" : "transparent",
                    borderBottom: "1px solid rgba(215, 167, 92, 0.03)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                  onClick={() => {
                    setSelectedSite(site);
                    setMoonPosition({ lat: site.lat || 0, lon: site.lon || 0 });
                  }}
                >
                  <span style={{ fontSize: "12px", color: "#EDEFF4" }}>{site.name || `Site ${i+1}`}</span>
                  <span style={{ fontFamily: "monospace", fontSize: "10px", color: site.id === "S1" ? "#D7A75C" : "#F6B83D" }}>
                    {(site.score || 0).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Stage cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: "12px", marginBottom: "20px" }}>
        {stages.map((s, i) => (
          <button
            key={s.id}
            onClick={() => setTab(s.id)}
            style={{
              borderRadius: "8px",
              border: "1px solid rgba(215, 167, 92, 0.08)",
              background: "#131B2C",
              padding: "16px",
              textAlign: "left",
              cursor: "pointer",
              color: "#EDEFF4",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = "rgba(215, 167, 92, 0.2)";
              e.currentTarget.style.transform = "scale(1.01)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = "rgba(215, 167, 92, 0.08)";
              e.currentTarget.style.transform = "scale(1)";
            }}
          >
            <div style={{ marginBottom: "8px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontFamily: "monospace", fontSize: "10px", color: "#7C879C" }}>{String(i + 1).padStart(2, "0")}</span>
              <StageStatusPill status={s.status} />
            </div>
            <div style={{ fontSize: "14px", fontWeight: 500 }}>{s.label}</div>
            <div style={{ marginTop: "4px", fontFamily: "monospace", fontSize: "11px", color: "#7C879C" }}>{s.metric}</div>
          </button>
        ))}
      </div>

      {/* Quick stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "12px" }}>
        {[
          { label: "Candidate Sites", value: displaySites.length || "10", icon: MapPin },
          { label: "Ice Confidence", value: stats ? `${(stats.mean_ips * 100).toFixed(1)}%` : "62.0%", icon: Snowflake },
          { label: "Best Site Score", value: "0.91", icon: Target },
          { label: "Mission Phase", value: "Active", icon: Rocket },
        ].map((stat) => (
          <div key={stat.label} style={{ borderRadius: "8px", border: "1px solid rgba(215, 167, 92, 0.05)", background: "#131B2C", padding: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "11px", color: "#7C879C", marginBottom: "2px" }}>
              {React.createElement(stat.icon, { size: 14, color: "#D7A75C" })}
              {stat.label}
            </div>
            <div style={{ fontSize: "24px", fontWeight: 600, color: "#EDEFF4" }}>{stat.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function StageStatusPill({ status }) {
  const map = {
    "done": { icon: CheckCircle2, text: "Done", color: "#D7A75C" },
    "in-progress": { icon: Clock, text: "In progress", color: "#F6B83D" },
    "pending": { icon: CircleDashed, text: "Pending", color: "#7C879C" },
  };
  const { icon: Icon, text, color } = map[status] || map.pending;
  return (
    <span style={{ display: "flex", alignItems: "center", gap: "4px", fontFamily: "monospace", fontSize: "10px", color }}>
      <Icon size={11} /> {text}
    </span>
  );
}

// =============================================================================
// MAIN DASHBOARD
// =============================================================================

export default function GravityDashboard() {
  const [tab, setTab] = useState("overview");
  const [illuminationMode, setIlluminationMode] = useState("sunlit");

  const view = {
    overview: <OverviewView 
      setTab={setTab} 
      illuminationMode={illuminationMode}
      onIlluminationChange={setIlluminationMode}
    />,
    ice: <ObjectiveOneContainer onBack={() => setTab("overview")} />,
    site: <LandingSitesView />,
    path: <RoverPathView />,
    volume: <IceVolumeView />,
    isru: <ISRUView />,
    report: <ReportView />,
  }[tab];

  return (
    <div style={{ display: "flex", minHeight: "100vh", width: "100%", background: "#0B1018", color: "#EDEFF4" }}>
      {/* Sidebar */}
      <aside style={{ 
        width: "220px", 
        flexShrink: 0, 
        borderRight: "1px solid rgba(215, 167, 92, 0.05)", 
        background: "#0B1018",
        padding: "20px 16px", 
        display: "flex", 
        flexDirection: "column",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", paddingBottom: "16px", borderBottom: "1px solid rgba(215, 167, 92, 0.05)" }}>
          <div style={{ 
            display: "flex", 
            height: "36px", 
            width: "36px", 
            alignItems: "center", 
            justifyContent: "center", 
            borderRadius: "8px", 
            background: "linear-gradient(135deg, #D7A75C, #B8953E)",
          }}>
            <RadarIcon size={18} color="#0B1018" />
          </div>
          <div>
            <div style={{ fontSize: "15px", fontWeight: 600, lineHeight: 1, color: "#EDEFF4" }}>GRAVITY</div>
            <div style={{ marginTop: "2px", fontFamily: "monospace", fontSize: "9px", color: "#7C879C", letterSpacing: "0.05em" }}>BAH 2026 · H2S</div>
          </div>
        </div>

        <nav style={{ flex: 1, display: "flex", flexDirection: "column", gap: "2px", marginTop: "16px" }}>
          {NAV.map((item) => {
            const Icon = item.icon;
            const isActive = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                style={{
                  display: "flex",
                  width: "100%",
                  alignItems: "center",
                  gap: "12px",
                  borderRadius: "6px",
                  padding: "10px 12px",
                  textAlign: "left",
                  fontSize: "13px",
                  background: isActive ? "rgba(215, 167, 92, 0.05)" : "transparent",
                  border: "none",
                  color: isActive ? "#EDEFF4" : "#7C879C",
                  cursor: "pointer",
                  borderLeft: isActive ? "2px solid #D7A75C" : "2px solid transparent",
                }}
              >
                <Icon size={16} style={{ color: isActive ? "#D7A75C" : undefined }} />
                <span style={{ flex: 1 }}>{item.label}</span>
                <span style={{ fontFamily: "monospace", fontSize: "9px", color: "#4A5468" }}>{item.obj}</span>
              </button>
            );
          })}
        </nav>

        <div style={{ borderTop: "1px solid rgba(215, 167, 92, 0.05)", paddingTop: "16px", fontSize: "11px", color: "#4A5468" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <Activity size={12} />
            Detect → Land → Rove → Volume → ISRU
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div style={{ display: "flex", flex: 1, flexDirection: "column", minWidth: 0 }}>
        <header style={{ 
          display: "flex", 
          alignItems: "center", 
          justifyContent: "space-between", 
          padding: "16px 32px",
          borderBottom: "1px solid rgba(215, 167, 92, 0.05)",
          background: "rgba(11, 16, 24, 0.8)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "#7C879C" }}>
            <span>Lunar South Pole</span>
            <Circle size={3} style={{ fill: "#7C879C" }} />
            <span>Chandrayaan-2 DFSAR · OHRC · LOLA</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <IlluminationToggle mode={illuminationMode} setMode={setIlluminationMode} />
            <MissionClock />
            <StatusBadge />
          </div>
        </header>
        <main style={{ flex: 1, overflow: "auto", padding: "32px" }}>{view}</main>
      </div>

      <style>{`
        @keyframes ping {
          0% { transform: scale(1); opacity: 0.6; }
          100% { transform: scale(2.5); opacity: 0; }
        }
        ::-webkit-scrollbar {
          width: 4px;
          height: 4px;
        }
        ::-webkit-scrollbar-track {
          background: rgba(215, 167, 92, 0.02);
        }
        ::-webkit-scrollbar-thumb {
          background: rgba(215, 167, 92, 0.15);
          border-radius: 2px;
        }
      `}</style>
    </div>
  );
}
