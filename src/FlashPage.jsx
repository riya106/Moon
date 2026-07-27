import React, { useState, useEffect, useRef } from "react";
import { Compass, ArrowUpRight, Sun, MoonStar } from "lucide-react";
import gsap from 'gsap';

const FONTS = `
@import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,500;0,9..144,600;1,9..144,500&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap');
`;

const ORBIT_RADIUS_X = 320;
const ORBIT_RADIUS_Z = 220;
const ORBIT_TILT = 50;
const MOON_SIZE = 110;

const GLOBAL_CSS = `
  .gravity-serif { font-family: 'Fraunces', Georgia, serif; }
  .gravity-mono { font-family: 'JetBrains Mono', ui-monospace, monospace; }

  @keyframes twinkle {
    0%, 100% { opacity: var(--star-op, .7); transform: scale(1); }
    50% { opacity: .1; transform: scale(0.55); }
  }
  @keyframes surfaceDrift {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
  @keyframes corePulse {
    0%, 100% { text-shadow: 0 0 30px rgba(215,167,92,0.25), 0 0 60px rgba(215,167,92,0.1); }
    50% { text-shadow: 0 0 50px rgba(215,167,92,0.5), 0 0 100px rgba(215,167,92,0.2); }
  }
  @keyframes sceneIn {
    from { opacity: 0; transform: scale(0.92) rotateX(10deg); }
    to { opacity: 1; transform: scale(1) rotateX(0deg); }
  }
  @keyframes riseIn {
    from { opacity: 0; transform: translateY(24px) scale(0.95); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  @keyframes shoot {
    0% { transform: translate(0, 0); opacity: 0; }
    8% { opacity: 1; }
    100% { transform: translate(-260px, 160px); opacity: 0; }
  }

  .stagger-item { 
    opacity: 0; 
    animation: riseIn 0.9s cubic-bezier(0.22, 0.9, 0.3, 1) forwards; 
  }

  .grain-btn { 
    transition: all 0.3s cubic-bezier(0.22, 0.9, 0.3, 1); 
    position: relative;
    overflow: hidden;
  }
  .grain-btn:hover { 
    transform: translateY(-2px) scale(1.02); 
    box-shadow: 0 12px 40px -8px rgba(215,167,92,0.5), 0 0 60px rgba(215,167,92,0.15); 
  }
  .grain-btn:active { 
    transform: translateY(0px) scale(0.98); 
  }
  .grain-btn::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(135deg, rgba(255,255,255,0.2) 0%, transparent 50%);
    pointer-events: none;
    border-radius: 9999px;
  }
`;

function seededRandom(seed) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function generateStars(n, seed) {
  const rand = seededRandom(seed);
  return Array.from({ length: n }, (_, i) => ({
    id: i,
    x: rand() * 100,
    y: rand() * 100,
    size: 0.6 + rand() * 1.7,
    delay: rand() * 6,
    dur: 2.6 + rand() * 4.5,
    op: 0.25 + rand() * 0.65,
  }));
}
const STARFIELD = generateStars(220, 7);

function Starfield({ opacity = 1 }) {
  return (
    <div
      style={{ position: "absolute", inset: 0, overflow: "hidden", opacity, pointerEvents: "none" }}
      aria-hidden="true"
    >
      {STARFIELD.map((s) => (
        <span
          key={s.id}
          style={{
            position: "absolute",
            left: `${s.x}%`,
            top: `${s.y}%`,
            width: s.size,
            height: s.size,
            borderRadius: "50%",
            background: "#ECEAE3",
            "--star-op": s.op,
            opacity: s.op,
            boxShadow: s.size > 1.8 ? "0 0 8px 2px rgba(236,234,227,0.65)" : "none",
            animation: `twinkle ${s.dur}s ease-in-out ${s.delay}s infinite`,
          }}
        />
      ))}
    </div>
  );
}

