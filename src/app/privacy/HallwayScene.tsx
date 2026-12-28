const GRID_X = Array.from({ length: 28 }, (_, i) => i * 36);
const GRID_Y = Array.from({ length: 20 }, (_, i) => i * 36);
const TILES = Array.from({ length: 16 }, (_, i) => i);

function HallwayArt({ cadetX, crateX, fadeId }: { cadetX: number; crateX: number; fadeId: string }) {
  return (
    <>
      <rect width="960" height="640" fill="#05070a" />
      <g opacity="0.7">
        {GRID_X.map((x) => (
          <line key={`v${x}`} x1={x} y1="0" x2={x} y2="640" stroke="#13464c" strokeWidth="1" />
        ))}
        {GRID_Y.map((y) => (
          <line key={`h${y}`} x1="0" y1={y} x2="960" y2={y} stroke="#13464c" strokeWidth="1" />
        ))}
      </g>
      <g opacity="0.62">
        <rect x="250" y="0" width="460" height="640" fill="#0c1218" />
        <rect x="250" y="0" width="28" height="640" fill="#1a2436" />
        <rect x="682" y="0" width="28" height="640" fill="#1a2436" />
        {TILES.map((i) => (
          <rect key={`tile${i}`} x="292" y={i * 42} width="376" height="38" fill={i % 2 === 0 ? "#2a211b" : "#231b16"} />
        ))}
        <rect x="278" y="0" width="14" height="640" fill="#121826" />
        <rect x="668" y="0" width="14" height="640" fill="#121826" />
      </g>
      <g opacity="0.5" transform={`translate(${crateX} 150) scale(1.35)`}>
        <rect x="0" y="10" width="46" height="34" fill="#7a4f33" />
        <rect x="0" y="10" width="46" height="6" fill="#966540" />
        <rect x="6" y="20" width="34" height="3" fill="#553620" />
        <rect x="20" y="10" width="6" height="34" fill="#553620" />
      </g>
      <g opacity="0.55" transform={`translate(${cadetX} 300) scale(1.7)`}>
        <ellipse cx="24" cy="58" rx="16" ry="6" fill="#000" opacity="0.45" />
        <rect x="14" y="40" width="8" height="14" fill="#2e3654" />
        <rect x="26" y="40" width="8" height="14" fill="#2e3654" />
        <rect x="12" y="22" width="24" height="22" fill="#ff7a33" />
        <rect x="6" y="24" width="8" height="14" fill="#d4561c" />
        <rect x="34" y="24" width="8" height="14" fill="#d4561c" />
        <rect x="12" y="4" width="24" height="20" fill="#3b2419" />
        <rect x="16" y="10" width="16" height="12" fill="#f6cfae" />
        <rect x="18" y="14" width="3" height="3" fill="#16111c" />
        <rect x="27" y="14" width="3" height="3" fill="#16111c" />
      </g>
      <rect width="960" height="640" fill={`url(#${fadeId})`} />
    </>
  );
}

/** Static top-down hallway. Nothing animates. Desktop and mobile use different crops so the figures stay in view. */
export function HallwayScene() {
  return (
    <>
      <svg
        className="privacy-scene privacy-scene-desktop"
        viewBox="0 0 960 640"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
      >
        <HallwayArt cadetX={128} crateX={792} fadeId="privacy-fade-desktop" />
        <defs>
          <radialGradient id="privacy-fade-desktop" cx="50%" cy="42%" r="70%">
            <stop offset="0%" stopColor="#05070a" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#05070a" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#05070a" stopOpacity="0.78" />
          </radialGradient>
        </defs>
      </svg>
      <svg
        className="privacy-scene privacy-scene-mobile"
        viewBox="0 0 960 640"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
      >
        <HallwayArt cadetX={338} crateX={538} fadeId="privacy-fade-mobile" />
        <defs>
          <radialGradient id="privacy-fade-mobile" cx="50%" cy="42%" r="70%">
            <stop offset="0%" stopColor="#05070a" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#05070a" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#05070a" stopOpacity="0.78" />
          </radialGradient>
        </defs>
      </svg>
    </>
  );
}
