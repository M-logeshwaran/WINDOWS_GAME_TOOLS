import React, { useState, useEffect } from "react";
import { ControllerPrompt, type ControllerPromptStyle } from "../controller/ControllerPrompt";
import { ControllerManager, type ControllerAction } from "../controller/ControllerManager";

interface ArtworkViewerProps {
  imageSrc: string;
  title: string;
  onClose: () => void;
  promptStyle?: ControllerPromptStyle;
  controllerManager?: ControllerManager;
}

export const ArtworkViewer: React.FC<ArtworkViewerProps> = ({
  imageSrc,
  title,
  onClose,
  promptStyle = "xbox",
  controllerManager,
}) => {
  const [scale, setScale] = useState(1.0);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);

  useEffect(() => {
    if (!controllerManager) return;
    const unsubscribe = controllerManager.onAction(({ action }: { action: ControllerAction }) => {
      if (action === "SCROLL_UP") {
        setScale((s) => Math.min(3.5, s + 0.25));
      } else if (action === "SCROLL_DOWN") {
        setScale((s) => Math.max(0.8, s - 0.25));
      } else if (action === "NAV_UP") {
        setPanY((y) => y + 40);
      } else if (action === "NAV_DOWN") {
        setPanY((y) => y - 40);
      } else if (action === "NAV_LEFT") {
        setPanX((x) => x + 40);
      } else if (action === "NAV_RIGHT") {
        setPanX((x) => x - 40);
      } else if (action === "BACK") {
        onClose();
      }
    });
    return () => unsubscribe();
  }, [controllerManager, onClose]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (e.deltaY < 0) {
      setScale((s) => Math.min(3.5, s + 0.2));
    } else {
      setScale((s) => Math.max(0.8, s - 0.2));
    }
  };

  return (
    <div id="artwork-viewer" className="art-modal-overlay" onWheel={handleWheel}>
      <div className="art-backdrop" onClick={onClose} />
      <div className="art-header">
        <h3 className="art-title">{title} — Artwork Inspection</h3>
        <button className="btn btn-ghost" onClick={onClose}>✕ Close</button>
      </div>

      <div className="art-viewport">
        <img
          src={imageSrc}
          alt={title}
          className="art-img"
          style={{
            transform: `translate(${panX}px, ${panY}px) scale(${scale})`,
            transition: "transform 120ms ease-out",
          }}
        />
      </div>

      <div className="art-footer-prompts">
        <span><ControllerPrompt action="SCROLL_UP" style={promptStyle} /> Analog Stick UP / RT: Zoom In ({(scale * 100).toFixed(0)}%)</span>
        <span><ControllerPrompt action="SCROLL_DOWN" style={promptStyle} /> Analog Stick DOWN / LT: Zoom Out</span>
        <span><ControllerPrompt action="NAV_LEFT" style={promptStyle} /> Pan Image</span>
        <span><ControllerPrompt action="BACK" style={promptStyle} /> Close</span>
      </div>
    </div>
  );
};