function ShootingStar() {
  const [key, setKey] = useState(0);
  const [pos, setPos] = useState({ x: 70, y: 15 });
  const [delay, setDelay] = useState(3);

  useEffect(() => {
    const t = setTimeout(() => {
      setPos({ x: 20 + Math.random() * 60, y: 5 + Math.random() * 25 });
      setKey((k) => k + 1);
      setDelay(5 + Math.random() * 7);
    }, delay * 1000);
    return () => clearTimeout(t);
  }, [key, delay]);

  return (
    <div
      key={key}
      style={{
        position: "absolute",
        left: `${pos.x}%`,
        top: `${pos.y}%`,
        width: 3,
        height: 3,
        borderRadius: "50%",
        background: "#ECEAE3",
        boxShadow: "0 0 10px 3px rgba(236,234,227,0.9), 0 0 20px 6px rgba(215,167,92,0.3)",
        animation: "shoot 1.1s ease-out forwards",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: 80,
          height: 1.5,
          background: "linear-gradient(90deg, rgba(236,234,227,0.9), rgba(215,167,92,0.3), transparent)",
          transform: "rotate(148deg)",
          transformOrigin: "left center",
        }}
      />
    </div>
  );
}

function OrbitRing() {
  return (
    <div
      style={{
        position: "absolute",
        top: "50%",
        left: "50%",
        width: ORBIT_RADIUS_X * 2,
        height: ORBIT_RADIUS_Z * 2,
        marginLeft: -ORBIT_RADIUS_X,
        marginTop: -ORBIT_RADIUS_Z,
        transformStyle: "preserve-3d",
        transform: `rotateX(${ORBIT_TILT}deg)`,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          borderRadius: "50%",
          border: "2px solid rgba(215,167,92,0.3)",
          boxShadow: "inset 0 0 60px rgba(215,167,92,0.08), 0 0 60px rgba(215,167,92,0.08)",
          transform: "scaleX(1.4)",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: "8%",
          left: "8%",
          width: "84%",
          height: "84%",
          borderRadius: "50%",
          border: "1px dashed rgba(215,167,92,0.1)",
          transform: "scaleX(1.4)",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: "-4%",
          left: "-4%",
          width: "108%",
          height: "108%",
          borderRadius: "50%",
          border: "1px solid rgba(215,167,92,0.06)",
          transform: "scaleX(1.4)",
        }}
      />
      {Array.from({ length: 36 }).map((_, i) => {
        const angle = (i / 36) * Math.PI * 2;
        const x = Math.cos(angle) * ORBIT_RADIUS_X;
        const z = Math.sin(angle) * ORBIT_RADIUS_Z;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              width: 4,
              height: 4,
              marginLeft: -2,
              marginTop: -2,
              borderRadius: "50%",
              background: `rgba(215,167,92,${0.08 + (i % 3) * 0.03})`,
              transform: `translate(${x}px, ${z}px)`,
            }}
          />
        );
      })}
    </div>
  );
}

