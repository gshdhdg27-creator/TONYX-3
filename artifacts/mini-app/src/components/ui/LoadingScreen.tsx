import { useEffect, useState } from "react";

export default function LoadingScreen() {
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("Загрузка моделей...");

  useEffect(() => {
    // Listen for model loading progress
    const onProgress = (e: CustomEvent) => {
      const { loaded, total } = e.detail;
      const pct = total > 0 ? Math.round((loaded / total) * 100) : 0;
      setProgress(pct);
      if (pct >= 100) setStatus("Готово!");
    };
    window.addEventListener("model-progress", onProgress as EventListener);
    return () => window.removeEventListener("model-progress", onProgress as EventListener);
  }, []);

  return (
    <div style={{
      position: "fixed", inset: 0, background: "#0a0a12",
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
      zIndex: 9999,
    }}>
      <div style={{ fontSize: 28, fontWeight: 900, color: "#f1f1f8", marginBottom: 24, letterSpacing: 2 }}>
        TONYX
      </div>
      <div style={{ width: 200, height: 4, background: "rgba(255,255,255,0.1)", borderRadius: 2, overflow: "hidden" }}>
        <div style={{
          width: `${progress}%`, height: "100%",
          background: "linear-gradient(90deg, #7c3aed, #a855f7)",
          transition: "width 0.2s",
        }} />
      </div>
      <div style={{ marginTop: 12, fontSize: 12, color: "#606080" }}>
        {status} {progress}%
      </div>
    </div>
  );
}
