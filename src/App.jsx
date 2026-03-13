import { useState, useEffect } from 'react';
import { motion, useMotionValue, useSpring, useTransform, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';

export default function App() {
  const [winSize, setWinSize] = useState({ w: typeof window !== 'undefined' ? window.innerWidth : 1000, h: typeof window !== 'undefined' ? window.innerHeight : 1000 });
  const [isFound, setIsFound] = useState(false);
  const [zoomTarget, setZoomTarget] = useState({ x: 50, y: 50 });
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const handleResize = () => setWinSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [clickEffect, setClickEffect] = useState(null);
  const [particles, setParticles] = useState([]); // Array to store trailing petals
  const [squareZoom, setSquareZoom] = useState({ active: false, x: 0, y: 0, bgPosX: 0, bgPosY: 0, id: null });
  const [audioStarted, setAudioStarted] = useState(false);

  useEffect(() => {
    const audio = new Audio('/music.mp3');
    audio.loop = true;

    const playAudio = () => {
      audio.play().then(() => {
        setAudioStarted(true);
        window.removeEventListener('click', playAudio);
        window.removeEventListener('mousemove', playAudio);
      }).catch((err) => {
        console.log("Autoplay blocked, waiting for interaction:", err);
      });
    };

    // Attempt to play immediately
    playAudio();

    // Fallback events to trigger play on first interaction
    window.addEventListener('click', playAudio);
    window.addEventListener('mousemove', playAudio);

    return () => {
      audio.pause();
      window.removeEventListener('click', playAudio);
      window.removeEventListener('mousemove', playAudio);
    };
  }, []);

  // Dynamic Image Size loaded for perfect mapping
  const [imgSize, setImgSize] = useState({ w: 2912, h: 1632 }); // Default based on findyou.png

  useEffect(() => {
    const img = new Image();
    img.src = '/findyou.png';
    img.onload = () => {
      setImgSize({ w: img.naturalWidth, h: img.naturalHeight });
    };
  }, []);

  const cursorX = useMotionValue(winSize.w / 2);
  const cursorY = useMotionValue(winSize.h / 2);

  // Panning background logic (-15px to 15px max)
  const bgPanX = useTransform(cursorX, [0, winSize.w], [15, -15]);
  const bgPanY = useTransform(cursorY, [0, winSize.h], [15, -15]);
  const smoothBgX = useSpring(bgPanX, { stiffness: 100, damping: 30 });
  const smoothBgY = useSpring(bgPanY, { stiffness: 100, damping: 30 });

  const containerW = winSize.w * 1.1;
  const containerH = winSize.h * 1.1;
  const imgRatio = imgSize.w / imgSize.h;
  const containerRatio = containerW / containerH;

  let renderW, renderH;
  if (containerRatio > imgRatio) {
    renderW = containerW;
    renderH = containerW / imgRatio;
  } else {
    renderH = containerH;
    renderW = containerH * imgRatio;
  }

  const offsetX = (renderW - containerW) / 2;
  const offsetY = (renderH - containerH) / 2;

  useEffect(() => {
    let lastTime = Date.now();
    let lastX = cursorX.get();
    let lastY = cursorY.get();

    const onMouseMove = (e) => {
      cursorX.set(e.clientX);
      cursorY.set(e.clientY);

      const now = Date.now();
      const dist = Math.hypot(e.clientX - lastX, e.clientY - lastY);

      // Create a petal particle more frequently (every 20ms and 10px moved)
      if (now - lastTime > 20 && dist > 10) {
        const newParticle = {
          id: now + Math.random(),
          x: e.clientX,
          y: e.clientY,
          // Brighter, more saturated colors
          color: ['#ff66b2', '#ff9933', '#ffea00', '#ffb6c1'][Math.floor(Math.random() * 4)],
          // Larger size (12 to 24px)
          size: Math.random() * 12 + 12,
          angle: Math.random() * 360,
          driftX: (Math.random() - 0.5) * 80 // more dramatic drift
        };
        // Allow up to 40 particles for a denser trail
        setParticles(prev => [...prev.slice(-39), newParticle].filter(Boolean));
        lastTime = now;
        lastX = e.clientX;
        lastY = e.clientY;
      }
    };
    window.addEventListener('mousemove', onMouseMove);
    return () => window.removeEventListener('mousemove', onMouseMove);
  }, [cursorX, cursorY]);

  const [manualScale, setManualScale] = useState(1);

  useEffect(() => {
    const handleWheel = (e) => {
      if (isFound) return; // Disable manual zoom after finding the target

      e.preventDefault();
      const zoomSpeed = 0.001;
      const delta = -e.deltaY;

      setManualScale(prev => {
        const next = prev + delta * zoomSpeed;
        return Math.min(Math.max(next, 1), 10); // Clamp between 1x and 10x
      });
    };

    window.addEventListener('wheel', handleWheel, { passive: false });
    return () => window.removeEventListener('wheel', handleWheel);
  }, [isFound]);

  const handleClick = (e) => {
    if (isFound) return;

    const currentX = e.clientX;
    const currentY = e.clientY;

    // Set click effect coordinates
    setClickEffect({ x: currentX, y: currentY, id: Date.now() });

    const percentX = (currentX / winSize.w) * 100;
    const percentY = (currentY / winSize.h) * 100;

    console.log(`Clicked! x: ${percentX.toFixed(2)}%, y: ${percentY.toFixed(2)}%`);

    // Define target area
    const TARGET_X = 65;
    const TARGET_Y = 40;
    const RADIUS = 8; // 8% radius of screen

    const dist = Math.sqrt(Math.pow(percentX - TARGET_X, 2) + Math.pow(percentY - TARGET_Y, 2));

    if (dist <= RADIUS) {
      setIsFound(true);
      confetti({
        particleCount: 200,
        spread: 90,
        origin: { y: 0.6 },
        colors: ['#ff99cc', '#ffcc99', '#ffff99', '#99ffcc']
      });
      // Do a large zoom right into the target area
      setManualScale(1); // Reset manual zoom on win
      setScale(5);
      setZoomTarget({ x: TARGET_X, y: TARGET_Y });
    } else {
      // Instead of global zoom, trigger the square magnifier at clicked spot
      const isMobile = winSize.w < 640;
      const MAG_SIZE = isMobile ? 180 : 240;
      const HALF_MAG = MAG_SIZE / 2;
      const ZOOM_POWER = 2.5;

      // Clamp the display coordinates so the box stays on screen
      const clampedX = Math.min(Math.max(currentX, HALF_MAG), winSize.w - HALF_MAG);
      const clampedY = Math.min(Math.max(currentY, HALF_MAG), winSize.h - HALF_MAG);

      // Calculate background mapping for the magnifying glass
      // Note: We use the actual clicked coordinates for mapping to show the right part
      const xInContainer = currentX + winSize.w * 0.05;
      const xInImage = xInContainer + offsetX;
      const magBgPosX = -(xInImage * ZOOM_POWER) + HALF_MAG;

      const yInContainer = currentY + winSize.h * 0.05;
      const yInImage = yInContainer + offsetY;
      const magBgPosY = -(yInImage * ZOOM_POWER) + HALF_MAG;

      const newSquareZoomId = Date.now();
      setSquareZoom({
        active: true,
        x: clampedX,
        y: clampedY,
        bgPosX: magBgPosX,
        bgPosY: magBgPosY,
        size: MAG_SIZE,
        id: newSquareZoomId
      });

      // Hide the square zoom after a short delay
      setTimeout(() => {
        setSquareZoom(prev => prev && prev.id === newSquareZoomId ? { ...prev, active: false } : prev);
      }, 1200);
    }
  };

  const imgUrl = '/findyou.png';

  const scaledBgX = useTransform(smoothBgX, v => v * manualScale);
  const scaledBgY = useTransform(smoothBgY, v => v * manualScale);

  return (
    <div
      className="relative w-screen h-screen bg-[#fff0f5] overflow-hidden"
      onClick={handleClick}
      style={{ cursor: 'zoom-in' }} // Change cursor to magnifying glass
    >
      {/* Panning & Zooming Background */}
      <motion.div
        className="absolute w-[110%] h-[110%] -left-[5%] -top-[5%]"
        style={{ x: scaledBgX, y: scaledBgY }}
        animate={{
          scale: scale * manualScale,
          transformOrigin: `${zoomTarget.x}% ${zoomTarget.y}%`
        }}
        transition={{
          scale: { type: "spring", damping: 20, stiffness: 100 },
          default: { type: "spring", damping: 15, stiffness: 80 }
        }}
      >
        <div
          className="w-full h-full pointer-events-none"
          style={{
            backgroundImage: `url(${imgUrl})`,
            backgroundSize: 'contain',
            backgroundRepeat: 'no-repeat',
            backgroundPosition: 'center'
          }}
        />
      </motion.div>

      {/* Flower Petal Particle Trail */}
      <AnimatePresence>
        {particles.map((p) => (
          <motion.div
            key={p.id}
            className="fixed pointer-events-none z-30"
            style={{
              left: p.x,
              top: p.y,
              backgroundColor: p.color,
              width: p.size,
              height: p.size,
              borderRadius: "0 50% 50% 50%", // petal shape
              boxShadow: "0 2px 4px rgba(0,0,0,0.15)"
            }}
            initial={{ scale: 0, opacity: 1, rotate: p.angle, x: "-50%", y: "-50%" }}
            animate={{
              scale: 2,
              opacity: 0,
              x: `calc(-50% + ${p.driftX}px)`,
              y: `calc(-50% + ${Math.random() * 60 + 40}px)`,
              rotate: p.angle + 180
            }}
            transition={{ duration: 1.5, ease: "easeOut" }}
            onAnimationComplete={() => {
              setParticles(prev => prev.filter(particle => particle.id !== p.id));
            }}
          />
        ))}
      </AnimatePresence>

      {/* Click Impact Effect (Ping Animation) */}
      {clickEffect && (
        <motion.div
          key={clickEffect.id}
          className="fixed pointer-events-none z-40 rounded-full border-4 border-pink-500 shadow-[0_0_20px_rgba(236,72,153,0.6)]"
          style={{
            left: clickEffect.x,
            top: clickEffect.y,
            x: "-50%",
            y: "-50%",
            width: 80,
            height: 80,
          }}
          initial={{ scale: 0.2, opacity: 1, borderWidth: "8px" }}
          animate={{ scale: 2.5, opacity: 0, borderWidth: "1px" }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          onAnimationComplete={() => setClickEffect(null)}
        />
      )}

      {/* Click Inner Dot Effect */}
      {clickEffect && (
        <motion.div
          key={`dot-${clickEffect.id}`}
          className="fixed pointer-events-none z-40 rounded-full bg-pink-500"
          style={{
            left: clickEffect.x,
            top: clickEffect.y,
            x: "-50%",
            y: "-50%",
            width: 12,
            height: 12,
          }}
          initial={{ scale: 0, opacity: 1 }}
          animate={{ scale: 1, opacity: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
      )}

      {/* Square Local Magnifier effect on click */}
      <AnimatePresence>
        {squareZoom.active && (
          <motion.div
            key={squareZoom.id}
            className="fixed pointer-events-none z-50 rounded-2xl border-4 border-pink-400 border-dashed shadow-2xl overflow-hidden shadow-pink-200/50 bg-[#fff0f5]/20 backdrop-blur-[1px]"
            style={{
              left: squareZoom.x,
              top: squareZoom.y,
              x: "-50%",
              y: "-50%",
              width: squareZoom.size || 240,
              height: squareZoom.size || 240,
            }}
            initial={{ scale: 0, opacity: 0, rotate: -10 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            exit={{ scale: 0, opacity: 0, rotate: 10 }}
            transition={{ type: "spring", damping: 15, stiffness: 200 }}
          >
            <div
              className="absolute top-0 left-0 w-full h-full pointer-events-none opacity-100"
              style={{
                backgroundImage: `url(${imgUrl})`,
                backgroundSize: `${renderW * 2.5}px ${renderH * 2.5}px`,
                backgroundRepeat: "no-repeat",
                backgroundPositionX: `${squareZoom.bgPosX}px`,
                backgroundPositionY: `${squareZoom.bgPosY}px`
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Success Modal */}
      {isFound && (
        <div className="fixed inset-x-0 bottom-10 z-50 flex items-end justify-center p-4 pointer-events-none bg-black/10 backdrop-blur-[1px]">
          <motion.div
            initial={{ y: 50, scale: 0.8, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            transition={{ type: 'spring', damping: 20, stiffness: 300, delay: 0.5 }}
            className="bg-white/95 backdrop-blur-md px-10 py-6 rounded-3xl shadow-[0_10px_40px_-10px_rgba(236,72,153,0.5)] border-2 border-pink-200 flex flex-col items-center pointer-events-auto max-w-sm w-full"
          >
            <motion.div
              animate={{ y: [0, -5, 0] }}
              transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
              className="text-5xl mb-3"
            >
              🐱✨
            </motion.div>
            <h2 className="text-2xl font-black text-pink-500 mb-1 font-['Inter']">찾았다!</h2>
            <p className="text-pink-400 font-medium text-sm mb-4 text-center">축하해요! 대상을 완벽하게 발견했습니다.</p>
            <div className="flex flex-col gap-3 w-full mt-6">
              <a
                href="https://bol4.bstage.in/home"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 bg-pink-500 hover:bg-pink-600 text-white font-bold rounded-xl transition-colors shadow-lg shadow-pink-500/30 text-center"
              >
                보상 수령하러 가기 🚀
              </a>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsFound(false);
                  setScale(1);
                }}
                className="w-full py-3 bg-white border-2 border-pink-200 text-pink-400 font-bold rounded-xl hover:bg-pink-50 transition-colors"
              >
                닫기
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