// Moon with GSAP animation - CONSTANT BRIGHTNESS (no pulsing)
function OrbitingMoon() {
  const moonRef = useRef(null);
  const angleRef = useRef(0);
  const animationRef = useRef(null);

  useEffect(() => {
    // Calculate position based on angle
    const updatePosition = () => {
      if (!moonRef.current) return;
      
      const rad = (angleRef.current * Math.PI) / 180;
      const tiltRad = (ORBIT_TILT * Math.PI) / 180;
      
      const x = Math.cos(rad) * ORBIT_RADIUS_X;
      const z = Math.sin(rad) * ORBIT_RADIUS_Z;
      const y = z * Math.sin(tiltRad);
      const zAdjusted = z * Math.cos(tiltRad);
      
      // Scale changes based on depth (z position) for 3D effect
      const scale = 0.6 + (z + ORBIT_RADIUS_Z) / (ORBIT_RADIUS_Z * 2) * 0.6;
      
      // BRIGHTNESS IS CONSTANT - opacity stays at 1 always
      // No pulsing, no brightness changes
      
      // Use GSAP to animate the position smoothly
      gsap.to(moonRef.current, {
        x: x,
        y: y,
        z: zAdjusted,
        scale: scale,
        opacity: 1, // Always full opacity - CONSTANT BRIGHTNESS
        duration: 0.05,
        ease: "power1.out",
        overwrite: 'auto',
      });
    };

    // GSAP animation loop - continuous smooth orbit
    const animate = () => {
      angleRef.current = (angleRef.current + 1.5) % 360;
      updatePosition();
      animationRef.current = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      if (moonRef.current) {
        gsap.killTweensOf(moonRef.current);
      }
    };
  }, []);

  return (
    <div
      ref={moonRef}
      style={{
        position: "absolute",
        top: "50%",
        left: "50%",
        width: MOON_SIZE,
        height: MOON_SIZE,
        marginLeft: -MOON_SIZE / 2,
        marginTop: -MOON_SIZE / 2,
        transformStyle: "preserve-3d",
        willChange: "transform",
        opacity: 1, // Always full opacity
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          borderRadius: "50%",
          position: "relative",
          boxShadow: "0 0 60px 20px rgba(215,167,92,0.4), 0 0 120px 40px rgba(215,167,92,0.2), inset 0 0 40px rgba(215,167,92,0.08)",
          background: "radial-gradient(circle at 35% 30%, #f0f0f5, #c8c8d0 45%, #a0a0a8 70%, #787880 100%)",
          overflow: "hidden",
        }}
      >
        <svg
          width="140%"
          height="140%"
          viewBox="0 0 100 100"
          style={{
            position: "absolute",
            top: "-20%",
            left: "-20%",
            opacity: 0.7,
            animation: "surfaceDrift 90s linear infinite",
          }}
        >
          <circle cx="35" cy="30" r="22" fill="rgba(90,90,100,0.25)" />
          <circle cx="30" cy="25" r="10" fill="rgba(90,90,100,0.2)" />
          <circle cx="65" cy="40" r="18" fill="rgba(90,90,100,0.22)" />
          <circle cx="45" cy="65" r="28" fill="rgba(90,90,100,0.2)" />
          <circle cx="55" cy="50" r="19" fill="rgba(90,90,100,0.22)" />
          <circle cx="80" cy="70" r="16" fill="rgba(90,90,100,0.2)" />
          <circle cx="22" cy="55" r="14" fill="rgba(90,90,100,0.2)" />
          <ellipse cx="45" cy="45" rx="20" ry="18" fill="rgba(100,100,110,0.15)" />
          <ellipse cx="65" cy="55" rx="12" ry="10" fill="rgba(95,95,105,0.12)" />
          <ellipse cx="30" cy="60" rx="10" ry="8" fill="rgba(90,90,100,0.1)" />
        </svg>

        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            borderRadius: "50%",
            background: "radial-gradient(circle at 65% 65%, rgba(0,0,0,0.4) 0%, transparent 60%)",
            pointerEvents: "none",
          }}
        />

        <div
          style={{
            position: "absolute",
            top: "6%",
            left: "15%",
            width: "40%",
            height: "30%",
            borderRadius: "50%",
            background: "radial-gradient(ellipse, rgba(255,255,255,0.35) 0%, transparent 70%)",
            pointerEvents: "none",
          }}
        />
      </div>
    </div>
  );
}

