function MarketIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#93c5fd";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M4 10.5h16v8.2A1.8 1.8 0 0118.2 20.5H5.8A1.8 1.8 0 014 18.7v-8.2z" fill={s} opacity="0.92"/>
      <path d="M3.2 10.5L5.6 5.8A1.6 1.6 0 017.05 5h9.9a1.6 1.6 0 011.45.8L20.8 10.5H3.2z" fill={s} opacity="0.55"/>
      <path d="M9.2 15.2h5.6" stroke={active ? "#1e3a8a" : "#1e40af"} strokeWidth="1.7" strokeLinecap="round"/>
      <circle cx="12" cy="7.6" r="1.15" fill={active ? "#1e3a8a" : "#1e40af"}/>
    </svg>
  );
}
function NftIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#d8b4fe";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M12 3.2l7.8 4.5v8.6L12 20.8 4.2 16.3V7.7L12 3.2z" fill={s} opacity="0.9"/>
      <path d="M12 8.2l3.6 2.1v4.2L12 16.6l-3.6-2.1V10.3L12 8.2z" fill={active ? "#5b21b6" : "#6b21a8"} opacity="0.95"/>
      <circle cx="12" cy="12.2" r="1.2" fill={s}/>
    </svg>
  );
}
function InventoryIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#67e8f9";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M5 8.2h14v10.3A1.8 1.8 0 0117.2 20.3H6.8A1.8 1.8 0 015 18.5V8.2z" fill={s} opacity="0.92"/>
      <path d="M8.2 8.2V6.6A3.8 3.8 0 0112 2.8a3.8 3.8 0 013.8 3.8v1.6" stroke={s} strokeWidth="1.8" strokeLinecap="round"/>
      <circle cx="12" cy="14.4" r="2" fill={active ? "#0e7490" : "#155e75"}/>
      <circle cx="12" cy="14.4" r="0.7" fill={s}/>
    </svg>
  );
}
function CasesIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#fcd34d";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M3.8 9h16.4v10.2A1.8 1.8 0 0118.4 21H5.6A1.8 1.8 0 013.8 19.2V9z" fill={s} opacity="0.92"/>
      <path d="M8.2 9V6.6A2.4 2.4 0 0110.6 4.2h2.8A2.4 2.4 0 0115.8 6.6V9" stroke={s} strokeWidth="1.8" strokeLinecap="round"/>
      <path d="M3.8 12.6h16.4" stroke={active ? "#92400e" : "#a16207"} strokeWidth="1.5"/>
      <rect x="10.4" y="14.4" width="3.2" height="3.2" rx="0.7" fill={active ? "#92400e" : "#a16207"}/>
    </svg>
  );
}
function PvpIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#fca5a5";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M8.2 4.2L5 7.4l6.6 6.6 1.6-1.6L8.2 4.2z" fill={s} opacity="0.95"/>
      <path d="M15.8 4.2L19 7.4l-6.6 6.6-1.6-1.6L15.8 4.2z" fill={s} opacity="0.75"/>
      <path d="M9.2 16.8l-3.4 3M14.8 16.8l3.4 3" stroke={s} strokeWidth="1.7" strokeLinecap="round"/>
      <circle cx="12" cy="12.2" r="2.1" fill={active ? "#7f1d1d" : "#991b1b"}/>
      <circle cx="12" cy="12.2" r="0.75" fill={s}/>
    </svg>
  );
}
function SoloIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#86efac";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="2.6" y="7.2" width="18.8" height="10.6" rx="3.4" fill={s} opacity="0.92"/>
      <circle cx="8.2" cy="12.5" r="1.7" fill={active ? "#14532d" : "#166534"}/>
      <path d="M14.8 10.6h3.2M16.4 9v3.2" stroke={active ? "#14532d" : "#166534"} strokeWidth="1.7" strokeLinecap="round"/>
      <path d="M6.2 7.2V5.6M17.8 7.2V5.6" stroke={s} strokeWidth="1.5" strokeLinecap="round" opacity="0.7"/>
    </svg>
  );
}
function BossIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#fde047";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M5.2 9.2L7 5.5l2.6 1.6L12 4.2l2.4 2.9 2.6-1.6 1.8 3.7-1.4 1.2.6 4.2-3.4-.4L12 16.2l-2.6-1.8-3.4.4.6-4.2-1.4-1.2z" fill={s} opacity="0.92"/>
      <circle cx="12" cy="10.6" r="2.3" fill={active ? "#854d0e" : "#a16207"}/>
      <circle cx="12" cy="10.6" r="0.85" fill={s}/>
      <path d="M9.6 18.8h4.8" stroke={s} strokeWidth="1.7" strokeLinecap="round"/>
    </svg>
  );
}
function CardsIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#f9a8d4";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="5.2" y="4" width="10.2" height="14.2" rx="1.6" fill={s} opacity="0.55" transform="rotate(-14 10.3 11.1)"/>
      <rect x="7.2" y="4.6" width="10.2" height="14.2" rx="1.6" fill={s} opacity="0.95"/>
      <path d="M10 9.2h4.6M10 12h3.4" stroke={active ? "#9d174d" : "#9f1239"} strokeWidth="1.5" strokeLinecap="round"/>
      <circle cx="12.4" cy="15.6" r="1.15" fill={active ? "#9d174d" : "#9f1239"}/>
    </svg>
  );
}
function CollectionIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#c4b5fd";
  const d = active ? "#5b21b6" : "#6d28d9";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="3.4" y="3.4" width="7.4" height="7.4" rx="1.6" fill={s} opacity="0.95"/>
      <rect x="13.2" y="3.4" width="7.4" height="7.4" rx="1.6" fill={s} opacity="0.7"/>
      <rect x="3.4" y="13.2" width="7.4" height="7.4" rx="1.6" fill={s} opacity="0.7"/>
      <rect x="13.2" y="13.2" width="7.4" height="7.4" rx="1.6" fill={s} opacity="0.95"/>
      <circle cx="7.1" cy="7.1" r="1.1" fill={d}/>
      <circle cx="16.9" cy="16.9" r="1.1" fill={d}/>
    </svg>
  );
}
function ProfileIcon({ active }: { active: boolean }) {
  const s = active ? "#0f172a" : "#94a3b8";
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="8.2" r="3.4" fill={s}/>
      <path d="M5.2 19.6c0-3.3 2.9-5.4 6.8-5.4s6.8 2.1 6.8 5.4" fill={s} opacity="0.9"/>
      <circle cx="12" cy="8.2" r="1.15" fill={active ? "#e2e8f0" : "#1e293b"} opacity={active ? 0.9 : 0.35}/>
    </svg>
  );
}
