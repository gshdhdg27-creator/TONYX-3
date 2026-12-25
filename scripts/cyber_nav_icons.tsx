function MarketIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#bfdbfe";
  const a = active ? "#1e3a8a" : "#60a5fa";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M3.5 10.2h17v9.2A1.6 1.6 0 0118.9 21H5.1A1.6 1.6 0 013.5 19.4v-9.2z" fill={s}/>
      <path d="M3 10.2L5.5 5.2A1.5 1.5 0 016.9 4.4h10.2a1.5 1.5 0 011.4.8L21 10.2H3z" fill={s} opacity="0.7"/>
      <path d="M8.5 15.2h7" stroke={a} strokeWidth="2" strokeLinecap="round"/>
      <circle cx="8" cy="7.2" r="1.15" fill={a}/>
      <circle cx="12" cy="7.2" r="1.15" fill={a}/>
      <circle cx="16" cy="7.2" r="1.15" fill={a}/>
    </svg>
  );
}
function NftIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#e9d5ff";
  const a = active ? "#6b21a8" : "#c084fc";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M12 2.8l8.2 4.7v9L12 21.2 3.8 16.5v-9L12 2.8z" fill={s}/>
      <path d="M12 7.6l4 2.3v4.6l-4 2.3-4-2.3V9.9l4-2.3z" fill={a}/>
      <circle cx="12" cy="12.2" r="1.35" fill={s}/>
      <circle cx="12" cy="12.2" r="0.55" fill={a}/>
    </svg>
  );
}
function InventoryIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#a5f3fc";
  const a = active ? "#0e7490" : "#22d3ee";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M4.5 8h15v10.8A1.7 1.7 0 0117.8 20.5H6.2A1.7 1.7 0 014.5 18.8V8z" fill={s}/>
      <path d="M8 8V6.4A4 4 0 0112 2.4a4 4 0 014 4V8" stroke={s} strokeWidth="2" strokeLinecap="round"/>
      <circle cx="12" cy="14.2" r="2.35" fill={a}/>
      <circle cx="12" cy="14.2" r="0.85" fill={s}/>
    </svg>
  );
}
function CasesIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#fde68a";
  const a = active ? "#a16207" : "#fbbf24";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M3.5 9h17v10.5A1.7 1.7 0 0118.8 21.2H5.2A1.7 1.7 0 013.5 19.5V9z" fill={s}/>
      <path d="M8 9V6.5A2.5 2.5 0 0110.5 4h3A2.5 2.5 0 0116 6.5V9" stroke={s} strokeWidth="2" strokeLinecap="round"/>
      <path d="M3.5 12.8h17" stroke={a} strokeWidth="1.8"/>
      <rect x="10.2" y="14.4" width="3.6" height="3.6" rx="0.8" fill={a}/>
      <circle cx="12" cy="16.2" r="0.7" fill={s}/>
    </svg>
  );
}
function PvpIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#fecaca";
  const a = active ? "#991b1b" : "#f87171";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M7.5 3.8L4.2 7.1l7.2 7.2 1.8-1.8L7.5 3.8z" fill={s}/>
      <path d="M16.5 3.8l3.3 3.3-7.2 7.2-1.8-1.8L16.5 3.8z" fill={s} opacity="0.82"/>
      <path d="M8.8 17.2l-3.6 3.2M15.2 17.2l3.6 3.2" stroke={s} strokeWidth="1.9" strokeLinecap="round"/>
      <circle cx="12" cy="12.2" r="2.5" fill={a}/>
      <circle cx="12" cy="12.2" r="0.95" fill={s}/>
    </svg>
  );
}
function SoloIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#bbf7d0";
  const a = active ? "#166534" : "#4ade80";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="2.2" y="7" width="19.6" height="11" rx="3.6" fill={s}/>
      <circle cx="8" cy="12.5" r="2" fill={a}/>
      <path d="M14.6 10.4h3.6M16.4 8.6v3.6" stroke={a} strokeWidth="2" strokeLinecap="round"/>
      <path d="M6 7V5.2M18 7V5.2" stroke={s} strokeWidth="1.8" strokeLinecap="round" opacity="0.75"/>
    </svg>
  );
}
function BossIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#fef08a";
  const a = active ? "#a16207" : "#facc15";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M4.8 9L6.8 4.8l2.8 1.8L12 3.6l2.4 3 2.8-1.8L19.2 9l-1.5 1.3.7 4.4-3.6-.5L12 16.4l-2.8-2.2-3.6.5.7-4.4L4.8 9z" fill={s}/>
      <circle cx="12" cy="10.4" r="2.6" fill={a}/>
      <circle cx="12" cy="10.4" r="1" fill={s}/>
      <path d="M9.2 19h5.6" stroke={s} strokeWidth="2" strokeLinecap="round"/>
    </svg>
  );
}
function CardsIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#fbcfe8";
  const a = active ? "#9d174d" : "#f472b6";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="4.8" y="3.6" width="10.6" height="14.6" rx="1.7" fill={s} opacity="0.55" transform="rotate(-12 10.1 10.9)"/>
      <rect x="7" y="4.2" width="10.6" height="14.6" rx="1.7" fill={s}/>
      <path d="M9.8 8.8h5M9.8 11.8h3.6" stroke={a} strokeWidth="1.8" strokeLinecap="round"/>
      <circle cx="12.4" cy="15.4" r="1.35" fill={a}/>
    </svg>
  );
}
function CollectionIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#ddd6fe";
  const a = active ? "#6d28d9" : "#a78bfa";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="3" y="3" width="8" height="8" rx="1.8" fill={s}/>
      <rect x="13" y="3" width="8" height="8" rx="1.8" fill={s} opacity="0.75"/>
      <rect x="3" y="13" width="8" height="8" rx="1.8" fill={s} opacity="0.75"/>
      <rect x="13" y="13" width="8" height="8" rx="1.8" fill={s}/>
      <circle cx="7" cy="7" r="1.35" fill={a}/>
      <circle cx="17" cy="17" r="1.35" fill={a}/>
    </svg>
  );
}
function ProfileIcon({ active }: { active: boolean }) {
  const s = active ? "#0f172a" : "#e2e8f0";
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="8" r="3.6" fill={s}/>
      <path d="M4.8 19.8c0-3.5 3.1-5.6 7.2-5.6s7.2 2.1 7.2 5.6" fill={s}/>
      <circle cx="12" cy="8" r="1.25" fill={active ? "#f8fafc" : "#1e293b"} opacity={active ? 0.95 : 0.4}/>
    </svg>
  );
}