export default function FlashPage({ onEnter }) {
  const [leaving, setLeaving] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const stageRef = useRef(null);

  const handleEnter = () => {
    setLeaving(true);
    setTimeout(() => {
      if (onEnter) onEnter();
    }, 600);
  };

  const handleMouseMove = (e) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: py * -5, y: px * 7 });
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        background: "radial-gradient(ellipse at center, #0a0a12, #000000)",
        color: "#ECEAE3",
        textAlign: "center",
        padding: "0 24px",
        opacity: leaving ? 0 : 1,
        transition: "opacity 0.6s cubic-bezier(0.22, 0.9, 0.3, 1)",
      }}
    >
      <style>{FONTS}{GLOBAL_CSS}</style>
      <Starfield opacity={0.95} />
      <ShootingStar />

      <div
        style={{
          position: "relative",
          zIndex: 10,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          animation: "sceneIn 1.2s cubic-bezier(0.22, 0.9, 0.3, 1) both",
        }}
      >
        <div
          className="gravity-mono"
          style={{
            fontSize: 12,
            letterSpacing: "0.3em",
            color: "#8A8D98",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            opacity: 0,
            animation: "riseIn 0.9s cubic-bezier(0.22, 0.9, 0.3, 1) forwards",
            animationDelay: "0.1s",
          }}
        >
          <Compass size={14} color="#D7A75C" />
          <span>BAH 2026 · TEAM H2S</span>
        </div>

        <div
          ref={stageRef}
          style={{
            position: "relative",
            width: 720,
            maxWidth: "96vw",
            height: 560,
            maxHeight: "84vw",
            marginTop: 16,
            perspective: "1200px",
            transformStyle: "preserve-3d",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              transformStyle: "preserve-3d",
              transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
              transition: "transform 0.4s cubic-bezier(0.22, 0.9, 0.3, 1)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <h1
              className="gravity-serif"
              style={{
                position: "relative",
                zIndex: 2,
                margin: 0,
                fontSize: "clamp(3.5rem, 10vw, 6rem)",
                fontWeight: 600,
                letterSpacing: "0.08em",
                lineHeight: 1,
                animation: "corePulse 4.5s ease-in-out infinite",
                color: "#ECEAE3",
                textShadow: "0 0 40px rgba(215,167,92,0.15)",
              }}
            >
              GRAVITY
            </h1>

            <OrbitRing />
            <OrbitingMoon />
          </div>
        </div>

        <p
          className="gravity-serif"
          style={{
            marginTop: 28,
            marginBottom: 0,
            fontSize: "clamp(1.6rem, 4.5vw, 2.3rem)",
            lineHeight: 1.25,
            opacity: 0,
            animation: "riseIn 0.9s cubic-bezier(0.22, 0.9, 0.3, 1) forwards",
            animationDelay: "0.35s",
          }}
        >
          Let's explore <span style={{ fontStyle: "italic", color: "#D7A75C", textShadow: "0 0 20px rgba(215,167,92,0.2)" }}>the Moon, together.</span>
        </p>
        <p
          style={{
            marginTop: 16,
            maxWidth: 480,
            fontSize: 15,
            lineHeight: 1.8,
            color: "#8A8D98",
            opacity: 0,
            animation: "riseIn 0.9s cubic-bezier(0.22, 0.9, 0.3, 1) forwards",
            animationDelay: "0.5s",
          }}
        >
          Five objectives, one mission — from raw radar to a ranked landing site,
          a rover's path, and the ice waiting beneath the surface.
        </p>

        <button
          onClick={handleEnter}
          className="grain-btn"
          style={{
            marginTop: 34,
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            borderRadius: 9999,
            background: "linear-gradient(135deg, #D7A75C, #c4954a)",
            color: "#0A0B0F",
            border: "none",
            padding: "14px 34px",
            fontSize: 15,
            fontWeight: 600,
            cursor: "pointer",
            opacity: 0,
            animation: "riseIn 0.9s cubic-bezier(0.22, 0.9, 0.3, 1) forwards",
            animationDelay: "0.65s",
            letterSpacing: "0.02em",
            boxShadow: "0 4px 20px rgba(215,167,92,0.25)",
          }}
        >
          Let's begin <ArrowUpRight size={18} />
        </button>

        <div
          style={{
            marginTop: 26,
            display: "flex",
            alignItems: "center",
            gap: 16,
            fontSize: 11,
            color: "#4A4E5A",
            opacity: 0,
            animation: "riseIn 0.9s cubic-bezier(0.22, 0.9, 0.3, 1) forwards",
            animationDelay: "0.8s",
          }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Sun size={12} color="#D7A75C" /> Sunlit rim
          </span>
          <span style={{ color: "#3A3E4A" }}>·</span>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <MoonStar size={12} color="#5F98B8" /> Permanent shadow
          </span>
        </div>
      </div>
    </div>
  );
}