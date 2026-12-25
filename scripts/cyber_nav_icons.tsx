function MarketIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#67e8f9";
  const g = active ? "rgba(11,16,32,0.25)" : "rgba(34,211,238,0.55)";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M5 8.5h14v10H5z" stroke={g} strokeWidth="3" opacity="0.3"/>
      <path d="M5 8.5h14v10H5z" stroke={s} strokeWidth="1.7"/>
      <path d="M5 8.5L7.2 4.5h9.6L19 8.5" stroke={s} strokeWidth="1.7" strokeLinejoin="round"/>
      <path d="M9.5 13.5h5" stroke={s} strokeWidth="1.8" strokeLinecap="round"/>
      <circle cx="12" cy="6.4" r="1" fill={s}/>
    </svg>
  );
}
function NftIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#e879f9";
  const g = active ? "rgba(11,16,32,0.2)" : "rgba(232,121,249,0.5)";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M12 3.2l7.5 4.3v8.6L12 20.4l-7.5-4.3V7.5L12 3.2z" stroke={g} strokeWidth="3.2" opacity="0.3" strokeLinejoin="round"/>
      <path d="M12 3.2l7.5 4.3v8.6L12 20.4l-7.5-4.3V7.5L12 3.2z" stroke={s} strokeWidth="1.7" strokeLinejoin="round"/>
      <path d="M12 8.2v7.6M8.2 10.4l7.6 4.4M8.2 14.8l7.6-4.4" stroke={s} strokeWidth="1.35" opacity="0.9"/>
    </svg>
  );
}
function InventoryIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#22d3ee";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="4.5" y="7.5" width="15" height="12" rx="1.2" stroke={s} strokeWidth="1.7" opacity="0.35"/>
      <rect x="4.5" y="7.5" width="15" height="12" rx="1.2" stroke={s} strokeWidth="1.7"/>
      <path d="M8.5 7.5V6a3.5 3.5 0 017 0v1.5" stroke={s} strokeWidth="1.7"/>
      <path d="M4.5 12h15" stroke={s} strokeWidth="1.4" opacity="0.7"/>
      <circle cx="12" cy="15.2" r="1.6" stroke={s} strokeWidth="1.5"/>
      <circle cx="12" cy="15.2" r="0.45" fill={s}/>
    </svg>
  );
}
function CasesIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#fbbf24";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M4 9.2h16v10.3H4z" stroke={s} strokeWidth="3" opacity="0.28"/>
      <path d="M4 9.2h16v10.3H4z" stroke={s} strokeWidth="1.7"/>
      <path d="M8.2 9.2V6.8A2.3 2.3 0 0110.5 4.5h3A2.3 2.3 0 0115.8 6.8v2.4" stroke={s} strokeWidth="1.7"/>
      <path d="M4 13h16" stroke={s} strokeWidth="1.4" opacity="0.75"/>
      <rect x="10.4" y="14.6" width="3.2" height="3.2" stroke={s} strokeWidth="1.4"/>
      <circle cx="12" cy="16.2" r="0.55" fill={s}/>
    </svg>
  );
}
function PvpIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#fb7185";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="8.2" stroke={s} strokeWidth="1.5" opacity="0.35"/>
      <circle cx="12" cy="12" r="8.2" stroke={s} strokeWidth="1.5"/>
      <circle cx="12" cy="12" r="2.2" stroke={s} strokeWidth="1.6"/>
      <path d="M12 3.8v3.2M12 17v3.2M3.8 12h3.2M17 12h3.2" stroke={s} strokeWidth="1.6" strokeLinecap="round"/>
      <circle cx="12" cy="12" r="0.7" fill={s}/>
    </svg>
  );
}
function SoloIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#4ade80";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M12 3.5l2.2 6.2H21l-5.2 4 2 6.3L12 16.2 6.2 20l2-6.3L3 9.7h6.8L12 3.5z" stroke={s} strokeWidth="2.8" opacity="0.28" strokeLinejoin="round"/>
      <path d="M12 3.5l2.2 6.2H21l-5.2 4 2 6.3L12 16.2 6.2 20l2-6.3L3 9.7h6.8L12 3.5z" stroke={s} strokeWidth="1.55" strokeLinejoin="round"/>
      <circle cx="12" cy="11.2" r="1.1" fill={s}/>
    </svg>
  );
}
function BossIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#facc15";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M12 4.2L14.8 9.5 20.5 10.2 16.2 14.2 17.4 19.8 12 17 6.6 19.8 7.8 14.2 3.5 10.2 9.2 9.5 12 4.2z" stroke={s} strokeWidth="2.9" opacity="0.28" strokeLinejoin="round"/>
      <path d="M12 4.2L14.8 9.5 20.5 10.2 16.2 14.2 17.4 19.8 12 17 6.6 19.8 7.8 14.2 3.5 10.2 9.2 9.5 12 4.2z" stroke={s} strokeWidth="1.55" strokeLinejoin="round"/>
      <circle cx="12" cy="12" r="1.2" fill={s}/>
    </svg>
  );
}
function CardsIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#f472b6";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="7.2" y="4" width="9.6" height="13.6" rx="1.2" stroke={s} strokeWidth="1.6" transform="rotate(-18 12 10.8)" opacity="0.45"/>
      <rect x="7.2" y="4.8" width="9.6" height="13.6" rx="1.2" stroke={s} strokeWidth="2.8" opacity="0.25"/>
      <rect x="7.2" y="4.8" width="9.6" height="13.6" rx="1.2" stroke={s} strokeWidth="1.65"/>
      <path d="M10 9.2h4M10 12h2.8" stroke={s} strokeWidth="1.5" strokeLinecap="round"/>
      <circle cx="12" cy="15.4" r="1" fill={s}/>
    </svg>
  );
}
function CollectionIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#a78bfa";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="3.5" y="3.5" width="7" height="7" rx="1" stroke={s} strokeWidth="1.65"/>
      <rect x="13.5" y="3.5" width="7" height="7" rx="1" stroke={s} strokeWidth="1.65" opacity="0.7"/>
      <rect x="3.5" y="13.5" width="7" height="7" rx="1" stroke={s} strokeWidth="1.65" opacity="0.7"/>
      <rect x="13.5" y="13.5" width="7" height="7" rx="1" stroke={s} strokeWidth="1.65"/>
      <circle cx="7" cy="7" r="1.15" fill={s}/>
      <circle cx="17" cy="17" r="1.15" fill={s}/>
      <path d="M7 17h0.01M17 7h0.01" stroke={s} strokeWidth="2.2" strokeLinecap="round"/>
    </svg>
  );
}
function ProfileIcon({ active }: { active: boolean }) {
  const s = active ? "#0f172a" : "#e2e8f0";
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="8.2" r="3.4" stroke={s} strokeWidth="1.75"/>
      <path d="M5 19.2c0-3.2 2.9-5.2 7-5.2s7 2 7 5.2" stroke={s} strokeWidth="1.75" strokeLinecap="round"/>
      <circle cx="12" cy="8.2" r="1.1" fill={s} opacity={active ? 0.9 : 0.85}/>
      <path d="M18.8 12.2h1.6M3.6 12.2h1.6" stroke={s} strokeWidth="1.4" strokeLinecap="round" opacity="0.55"/>
    </svg>
  );
}
