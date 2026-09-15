import React from "react";
import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { ControllerTest } from "../components/ControllerTest";
import { ControllerManager, type VibrationIntensity } from "../controller/ControllerManager";
import { SOUND_EVENTS } from "../services/audioEngine";
import {
  Settings,
  SoundSettings,
  ControllerSettingsState,
  LibraryView,
  HistoryViewMode,
  StoreProviderInfo,
  SortMode,
  ACCENTS,
} from "../types";

export type SettingsSection =
  | "background"
  | "appearance"
  | "sound"
  | "controller"
  | "display"
  | "library"
  | "history"
  | "search"
  | "stores"
  | "profile"
  | "data"
  | "advanced"
  | "general";

export interface SettingsViewProps {
  active: boolean;
  settings: Settings | null;
  setSettings: (s: Settings) => void;
  setSection: SettingsSection;
  selectSetSection: (s: SettingsSection) => void;
  updateBackgroundSetting: (key: keyof Settings, val: any) => Promise<void>;
  resetBackgroundSettings: () => Promise<void>;
  showNotif: (t: string, d: string, sound?: any) => void;
  playSound: (kind: any) => void;
  fileLabel: (path?: string) => string;
  consoleTheme: string;
  applyConsoleTheme: (themeId: string) => void;
  saveAccent: (idx: number) => void;
  soundSettings: SoundSettings;
  persistSoundSettings: (next: SoundSettings) => Promise<void>;
  chooseSoundFor: (key: any) => Promise<void>;
  previewSound: (key: any) => void;
  stopPreview: () => void;
  resetSound: (key: any) => Promise<void>;
  chooseBackgroundMusic: () => Promise<void>;
  toggleBackgroundMusicEnabled: () => Promise<void>;
  toggleBackgroundMusicPlayback: () => void;
  clearAllSoundCustomizations: () => Promise<void>;
  controllerSettings: ControllerSettingsState;
  persistControllerSettings: (next: ControllerSettingsState) => Promise<void>;
  controllerConnected: boolean;
  controllerDeviceName: string;
  controllerManager: ControllerManager;
  onTestVibration: () => void;
  uiScale: number;
  saveUiScale: (val: number) => Promise<void>;
  libraryView: LibraryView;
  setLibraryView: (v: LibraryView) => void;
  saveLibrarySetting: (key: any, val: string) => void | Promise<void>;
  sortMode: SortMode;
  setSortMode: (m: SortMode) => void;
  historyLayout: HistoryViewMode;
  handleSetHistoryLayout: (l: HistoryViewMode) => void;
  storeProviders: StoreProviderInfo[];
  scanAllLaunchersFlow: () => void;
  refreshLaunchers: () => Promise<void>;
  chooseCommonBackupPath: () => Promise<void>;
  commonBackupPath: string;
  refreshGames: () => Promise<void>;
  refreshHistory: () => Promise<void>;
  handleExportJson: () => void;
  handleExportCsv: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  active,
  settings,
  setSettings,
  setSection,
  selectSetSection,
  updateBackgroundSetting,
  resetBackgroundSettings,
  showNotif,
  playSound,
  fileLabel,
  consoleTheme,
  applyConsoleTheme,
  saveAccent,
  soundSettings,
  persistSoundSettings,
  chooseSoundFor,
  previewSound,
  stopPreview,
  resetSound,
  chooseBackgroundMusic,
  toggleBackgroundMusicEnabled,
  toggleBackgroundMusicPlayback,
  clearAllSoundCustomizations,
  controllerSettings,
  persistControllerSettings,
  controllerConnected,
  controllerDeviceName,
  controllerManager,
  onTestVibration,
  uiScale,
  saveUiScale,
  libraryView,
  setLibraryView,
  saveLibrarySetting,
  sortMode,
  setSortMode,
  historyLayout,
  handleSetHistoryLayout,
  storeProviders,
  scanAllLaunchersFlow,
  refreshLaunchers,
  chooseCommonBackupPath,
  commonBackupPath,
  refreshGames,
  refreshHistory,
  handleExportJson,
  handleExportCsv,
}) => {
  return (
    <div className={`view ${active ? "active" : ""}`}>

          <div id="settings">
            <div className="setnav">
              {(["background", "appearance", "sound", "controller", "display", "library", "history", "search", "stores", "data", "advanced", "general"] as const).map((s) => (
                <div key={s} className={setSection === s ? "active" : ""} tabIndex={0} onClick={() => selectSetSection(s)}>
                  {s === "background" ? "Background" : s === "stores" ? "Stores & Launchers" : s === "data" ? "Backup & Data" : s[0].toUpperCase() + s.slice(1)}
                </div>
              ))}
            </div>
            <div className="setbody">
              {setSection === "background" && (
                <>
                  {/* 1. WALLPAPER SOURCE */}
                  <div className="setrow">
                    <div>
                      <div className="lbl">Standard Wallpaper Mode</div>
                      <div className="sub">
                        {settings?.custom_wallpaper_enabled
                          ? "Standard Wallpaper is ON — Uses your selected custom image persistently across all screens"
                          : "Standard Wallpaper is OFF — Automatically uses currently focused game's artwork with dynamic crossfades"}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <button
                        type="button"
                        className={`tab ${settings?.custom_wallpaper_enabled ? "active" : ""}`}
                        tabIndex={0}
                        onClick={async () => {
                          if (!settings) return;
                          const nextVal = !settings.custom_wallpaper_enabled;
                          await updateBackgroundSetting("custom_wallpaper_enabled", nextVal);
                          showNotif("Wallpaper Mode", nextVal ? "Standard Wallpaper enabled" : "Dynamic Game Wallpaper active");
                          playSound("switch");
                        }}
                      >
                        {settings?.custom_wallpaper_enabled ? "STANDARD: ON" : "DYNAMIC GAME: ACTIVE"}
                      </button>
                    </div>
                  </div>

                  {settings?.custom_wallpaper_enabled && (
                    <div className="setrow">
                      <div>
                        <div className="lbl">Wallpaper Image File</div>
                        <div className="sub">
                          {settings?.custom_wallpaper_path
                            ? fileLabel(settings.custom_wallpaper_path)
                            : "No wallpaper selected — Click Browse to pick an image"}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "8px 14px", fontSize: 12 }}
                          tabIndex={0}
                          onClick={async () => {
                            const picked = await open({
                              title: "Select Custom Wallpaper Image",
                              filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "bmp"] }],
                              multiple: false,
                            });
                            if (!picked || Array.isArray(picked) || !settings) return;
                            await updateBackgroundSetting("custom_wallpaper_path", picked);
                            showNotif("Wallpaper Selected", fileLabel(picked));
                          }}
                        >
                          Browse Image...
                        </button>
                        {settings?.custom_wallpaper_path && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: "8px 14px", fontSize: 12 }}
                            tabIndex={0}
                            onClick={() => updateBackgroundSetting("custom_wallpaper_path", "")}
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* 2. POSITIONING */}
                  <div className="setrow">
                    <div>
                      <div className="lbl">Horizontal Position</div>
                      <div className="sub">Shift wallpaper alignment horizontally (− Left / + Right)</div>
                    </div>
                    <div className="stepper-control">
                      <button
                        type="button"
                        className="stepper-btn"
                        tabIndex={0}
                        onClick={() => updateBackgroundSetting("bg_pos_x", Math.max(-50, (settings?.bg_pos_x ?? 0) - 2))}
                        disabled={(settings?.bg_pos_x ?? 0) <= -50}
                        title="Move Left"
                      >
                        −
                      </button>
                      <span className="stepper-val">
                        {(settings?.bg_pos_x ?? 0) > 0 ? `+${settings?.bg_pos_x}` : (settings?.bg_pos_x ?? 0)}
                      </span>
                      <button
                        type="button"
                        className="stepper-btn"
                        tabIndex={0}
                        onClick={() => updateBackgroundSetting("bg_pos_x", Math.min(50, (settings?.bg_pos_x ?? 0) + 2))}
                        disabled={(settings?.bg_pos_x ?? 0) >= 50}
                        title="Move Right"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="setrow">
                    <div>
                      <div className="lbl">Vertical Position</div>
                      <div className="sub">Shift wallpaper alignment vertically (− Up / + Down)</div>
                    </div>
                    <div className="stepper-control">
                      <button
                        type="button"
                        className="stepper-btn"
                        tabIndex={0}
                        onClick={() => updateBackgroundSetting("bg_pos_y", Math.max(-50, (settings?.bg_pos_y ?? 0) - 2))}
                        disabled={(settings?.bg_pos_y ?? 0) <= -50}
                        title="Move Up"
                      >
                        −
                      </button>
                      <span className="stepper-val">
                        {(settings?.bg_pos_y ?? 0) > 0 ? `+${settings?.bg_pos_y}` : (settings?.bg_pos_y ?? 0)}
                      </span>
                      <button
                        type="button"
                        className="stepper-btn"
                        tabIndex={0}
                        onClick={() => updateBackgroundSetting("bg_pos_y", Math.min(50, (settings?.bg_pos_y ?? 0) + 2))}
                        disabled={(settings?.bg_pos_y ?? 0) >= 50}
                        title="Move Down"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* 3. SCALE */}
                  <div className="setrow">
                    <div>
                      <div className="lbl">Wallpaper Scale</div>
                      <div className="sub">Zoom level for background image while maintaining 1:1 aspect ratio</div>
                    </div>
                    <div className="stepper-control">
                      <button
                        type="button"
                        className="stepper-btn"
                        tabIndex={0}
                        onClick={() => updateBackgroundSetting("bg_scale", Math.max(80, (settings?.bg_scale ?? 100) - 5))}
                        disabled={(settings?.bg_scale ?? 100) <= 80}
                        title="Zoom Out"
                      >
                        −
                      </button>
                      <span className="stepper-val">{settings?.bg_scale ?? 100}%</span>
                      <button
                        type="button"
                        className="stepper-btn"
                        tabIndex={0}
                        onClick={() => updateBackgroundSetting("bg_scale", Math.min(150, (settings?.bg_scale ?? 100) + 5))}
                        disabled={(settings?.bg_scale ?? 100) >= 150}
                        title="Zoom In"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* 4. FOUR-SIDE BLACK FADE */}
                  <div className="setrow">
                    <div>
                      <div className="lbl">Left Fade</div>
                      <div className="sub">Depth of black gradient transition on the left side for UI & text</div>
                    </div>
                    <div className="stepper-control">
                      <button
                        type="button"
                        className="stepper-btn"
                        tabIndex={0}
                        onClick={() => updateBackgroundSetting("bg_fade_left", Math.max(0, (settings?.bg_fade_left ?? 70) - 5))}
                        disabled={(settings?.bg_fade_left ?? 70) <= 0}
                        title="Decrease Left Fade"
                      >
                        −
                      </button>
                      <span className="stepper-val">{settings?.bg_fade_left ?? 70}%</span>
                      <button
                        type="button"
                        className="stepper-btn"
                        tabIndex={0}
                        onClick={() => updateBackgroundSetting("bg_fade_left", Math.min(100, (settings?.bg_fade_left ?? 70) + 5))}
                        disabled={(settings?.bg_fade_left ?? 70) >= 100}
                        title="Increase Left Fade"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="setrow">
                    <div>
                      <div className="lbl">Right Fade</div>
                      <div className="sub">Depth of dark gradient blend on the right edge</div>
                    </div>
                    <div className="stepper-control">
                      <button
                        type="button"
                        className="stepper-btn"
                        tabIndex={0}
                        onClick={() => updateBackgroundSetting("bg_fade_right", Math.max(0, (settings?.bg_fade_right ?? 20) - 5))}
                        disabled={(settings?.bg_fade_right ?? 20) <= 0}
                        title="Decrease Right Fade"
                      >
                        −
                      </button>
                      <span className="stepper-val">{settings?.bg_fade_right ?? 20}%</span>
                      <button
                        type="button"
                        className="stepper-btn"
                        tabIndex={0}
                        onClick={() => updateBackgroundSetting("bg_fade_right", Math.min(100, (settings?.bg_fade_right ?? 20) + 5))}
                        disabled={(settings?.bg_fade_right ?? 20) >= 100}
                        title="Increase Right Fade"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="setrow">
                    <div>
                      <div className="lbl">Top Fade</div>
                      <div className="sub">Subtle header scrim under the status bar and navigation</div>
                    </div>
                    <div className="stepper-control">
                      <button
                        type="button"
                        className="stepper-btn"
                        tabIndex={0}
                        onClick={() => updateBackgroundSetting("bg_fade_top", Math.max(0, (settings?.bg_fade_top ?? 15) - 5))}
                        disabled={(settings?.bg_fade_top ?? 15) <= 0}
                        title="Decrease Top Fade"
                      >
                        −
                      </button>
                      <span className="stepper-val">{settings?.bg_fade_top ?? 15}%</span>
                      <button
                        type="button"
                        className="stepper-btn"
                        tabIndex={0}
                        onClick={() => updateBackgroundSetting("bg_fade_top", Math.min(100, (settings?.bg_fade_top ?? 15) + 5))}
                        disabled={(settings?.bg_fade_top ?? 15) >= 100}
                        title="Increase Top Fade"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="setrow">
                    <div>
                      <div className="lbl">Bottom Fade</div>
                      <div className="sub">Depth of dark gradient rising from the bottom rails & controls</div>
                    </div>
                    <div className="stepper-control">
                      <button
                        type="button"
                        className="stepper-btn"
                        tabIndex={0}
                        onClick={() => updateBackgroundSetting("bg_fade_bottom", Math.max(0, (settings?.bg_fade_bottom ?? 50) - 5))}
                        disabled={(settings?.bg_fade_bottom ?? 50) <= 0}
                        title="Decrease Bottom Fade"
                      >
                        −
                      </button>
                      <span className="stepper-val">{settings?.bg_fade_bottom ?? 50}%</span>
                      <button
                        type="button"
                        className="stepper-btn"
                        tabIndex={0}
                        onClick={() => updateBackgroundSetting("bg_fade_bottom", Math.min(100, (settings?.bg_fade_bottom ?? 50) + 5))}
                        disabled={(settings?.bg_fade_bottom ?? 50) >= 100}
                        title="Increase Bottom Fade"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* 5. ANIMATION */}
                  <div className="setrow">
                    <div>
                      <div className="lbl">Animation Style</div>
                      <div className="sub">Choose cinematic camera motion (supports both Standard & Dynamic Game modes)</div>
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {[
                        { id: "none", label: "None (Static)" },
                        { id: "zoom", label: "Cinematic Zoom" },
                        { id: "drift", label: "Cinematic Drift" },
                        { id: "ken_burns", label: "Ken Burns" },
                      ].map((anim) => (
                        <button
                          key={anim.id}
                          type="button"
                          className={`tab ${(settings?.bg_animation_style || "drift") === anim.id ? "active" : ""}`}
                          tabIndex={0}
                          onClick={() => updateBackgroundSetting("bg_animation_style", anim.id)}
                        >
                          {anim.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="setrow">
                    <div>
                      <div className="lbl">Animation Speed</div>
                      <div className="sub">Duration of one complete breathing/panning cycle</div>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      {[
                        { id: "slow", label: "Slow (24s)" },
                        { id: "normal", label: "Normal (16s)" },
                        { id: "fast", label: "Fast (10s)" },
                      ].map((spd) => (
                        <button
                          key={spd.id}
                          type="button"
                          className={`tab ${(settings?.bg_animation_speed || "normal") === spd.id ? "active" : ""}`}
                          tabIndex={0}
                          onClick={() => updateBackgroundSetting("bg_animation_speed", spd.id)}
                        >
                          {spd.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="setrow">
                    <div>
                      <div className="lbl">Animation Strength</div>
                      <div className="sub">Amplitude of motion/zoom from configured base position</div>
                    </div>
                    <div className="stepper-control">
                      <button
                        type="button"
                        className="stepper-btn"
                        tabIndex={0}
                        onClick={() => updateBackgroundSetting("bg_animation_strength", Math.max(1, (settings?.bg_animation_strength ?? 5) - 1))}
                        disabled={(settings?.bg_animation_strength ?? 5) <= 1}
                        title="Decrease Strength"
                      >
                        −
                      </button>
                      <span className="stepper-val">{settings?.bg_animation_strength ?? 5}%</span>
                      <button
                        type="button"
                        className="stepper-btn"
                        tabIndex={0}
                        onClick={() => updateBackgroundSetting("bg_animation_strength", Math.min(15, (settings?.bg_animation_strength ?? 5) + 1))}
                        disabled={(settings?.bg_animation_strength ?? 5) >= 15}
                        title="Increase Strength"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* 6. RESET */}
                  <div className="setrow">
                    <div>
                      <div className="lbl">Reset Background Settings</div>
                      <div className="sub">Restore default position, scale, four-side fades, animation, speed and strength</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "8px 16px", fontSize: 13, borderColor: "rgba(255,255,255,0.2)" }}
                      tabIndex={0}
                      onClick={resetBackgroundSettings}
                    >
                      ↺ Reset Defaults
                    </button>
                  </div>
                </>
              )}

              {setSection === "appearance" && (
                <>
                  <div className="setrow">
                    <div>
                      <div className="lbl">Console UI Color Theme</div>
                      <div className="sub">Select console color styles (Neon, PlayStation Blue, Xbox Green, Cyberpunk, Gold, OLED)</div>
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {[
                        { id: "neon", label: "Neon Violet" },
                        { id: "playstation", label: "PlayStation Blue" },
                        { id: "xbox", label: "Xbox Green" },
                        { id: "cyberpunk", label: "Cyberpunk Red" },
                        { id: "gold", label: "Solar Gold" },
                        { id: "oled", label: "OLED Dark" },
                      ].map((t) => (
                        <button
                          key={t.id}
                          className={`tab ${consoleTheme === t.id ? "active" : ""}`}
                          tabIndex={0}
                          onClick={() => applyConsoleTheme(t.id)}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="setrow">
                    <div><div className="lbl">Accent color</div><div className="sub">Used for focus, highlights, prompts</div></div>
                    <div className="swatches">{ACCENTS.map((pair, i) => <div key={i} className={`sw ${settings?.accent_color === pair.join(",") ? "selected" : ""}`} tabIndex={0} style={{ background: `linear-gradient(135deg, ${pair[0]}, ${pair[1]})` }} onClick={() => saveAccent(i)} />)}</div>
                  </div>
                  <div className="setrow">
                    <div><div className="lbl">Interface zoom</div><div className="sub">Adjusts the complete interface and reflows its layout</div></div>
                    <div className="scale-control"><input type="range" min="80" max="125" step="5" value={uiScale} onChange={(e) => saveUiScale(Number(e.target.value))} /><strong>{uiScale}%</strong></div>
                  </div>

                  {/* Home Screen Layout Customization */}
                  <div className="setrow">
                    <div>
                      <div className="lbl">Home Layout: Jump Back In (Recent Games)</div>
                      <div className="sub">Display recently played games rail at the top of the Home dashboard</div>
                    </div>
                    <button
                      type="button"
                      className={`tab ${(settings?.home_show_recent ?? true) ? "active" : ""}`}
                      tabIndex={0}
                      onClick={async () => {
                        if (!settings) return;
                        const current = settings?.home_show_recent ?? true;
                        const updated = { ...settings, home_show_recent: !current };
                        setSettings(updated);
                        await invoke("save_settings", { settings: updated });
                        playSound("switch");
                      }}
                    >
                      {(settings?.home_show_recent ?? true) ? "ENABLED" : "DISABLED"}
                    </button>
                  </div>

                  <div className="setrow">
                    <div>
                      <div className="lbl">Home Layout: Connected Launchers Hub</div>
                      <div className="sub">Display Steam, Epic, GOG, and custom launchers cards on Home</div>
                    </div>
                    <button
                      type="button"
                      className={`tab ${(settings?.home_show_launchers ?? true) ? "active" : ""}`}
                      tabIndex={0}
                      onClick={async () => {
                        if (!settings) return;
                        const current = settings?.home_show_launchers ?? true;
                        const updated = { ...settings, home_show_launchers: !current };
                        setSettings(updated);
                        await invoke("save_settings", { settings: updated });
                        playSound("switch");
                      }}
                    >
                      {(settings?.home_show_launchers ?? true) ? "ENABLED" : "DISABLED"}
                    </button>
                  </div>

                  <div className="setrow">
                    <div>
                      <div className="lbl">Home Layout: Games Library Titles</div>
                      <div className="sub">Display full horizontal titles carousel rail on the Home dashboard</div>
                    </div>
                    <button
                      type="button"
                      className={`tab ${(settings?.home_show_games ?? true) ? "active" : ""}`}
                      tabIndex={0}
                      onClick={async () => {
                        if (!settings) return;
                        const current = settings?.home_show_games ?? true;
                        const updated = { ...settings, home_show_games: !current };
                        setSettings(updated);
                        await invoke("save_settings", { settings: updated });
                        playSound("switch");
                      }}
                    >
                      {(settings?.home_show_games ?? true) ? "ENABLED" : "DISABLED"}
                    </button>
                  </div>
                </>
              )}

              {setSection === "sound" && (
                <>
                  <div className="setrow">
                    <div>
                      <div className="lbl">Master volume</div>
                      <div className="sub">Applies to custom songs and default tones alike</div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={soundSettings.master}
                      onChange={(e) => persistSoundSettings({ ...soundSettings, master: Number(e.target.value) })}
                    />
                  </div>
                  <div className="setrow">
                    <div>
                      <div className="lbl">Background music</div>
                      <div className="sub">
                        {settings?.background_music
                          ? `${fileLabel(settings.background_music)} (${(soundSettings.bg_music_enabled ?? true) ? "Enabled · Looping on startup" : "Disabled"})`
                          : "No track selected (Browse an audio file to loop in background)"}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <button
                        type="button"
                        className={`tab ${(soundSettings.bg_music_enabled ?? true) ? "active" : ""}`}
                        tabIndex={0}
                        onClick={toggleBackgroundMusicEnabled}
                      >
                        {(soundSettings.bg_music_enabled ?? true) ? "ENABLED" : "DISABLED"}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: "8px 14px", fontSize: 12 }}
                        onClick={chooseBackgroundMusic}
                      >
                        Choose
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: "8px 14px", fontSize: 12 }}
                        disabled={!settings?.background_music || !(soundSettings.bg_music_enabled ?? true)}
                        onClick={toggleBackgroundMusicPlayback}
                      >
                        Play / Pause
                      </button>
                    </div>
                  </div>
                  {SOUND_EVENTS.map((ev) => (
                    <div className="setrow" key={ev.key}>
                      <div>
                        <div className="lbl">{ev.label}</div>
                        <div className="sub">{ev.sub} — {fileLabel(soundSettings.events[ev.key])}</div>
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button className="btn btn-ghost" style={{ padding: "8px 14px", fontSize: 12 }} onClick={() => previewSound(ev.key)}>▶ Preview</button>
                        <button className="btn btn-ghost" style={{ padding: "8px 14px", fontSize: 12 }} onClick={stopPreview}>Stop</button>
                        <button className="btn btn-ghost" style={{ padding: "8px 14px", fontSize: 12 }} onClick={() => chooseSoundFor(ev.key)}>Choose Song</button>
                        {soundSettings.events[ev.key] && (
                          <button className="btn btn-ghost" style={{ padding: "8px 14px", fontSize: 12 }} onClick={() => resetSound(ev.key)}>Reset</button>
                        )}
                      </div>
                    </div>
                  ))}
                  <div className="setrow" style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 16 }}>
                    <div>
                      <div className="lbl">Clear All Sound Customizations</div>
                      <div className="sub">Reset all custom event sounds, background music, and audio cache to default</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ padding: "8px 18px", fontSize: 12 }}
                      onClick={clearAllSoundCustomizations}
                    >
                      🗑 Clear All & Reset
                    </button>
                  </div>
                </>
              )}

              {setSection === "controller" && (
                <>
                  <div className="setrow">
                    <div>
                      <div className="lbl">Controller status</div>
                      <div className="sub">{controllerConnected ? `Connected · ${controllerDeviceName || "XInput device"}` : "No controller connected"}</div>
                    </div>
                    <strong className={controllerConnected ? "controller-online" : "controller-offline"}>
                      {controllerConnected ? "READY" : "OFFLINE"}
                    </strong>
                  </div>

                  <div className="setrow">
                    <div>
                      <div className="lbl">Button prompt style</div>
                      <div className="sub">Choose button icons displayed in action prompts</div>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        className={`tab ${controllerSettings.promptStyle === "xbox" ? "active" : ""}`}
                        tabIndex={0}
                        onClick={() => persistControllerSettings({ ...controllerSettings, promptStyle: "xbox" })}
                      >
                        Xbox [A] [B] [X] [Y]
                      </button>
                      <button
                        className={`tab ${controllerSettings.promptStyle === "playstation" ? "active" : ""}`}
                        tabIndex={0}
                        onClick={() => persistControllerSettings({ ...controllerSettings, promptStyle: "playstation" })}
                      >
                        PlayStation [✕] [○] [□] [△]
                      </button>
                    </div>
                  </div>

                  <div className="setrow">
                    <div>
                      <div className="lbl">Analog stick sensitivity & speed</div>
                      <div className="sub">Tune stick repeat speed for responsive row navigation</div>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      {(["low", "normal", "high"] as const).map((s) => (
                        <button
                          key={s}
                          className={`tab ${controllerSettings.analogSensitivity === s ? "active" : ""}`}
                          tabIndex={0}
                          onClick={() => persistControllerSettings({ ...controllerSettings, analogSensitivity: s })}
                        >
                          {s[0].toUpperCase() + s.slice(1)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="setrow">
                    <div>
                      <div className="lbl">Haptic vibration</div>
                      <div className="sub">Rumble feedback on selection, game launch, and action inputs</div>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        className={`tab ${controllerSettings.vibrationEnabled ? "active" : ""}`}
                        tabIndex={0}
                        onClick={() => persistControllerSettings({ ...controllerSettings, vibrationEnabled: !controllerSettings.vibrationEnabled })}
                      >
                        {controllerSettings.vibrationEnabled ? "ON" : "OFF"}
                      </button>
                      {controllerSettings.vibrationEnabled && (
                        <select
                          className="sort-select"
                          tabIndex={0}
                          value={controllerSettings.vibrationIntensity}
                          onChange={(e) => persistControllerSettings({ ...controllerSettings, vibrationIntensity: e.target.value as VibrationIntensity })}
                        >
                          <option value="low">Low intensity</option>
                          <option value="medium">Medium intensity</option>
                          <option value="high">High intensity</option>
                        </select>
                      )}
                    </div>
                  </div>

                  <ControllerTest
                    controllerManager={controllerManager}
                    promptStyle={controllerSettings.promptStyle}
                    onTestVibration={() => controllerManager.triggerVibration("select")}
                  />
                </>
              )}

              {setSection === "display" && (
                <>
                  <div className="setrow">
                    <div>
                      <div className="lbl">Interface Scaling</div>
                      <div className="sub">Scale UI layout for 1080p, 1440p, 4K TV displays and handheld screens</div>
                    </div>
                    <div className="scale-control">
                      <input
                        type="range"
                        min="80"
                        max="125"
                        step="5"
                        value={uiScale}
                        onChange={(e) => saveUiScale(Number(e.target.value))}
                      />
                      <strong>{uiScale}%</strong>
                    </div>
                  </div>

                  <div className="setrow">
                    <div>
                      <div className="lbl">Backdrop Blur & Glassmorphism</div>
                      <div className="sub">Hardware-accelerated ambient modal effects</div>
                    </div>
                    <strong style={{ color: "#4ade80" }}>ENABLED</strong>
                  </div>

                  <div className="setrow">
                    <div>
                      <div className="lbl">Joystick Smooth Scrolling</div>
                      <div className="sub">Scroll modals and long pages smoothly with Right Stick & L2/R2 triggers</div>
                    </div>
                    <strong style={{ color: "#4ade80" }}>ACTIVE</strong>
                  </div>
                </>
              )}

              {setSection === "library" && (
                <>
                  <div className="setrow">
                    <div>
                      <div className="lbl">Default Library View</div>
                      <div className="sub">Choose default visual layout when opening the Library</div>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      {(["grid", "list"] as const).map((v) => (
                        <button
                          key={v}
                          className={`tab ${libraryView === v ? "active" : ""}`}
                          tabIndex={0}
                          onClick={() => {
                            setLibraryView(v);
                            saveLibrarySetting("library_view", v);
                          }}
                        >
                          {v.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="setrow">
                    <div>
                      <div className="lbl">Default Sort Mode</div>
                      <div className="sub">Initial sorting order for games in Library</div>
                    </div>
                    <select
                      className="sort-select"
                      value={sortMode}
                      onChange={(e) => {
                        const val = e.target.value as SortMode;
                        setSortMode(val);
                        saveLibrarySetting("sort_mode", val);
                      }}
                    >
                      <option value="date_added">Date Added</option>
                      <option value="name">Alphabetical (Name)</option>
                      <option value="recent">Recently Played</option>
                      <option value="playtime">Total Playtime</option>
                      <option value="launches">Launch Count</option>
                      <option value="favorites">Favorites First</option>
                    </select>
                  </div>
                  <div className="setrow">
                    <div>
                      <div className="lbl">Show Store Badges on Cards</div>
                      <div className="sub">Display Steam / Epic / GOG indicators on game cards</div>
                    </div>
                    <button
                      className={`tab ${settings?.show_store_badges !== false ? "active" : ""}`}
                      onClick={async () => {
                        if (!settings) return;
                        const next = { ...settings, show_store_badges: !settings.show_store_badges };
                        setSettings(next);
                        await invoke("save_settings", { settings: next });
                      }}
                    >
                      {settings?.show_store_badges !== false ? "SHOWN" : "HIDDEN"}
                    </button>
                  </div>
                </>
              )}

              {setSection === "history" && (
                <>
                  <div className="setrow">
                    <div>
                      <div className="lbl">Default History Layout</div>
                      <div className="sub">Initial display view for session activity</div>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      {(["grid", "compact", "list", "timeline"] as const).map((l) => (
                        <button
                          key={l}
                          className={`tab ${historyLayout === l ? "active" : ""}`}
                          tabIndex={0}
                          onClick={() => handleSetHistoryLayout(l)}
                        >
                          {l.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="setrow">
                    <div>
                      <div className="lbl">Process Tracking Tolerance</div>
                      <div className="sub">Prevents multi-process games (NTE, Unreal/Unity bootstrappers) from recording 0m playtime</div>
                    </div>
                    <strong style={{ color: "#4ade80" }}>MULTI-TREE ENABLED</strong>
                  </div>
                </>
              )}

              {setSection === "search" && (
                <>
                  <div className="setrow">
                    <div>
                      <div className="lbl">Default Search Provider</div>
                      <div className="sub">Primary catalog used for online game lookup & metadata</div>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button className="tab active">Steam & Universal PC</button>
                    </div>
                  </div>
                </>
              )}

              {setSection === "stores" && (
                <>
                  <div className="setrow">
                    <div>
                      <div className="lbl">Prefer Steam Big Picture Mode</div>
                      <div className="sub">Launch Steam directly in controller Big Picture Mode when opened from GameFun</div>
                    </div>
                    <button
                      className={`tab ${settings?.prefer_steam_big_picture ? "active" : ""}`}
                      onClick={async () => {
                        if (!settings) return;
                        const next = { ...settings, prefer_steam_big_picture: !settings.prefer_steam_big_picture };
                        setSettings(next);
                        await invoke("save_settings", { settings: next });
                      }}
                    >
                      {settings?.prefer_steam_big_picture ? "BIG PICTURE" : "STANDARD"}
                    </button>
                  </div>
                  <div className="setrow">
                    <div>
                      <div className="lbl">Detected PC Stores</div>
                      <div className="sub">Launchers discovered on this Windows system</div>
                    </div>
                    <button className="btn btn-ghost" onClick={scanAllLaunchersFlow}>Scan Launchers</button>
                  </div>
                  {storeProviders.map((store) => {
                    const customPathsMap: Record<string, string> = (() => {
                      try {
                        return settings?.custom_store_paths ? JSON.parse(settings.custom_store_paths) : {};
                      } catch {
                        return {};
                      }
                    })();
                    const hasCustomPath = !!customPathsMap[store.id];

                    return (
                      <div key={store.id} className="setrow" style={{ alignItems: "center" }}>
                        <div style={{ flex: "1 1 auto", marginRight: 12 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span className="lbl">{store.display_name}</span>
                            {hasCustomPath && (
                              <span style={{ fontSize: 10, padding: "2px 6px", borderRadius: 4, background: "rgba(124, 108, 255, 0.2)", color: "var(--accent-b)", fontWeight: 700 }}>
                                CUSTOM PATH
                              </span>
                            )}
                          </div>
                          <div className="sub" style={{ wordBreak: "break-all" }}>
                            {store.installed
                              ? store.executable_path || "System Protocol Ready"
                              : "Not detected automatically — browse to link the launcher executable"}
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                          <strong className={store.installed ? "controller-online" : "controller-offline"}>
                            {store.installed ? "DETECTED" : "UNLINKED"}
                          </strong>

                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: "6px 12px", fontSize: 11.5 }}
                            tabIndex={0}
                            onClick={async () => {
                              const picked = await open({
                                title: `Select ${store.display_name} Executable (.exe)`,
                                filters: [{ name: "Executables", extensions: ["exe"] }],
                                multiple: false,
                              });
                              if (!picked || Array.isArray(picked) || !settings) return;
                              const updatedMap = { ...customPathsMap, [store.id]: picked };
                              const updatedSettings = { ...settings, custom_store_paths: JSON.stringify(updatedMap) };
                              setSettings(updatedSettings);
                              await invoke("save_settings", { settings: updatedSettings });
                              await refreshLaunchers();
                              showNotif("Platform Linked", `${store.display_name} executable linked to ${fileLabel(picked)}`);
                              playSound("notification");
                            }}
                          >
                            📁 Browse .exe...
                          </button>

                          {hasCustomPath && (
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ padding: "6px 10px", fontSize: 11.5 }}
                              tabIndex={0}
                              title="Reset to default auto-detection"
                              onClick={async () => {
                                if (!settings) return;
                                const updatedMap = { ...customPathsMap };
                                delete updatedMap[store.id];
                                const updatedSettings = { ...settings, custom_store_paths: JSON.stringify(updatedMap) };
                                setSettings(updatedSettings);
                                await invoke("save_settings", { settings: updatedSettings });
                                await refreshLaunchers();
                                showNotif("Reset Path", `Restored default detection for ${store.display_name}`);
                              }}
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </>
              )}

              {setSection === "data" && (
                <>
                  <div className="setrow">
                    <div>
                      <div className="lbl">Export Activity & Library Data</div>
                      <div className="sub">Save full GameFun library records and playtime history to local files</div>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button className="btn btn-ghost" onClick={handleExportJson}>📥 Export JSON</button>
                      <button className="btn btn-ghost" onClick={handleExportCsv}>📄 Export CSV</button>
                    </div>
                  </div>

                  <div className="setrow">
                    <div>
                      <div className="lbl">Local Game Data Maintenance</div>
                      <div className="sub">Re-sync store states and refresh database indices</div>
                    </div>
                    <button
                      className="btn btn-ghost"
                      onClick={async () => {
                        await refreshGames();
                        await refreshHistory();
                        showNotif("Database Refreshed", "All local games and playtime records updated.");
                      }}
                    >
                      🔄 Refresh Cache
                    </button>
                  </div>
                </>
              )}

              {setSection === "advanced" && (
                <>
                  <div className="setrow">
                    <div>
                      <div className="lbl">Engine Architecture</div>
                      <div className="sub">Rust 2021 Tauri v2 Core + SQLite embedded + Win32 Process Subsystem</div>
                    </div>
                    <strong style={{ color: "var(--accent-b)" }}>GAMEFUN v2.0</strong>
                  </div>

                  <div className="setrow">
                    <div>
                      <div className="lbl">Session Tracker Diagnostic</div>
                      <div className="sub">Live polling loop, job objects, and PID ancestry resolver</div>
                    </div>
                    <strong style={{ color: "#4ade80" }}>RUNNING NATIVELY</strong>
                  </div>
                </>
              )}

              {setSection === "general" && (
                <>
                  <div className="setrow">
                    <div><div className="lbl">Common save backup folder</div><div className="sub">{commonBackupPath || "GameFun app data (default)"}</div></div>
                    <button className="btn btn-ghost" onClick={chooseCommonBackupPath}>Browse</button>
                  </div>
                  <div className="setrow">
                    <div>
                      <div className="lbl">Default backup mode</div>
                      <div className="sub">Override saves directly in game folder; Session snapshots creates timestamped subfolders</div>
                    </div>
                    <select
                      className="sort-select"
                      tabIndex={0}
                      value={settings?.backup_mode || "override"}
                      onChange={async (e) => {
                        if (!settings) return;
                        const updated = { ...settings, backup_mode: e.target.value as "override" | "session" };
                        setSettings(updated);
                        await invoke("save_settings", { settings: updated });
                        showNotif("Setting updated", `Default backup mode set to ${e.target.value === "override" ? "Override Save (Clean)" : "Session Snapshots"}`);
                      }}
                    >
                      <option value="override">Override latest save (Clean)</option>
                      <option value="session">Timestamped sessions (Multiple snapshots)</option>
                    </select>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>  );
};
