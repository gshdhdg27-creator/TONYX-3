function MarketIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#93c5fd";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M3.5 9.5L6 5h12l2.5 4.5v9.5a1.5 1.5 0 01-1.5 1.5H5a1.5 1.5 0 01-1.5-1.5V9.5z" stroke={s} strokeWidth="1.6" strokeLinejoin="round"/>
      <path d="M3.5 9.5h17" stroke={s} strokeWidth="1.6"/>
      <path d="M9 14h6" stroke={s} strokeWidth="1.6" strokeLinecap="round"/>
      <circle cx="8" cy="7.2" r="0.9" fill={s}/>
      <circle cx="12" cy="7.2" r="0.9" fill={s}/>
      <circle cx="16" cy="7.2" r="0.9" fill={s}/>
    </svg>
  );
}
function NftIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#d8b4fe";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M12 3.5l8 4.5v8l-8 4.5-8-4.5v-8l8-4.5z" stroke={s} strokeWidth="1.6" strokeLinejoin="round"/>
      <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" stroke={s} strokeWidth="1.3" opacity="0.7"/>
      <circle cx="12" cy="12" r="2.2" stroke={s} strokeWidth="1.4"/>
    </svg>
  );
}
function InventoryIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#67e8f9";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="4" y="7" width="16" height="13" rx="2" stroke={s} strokeWidth="1.6"/>
      <path d="M9 7V5.5A3 3 0 0112 2.5a3 3 0 013 3V7" stroke={s} strokeWidth="1.6" strokeLinecap="round"/>
      <path d="M4 12h16" stroke={s} strokeWidth="1.4" opacity="0.75"/>
      <circle cx="12" cy="15.5" r="1.6" stroke={s} strokeWidth="1.4"/>
    </svg>
  );
}
function CasesIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#fcd34d";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M4 9h16v10.5a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 19.5V9z" stroke={s} strokeWidth="1.6" strokeLinejoin="round"/>
      <path d="M8 9V6.5A2.5 2.5 0 0110.5 4h3A2.5 2.5 0 0116 6.5V9" stroke={s} strokeWidth="1.6"/>
      <path d="M4 13h16" stroke={s} strokeWidth="1.4" opacity="0.7"/>
      <rect x="10.2" y="15" width="3.6" height="3.6" rx="0.6" stroke={s} strokeWidth="1.3"/>
    </svg>
  );
}
function PvpIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#fca5a5";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M7 4l3 3-6 6 2 2 6-6 3 3" stroke={s} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M17 4l-3 3 6 6-2 2-6-6-3 3" stroke={s} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.85"/>
      <circle cx="12" cy="12" r="2" stroke={s} strokeWidth="1.4"/>
      <path d="M5 19l2-2M19 19l-2-2" stroke={s} strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  );
}
function SoloIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#86efac";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="2.5" y="7" width="19" height="11" rx="3.5" stroke={s} strokeWidth="1.6"/>
      <circle cx="8.5" cy="12.5" r="1.5" fill={s}/>
      <path d="M15 11h3.5M16.75 9.25v3.5" stroke={s} strokeWidth="1.5" strokeLinecap="round"/>
      <path d="M6 7V5.5M18 7V5.5" stroke={s} strokeWidth="1.4" strokeLinecap="round" opacity="0.7"/>
    </svg>
  );
}
function BossIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#fde047";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M12 3l2.2 2.2L17 4.5l-.3 3.2L19.5 10 17 11.8l.5 3.2-2.8-.8L12 16.5l-2.7-2.3-2.8.8.5-3.2L4.5 10l2.8-2.3L7 4.5l2.8.7L12 3z" stroke={s} strokeWidth="1.5" strokeLinejoin="round"/>
      <circle cx="12" cy="10.5" r="2.4" stroke={s} strokeWidth="1.4"/>
      <path d="M9.5 19.5h5" stroke={s} strokeWidth="1.5" strokeLinecap="round"/>
      <path d="M10.5 16.5v3M13.5 16.5v3" stroke={s} strokeWidth="1.3" strokeLinecap="round" opacity="0.75"/>
    </svg>
  );
}
function CardsIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#f9a8d4";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="6.5" y="3.5" width="11" height="15" rx="1.8" stroke={s} strokeWidth="1.6" transform="rotate(-12 12 11)"/>
      <rect x="7.5" y="4.5" width="11" height="15" rx="1.8" stroke={s} strokeWidth="1.6"/>
      <path d="M10.5 9.5h5.5M10.5 12.5h4" stroke={s} strokeWidth="1.3" strokeLinecap="round" opacity="0.8"/>
      <circle cx="13" cy="16.5" r="1.1" fill={s}/>
    </svg>
  );
}
function CollectionIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#c4b5fd";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.4" stroke={s} strokeWidth="1.5"/>
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.4" stroke={s} strokeWidth="1.5"/>
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.4" stroke={s} strokeWidth="1.5"/>
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.4" stroke={s} strokeWidth="1.5"/>
      <path d="M7 7h0.01M17 7h0.01M7 17h0.01M17 17h0.01" stroke={s} strokeWidth="2.2" strokeLinecap="round"/>
    </svg>
  );
}
function ProfileIcon({ active }: { active: boolean }) {
  const s = active ? "#0f172a" : "#94a3b8";
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="8" r="3.2" stroke={s} strokeWidth="1.7"/>
      <path d="M5 19.5c0-3.2 2.8-5.2 7-5.2s7 2 7 5.2" stroke={s} strokeWidth="1.7" strokeLinecap="round"/>
      <path d="M12 4.8v0.01" stroke={s} strokeWidth="2" strokeLinecap="round"/>
      <path d="M19 12h1.5M3.5 12H5" stroke={s} strokeWidth="1.4" strokeLinecap="round" opacity="0.6"/>
    </svg>
  );
}
