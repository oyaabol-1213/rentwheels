import { useEffect, useRef, useState } from "react";

// Reveal
// Reveal
// Reveal
export default function Reveal({ children, delay = 0, className = "" }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    // Reveal
    if (!element || !("IntersectionObserver" in window)) {
      setVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect(); // only animate once
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`rw-reveal ${visible ? "is-visible" : ""} ${className}`} style={{ "--rw-delay": `${delay}ms` }}>
      {children}
    </div>
  );
}
