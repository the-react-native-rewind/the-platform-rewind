/** Static top-down hallway. Nothing animates. The cadet and crate stay faded into the void. */
export function HallwayScene() {
  return (
    <svg
      className="privacy-scene"
      viewBox="0 0 960 640"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="960" height="640" fill="#05070a" />
      <g opacity="0.55">
        {Array.from({ length: 28 }, (_, i) => (
          <line key={`v${i}`} x1={i * 36} y1="0" x2={i * 36} y2="640" stroke="#0f3a41" strokeWidth="1" />
        ))}
        {Array.from({ length: 20 }, (_, i) => (
          <line key={`h${i}`} x1="0" y1={i * 36} x2="960" y2={i * 36} stroke="#0f3a41" strokeWidth="1" />
        ))}
      </g>
      <g opacity="0.35">
        <rect x="318" y="0" width="324" height="640" fill="#0a1016" />
        <rect x="318" y="0" width="18" height="640" fill="#121826" />
        <rect x="624" y="0" width="18" height="640" fill="#121826" />
        {Array.from({ length: 16 }, (_, i) => (
          <rect key={`tile${i}`} x="348" y={i * 42} width="264" height="38" fill={i % 2 === 0 ? "#1a1512" : "#161210"} />
        ))}
        <rect x="336" y="0" width="12" height="640" fill="#0e1320" />
        <rect x="612" y="0" width="12" height="640" fill="#0e1320" />
      </g>
      {/* Faded crate further down the hall. */}
      <g opacity="0.28" transform="translate(548 168)">
        <rect x="0" y="10" width="46" height="34" fill="#553620" />
        <rect x="0" y="10" width="46" height="6" fill="#7a4f33" />
        <rect x="6" y="20" width="34" height="3" fill="#3d2c24" />
        <rect x="20" y="10" width="6" height="34" fill="#3d2c24" />
      </g>
      {/* Faded cadet, seen from above, walking the hallway. */}
      <g opacity="0.32" transform="translate(456 338)">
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
      <rect width="960" height="640" fill="url(#privacy-fade)" />
      <defs>
        <radialGradient id="privacy-fade" cx="50%" cy="48%" r="62%">
          <stop offset="0%" stopColor="#05070a" stopOpacity="0.15" />
          <stop offset="70%" stopColor="#05070a" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#05070a" stopOpacity="0.94" />
        </radialGradient>
      </defs>
    </svg>
  );
}
