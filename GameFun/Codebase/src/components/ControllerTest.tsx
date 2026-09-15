import { useState, useEffect } from "react";
import type { ControllerManager, ControllerSnapshot } from "../controller/ControllerManager";
import { type ControllerPromptStyle } from "../controller/ControllerPrompt";

type Props = {
  controllerManager: ControllerManager;
  promptStyle: ControllerPromptStyle;
  onTestVibration: () => void;
};

export function ControllerTest({ controllerManager, promptStyle, onTestVibration }: Props) {
  const [snapshot, setSnapshot] = useState<ControllerSnapshot>(() => ({
    connected: false,
    index: null,
    id: "",
    axes: [],
    buttons: [],
    buttonValues: [],
    leftTrigger: 0,
    rightTrigger: 0,
  }));

  useEffect(() => {
    const unsub = controllerManager.onStatus((s) => {
      setSnapshot(s);
    });
    return unsub;
  }, [controllerManager]);

  const isPs = promptStyle === "playstation";
  const { connected, axes, buttons, leftTrigger, rightTrigger, id } = snapshot;

  const btn = (index: number) => Boolean(buttons[index]);

  const lsX = axes[0] || 0;
  const lsY = axes[1] || 0;
  const rsX = axes[2] || 0;
  const rsY = axes[3] || 0;

  const dpadUp = btn(12);
  const dpadDown = btn(13);
  const dpadLeft = btn(14);
  const dpadRight = btn(15);

  return (
    <div className="controller-test-container">
      <div className="ct-header">
        <div>
          <div className="lbl">Live Controller Diagnostic</div>
          <div className="sub">{connected ? id || "XInput Controller" : "No controller detected"}</div>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <span className={connected ? "controller-online" : "controller-offline"}>
            {connected ? "● ONLINE" : "○ OFFLINE"}
          </span>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: "6px 14px", fontSize: 12 }}
            disabled={!connected}
            onClick={onTestVibration}
          >
            Test Haptics
          </button>
        </div>
      </div>

      <div className="ct-schematic">
        {/* Buttons Grid */}
        <div className="ct-buttons-grid">
          <div className={`ct-btn-badge ${btn(0) ? "active" : ""}`}>
            {isPs ? "✕ Cross" : "A Button"}
          </div>
          <div className={`ct-btn-badge ${btn(1) ? "active" : ""}`}>
            {isPs ? "○ Circle" : "B Button"}
          </div>
          <div className={`ct-btn-badge ${btn(2) ? "active" : ""}`}>
            {isPs ? "□ Square" : "X Button"}
          </div>
          <div className={`ct-btn-badge ${btn(3) ? "active" : ""}`}>
            {isPs ? "△ Triangle" : "Y Button"}
          </div>
          <div className={`ct-btn-badge ${btn(4) ? "active" : ""}`}>
            {isPs ? "L1 Bumper" : "LB Bumper"}
          </div>
          <div className={`ct-btn-badge ${btn(5) ? "active" : ""}`}>
            {isPs ? "R1 Bumper" : "RB Bumper"}
          </div>
          <div className={`ct-btn-badge ${btn(8) ? "active" : ""}`}>
            {isPs ? "Create / Share" : "Back / View"}
          </div>
          <div className={`ct-btn-badge ${btn(9) ? "active" : ""}`}>
            {isPs ? "Options" : "Start / Menu"}
          </div>
          <div className={`ct-btn-badge ${btn(10) ? "active" : ""}`}>
            {isPs ? "L3 Stick Click" : "LS Stick Click"}
          </div>
          <div className={`ct-btn-badge ${btn(11) ? "active" : ""}`}>
            {isPs ? "R3 Stick Click" : "RS Stick Click"}
          </div>
        </div>

        {/* D-Pad Visual */}
        <div className="ct-dpad-section">
          <div className="lbl" style={{ marginBottom: 6 }}>D-Pad Direction</div>
          <div className="ct-dpad-cross">
            <div className={`ct-dpad-arm up ${dpadUp ? "active" : ""}`}>▲</div>
            <div className={`ct-dpad-arm down ${dpadDown ? "active" : ""}`}>▼</div>
            <div className={`ct-dpad-arm left ${dpadLeft ? "active" : ""}`}>◄</div>
            <div className={`ct-dpad-arm right ${dpadRight ? "active" : ""}`}>►</div>
          </div>
        </div>

        {/* Analog Sticks 2D Planes */}
        <div className="ct-sticks-section">
          <div className="ct-stick-box">
            <div className="lbl">Left Analog Stick</div>
            <div className="ct-stick-plane">
              <div
                className="ct-stick-dot"
                style={{
                  left: `${((lsX + 1) / 2) * 100}%`,
                  top: `${((lsY + 1) / 2) * 100}%`,
                }}
              />
            </div>
            <div className="ct-stick-vals">
              X: {lsX.toFixed(2)} | Y: {lsY.toFixed(2)}
            </div>
          </div>

          <div className="ct-stick-box">
            <div className="lbl">Right Analog Stick</div>
            <div className="ct-stick-plane">
              <div
                className="ct-stick-dot"
                style={{
                  left: `${((rsX + 1) / 2) * 100}%`,
                  top: `${((rsY + 1) / 2) * 100}%`,
                }}
              />
            </div>
            <div className="ct-stick-vals">
              X: {rsX.toFixed(2)} | Y: {rsY.toFixed(2)}
            </div>
          </div>
        </div>

        {/* Analog Triggers Bars */}
        <div className="ct-triggers-section">
          <div className="ct-trigger-bar-box">
            <div className="lbl">{isPs ? "L2 Trigger" : "LT Trigger"}</div>
            <div className="ct-trigger-track">
              <div className="ct-trigger-fill" style={{ width: `${leftTrigger * 100}%` }} />
            </div>
            <div className="ct-trigger-val">{(leftTrigger * 100).toFixed(0)}%</div>
          </div>

          <div className="ct-trigger-bar-box">
            <div className="lbl">{isPs ? "R2 Trigger" : "RT Trigger"}</div>
            <div className="ct-trigger-track">
              <div className="ct-trigger-fill" style={{ width: `${rightTrigger * 100}%` }} />
            </div>
            <div className="ct-trigger-val">{(rightTrigger * 100).toFixed(0)}%</div>
          </div>
        </div>
      </div>
    </div>
  );
}
