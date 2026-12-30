import { useEffect, useState } from "react";
const tonyxLogoSrc = "/tonyx-logo.jpg";

const CSS = `
  #sp-root{
    position:fixed;inset:0;z-index:9999;
    display:flex;flex-direction:column;align-items:center;justify-content:center;
    background:radial-gradient(circle at 50% 42%,rgba(20,60,110,.25) 0%,rgba(0,0,0,0) 55%),#000;
    overflow:hidden;
    font-family:'Segoe UI','Helvetica Neue',Arial,sans-serif;
  }
  .sp-logo-wrap{
    position:relative;
    width:min(60vw,280px);height:min(60vw,280px);
    display:flex;align-items:center;justify-content:center;
  }
  .sp-glow{
    position:absolute;width:140%;height:140%;border-radius:50%;
    background:radial-gradient(circle,rgba(58,166,255,.35) 0%,rgba(58,166,255,0) 70%);
    opacity:0;animation:spAmbient 3.2s ease-in-out .2s infinite;
  }
  @keyframes spAmbient{
    0%{opacity:0;transform:scale(.85)}20%{opacity:.55;transform:scale(1)}
    50%{opacity:.25;transform:scale(1.05)}100%{opacity:.55;transform:scale(1)}
  }
  .sp-svg{display:block;overflow:visible;width:100%;height:100%;}
  .sp-ring{
    fill:none;stroke:url(#spRingGrad);stroke-width:14;stroke-linecap:round;
    filter:drop-shadow(0 0 6px rgba(90,190,255,.9)) drop-shadow(0 0 22px rgba(40,140,255,.8));
    stroke-dasharray:880;stroke-dashoffset:880;
    animation:spDraw 1.15s cubic-bezier(.4,0,.2,1) .1s forwards;
  }
  .sp-flare{
    fill:none;stroke:#eaf6ff;stroke-width:4;stroke-linecap:round;opacity:0;
    filter:drop-shadow(0 0 8px #fff);
    stroke-dasharray:880;stroke-dashoffset:880;
    animation:spDraw 1.15s cubic-bezier(.4,0,.2,1) .1s forwards,spFlare 1.4s ease-out .1s forwards;
  }
  @keyframes spDraw{to{stroke-dashoffset:0}}
  @keyframes spFlare{0%{opacity:0}8%{opacity:1}60%{opacity:.5}100%{opacity:0}}
  .sp-breath{animation:spBreath 2.6s ease-in-out 1.3s infinite;transform-origin:center;}
  @keyframes spBreath{
    0%,100%{filter:drop-shadow(0 0 6px rgba(90,190,255,.8)) drop-shadow(0 0 18px rgba(40,140,255,.7))}
    50%{filter:drop-shadow(0 0 10px rgba(120,205,255,1)) drop-shadow(0 0 34px rgba(40,140,255,1))}
  }
  .sp-logo-img{
    position:absolute;top:50%;left:50%;width:46%;
    transform:translate(-50%,-50%) scale(.55);opacity:0;
    animation:spLogoIn .65s cubic-bezier(.2,.8,.2,1.2) 1.05s forwards;
    border-radius:50%;object-fit:cover;
  }
  @keyframes spLogoIn{
    0%{opacity:0;transform:translate(-50%,-50%) scale(.4);filter:brightness(2.5)}
    55%{opacity:1;transform:translate(-50%,-50%) scale(1.08);filter:brightness(1.6)}
    100%{opacity:1;transform:translate(-50%,-50%) scale(1);filter:brightness(1)}
  }
  .sp-wordmark{
    margin-top:28px;display:flex;align-items:baseline;letter-spacing:4px;
  }
  .sp-wordmark span{
    display:inline-block;
    font-size:clamp(28px,8vw,42px);font-weight:800;color:#fff;
    opacity:0;transform:translateY(18px);
    animation:spLetter .55s cubic-bezier(.2,.8,.2,1) forwards;
  }
  .sp-wordmark span:nth-child(1){animation-delay:1.45s}
  .sp-wordmark span:nth-child(2){animation-delay:1.58s}
  .sp-wordmark span:nth-child(3){animation-delay:1.71s}
  .sp-wordmark span:nth-child(4){animation-delay:1.84s}
  .sp-wordmark .sp-x{
    color:#3aa6ff;
    animation-delay:1.97s!important;
    text-shadow:0 0 18px rgba(58,166,255,.85);
  }
  @keyframes spLetter{to{opacity:1;transform:translateY(0)}}
  .sp-tagline{
    margin-top:10px;font-size:11px;letter-spacing:6px;color:rgba(180,210,255,.55);
    opacity:0;animation:spFadeUp .6s ease 2.15s forwards;
  }
  .sp-tagline b{color:rgba(58,166,255,.7);margin:0 4px;font-weight:400}
  .sp-track{
    margin-top:36px;width:min(70vw,220px);height:3px;border-radius:2px;
    background:rgba(255,255,255,.08);overflow:hidden;
    opacity:0;animation:spFadeUp .5s ease 2.3s forwards;
  }
  .sp-fill{
    height:100%;width:0%;border-radius:2px;
    background:linear-gradient(90deg,#1a6fff,#3aa6ff,#bfe7ff);
    box-shadow:0 0 12px rgba(58,166,255,.6);
    transition:width .25s linear;
  }
  .sp-percent{
    margin-top:10px;font-size:12px;color:rgba(180,210,255,.5);letter-spacing:1px;
    opacity:0;animation:spFadeUp .5s ease 2.6s forwards;
    text-shadow:0 0 8px rgba(94,200,255,.6);
  }
  @keyframes spFadeUp{0%{opacity:0;transform:translateY(14px)}100%{opacity:1;transform:translateY(0)}}
`;

export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let done = false;
    const start = Date.now();
    const MIN_SPLASH_MS = 900;
    const MAX_SPLASH_MS = 18000;

    const tick = () => {
      if (done) return;
      const elapsed = Date.now() - start;
      const real = (window as any).__preloadProgress ?? 0;
      setProgress(Math.min(100, real));

      const ready = (window as any).__preloadReady === true;
      const timedOut = elapsed >= MAX_SPLASH_MS;
      const minPassed = elapsed >= MIN_SPLASH_MS;

      if ((ready && minPassed) || timedOut) {
        done = true;
        setProgress(100);
        setTimeout(onDone, 350);
        return;
      }
      requestAnimationFrame(tick);
    };

    const startTimer = setTimeout(() => requestAnimationFrame(tick), 200);
    return () => {
      done = true;
      clearTimeout(startTimer);
    };
  }, [onDone]);

  return (
    <>
      <style>{CSS}</style>
      <div id="sp-root">
        <div className="sp-logo-wrap">
          <div className="sp-glow" />
          <svg className="sp-svg" viewBox="0 0 400 400">
            <defs>
              <linearGradient id="spRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#3aa6ff" />
                <stop offset="50%" stopColor="#bfe7ff" />
                <stop offset="100%" stopColor="#3aa6ff" />
              </linearGradient>
            </defs>
            <g className="sp-breath">
              <circle className="sp-ring" cx="200" cy="200" r="140" transform="rotate(-90 200 200)" />
              <circle className="sp-flare" cx="200" cy="200" r="140" transform="rotate(-90 200 200)" />
            </g>
          </svg>
          <img className="sp-logo-img" src={tonyxLogoSrc} alt="TONYX" />
        </div>

        <div className="sp-wordmark">
          <span>T</span><span>O</span><span>N</span><span>Y</span><span className="sp-x">X</span>
        </div>

        <div className="sp-tagline">
          EARN<b>•</b>PLAY<b>•</b>GROW
        </div>

        <div className="sp-track">
          <div className="sp-fill" style={{ width: `${progress}%` }} />
        </div>
        <div className="sp-percent">{Math.round(progress)}%</div>
      </div>
    </>
  );
}
