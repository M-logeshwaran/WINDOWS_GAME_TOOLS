import React, { useState, useEffect, useMemo, useCallback } from "react";
import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import {
  HardwareInfo,
  UniversalTuningSettings,
  OptimizationProfileType,
  OptimizationRecommendation,
  TuningHistoryEntry,
  ConfigBackupEntry,
  SettingOptionValue,
  GameSettingCategory,
} from "../tuning/types";
import { adapterRegistry } from "../tuning/adapters/registry";
import { gameFunOptimizer } from "../tuning/optimizer";
import { ControllerPrompt, ControllerPromptStyle } from "../controller/ControllerPrompt";

type Game = {
  id: number;
  name: string;
  exe_path: string;
  working_directory: string | null;
  launch_arguments: string | null;
  cover_path: string | null;
  wallpaper_path: string | null;
  logo_path: string | null;
  favorite: boolean;
  created_at: string;
  last_played: string | null;
  total_playtime: number;
  total_playtime_seconds: number;
  launch_count: number;
  priority: "normal" | "above_normal" | "high";
  save_source_path: string | null;
  backup_path: string | null;
  category?: string | null;
  tags?: string | null;
  canonical_game_id?: string | null;
  store_id?: string | null;
  store_game_id?: string | null;
};

type TuningSubTab = "universal" | "game_settings" | "optimize" | "history";

type TuningViewProps = {
  games: Game[];
  selectedGameIndex: number;
  onSelectGameIndex: (index: number) => void;
  controllerConnected: boolean;
  promptStyle: ControllerPromptStyle;
  playSound: (kind: "nav" | "switch" | "launch" | "error" | "notification" | "startup") => void;
  showNotification: (title: string, description: string, sound?: "notification" | "error") => void;
  onLaunchGame: (game: Game) => void;
};

const FPS_PRESETS: number[] = [0, 30, 40, 60, 72, 90, 120, 144, 165, 240];

const DEFAULT_UNIVERSAL_SETTINGS: UniversalTuningSettings = {
  game_id: 0,
  fps_limit: 0,
  process_priority: "normal",
  cpu_affinity_mode: "all_cores",
  cpu_affinity_mask: null,
  custom_launch_args: "",
  custom_working_dir: "",
  run_as_admin: false,
  window_mode_override: "default",
  power_plan: "default",
  driver_vsync: "default",
  driver_latency_mode: "default",
  driver_power_mode: "default",
  driver_texture_filtering: "default",
  shader_cache_mode: "default",
  active_profile: "balanced",
  target_fps: 60,
  fps_overlay_enabled: false,
  fps_overlay_position: "top_left",
  last_optimized_at: null,
  custom_settings_json: "{}",
};

function formatFpsLabel(fps: number | null): string {
  if (!fps || fps === 0) return "Unlimited";
  return `${fps} FPS`;
}

function coverUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  try {
    const cleanPath = path.split("?")[0];
    const query = path.includes("?") ? `?${path.split("?")[1]}` : "";
    return convertFileSrc(cleanPath) + query;
  } catch {
    return undefined;
  }
}

export function TuningView({
  games,
  selectedGameIndex,
  onSelectGameIndex,
  controllerConnected,
  promptStyle,
  playSound,
  showNotification,
  onLaunchGame,
}: TuningViewProps) {
  const [hardware, setHardware] = useState<HardwareInfo | null>(null);
  const [loadingHardware, setLoadingHardware] = useState(false);
  const [activeTab, setActiveTab] = useState<TuningSubTab>("universal");

  // Selected game tuning state
  const selectedGame = games[selectedGameIndex] || games[0] || null;
  const [tuningSettings, setTuningSettings] = useState<UniversalTuningSettings>(DEFAULT_UNIVERSAL_SETTINGS);
  const [gameConfigValues, setGameConfigValues] = useState<Record<string, SettingOptionValue>>({});
  const [rawConfigFileContent, setRawConfigFileContent] = useState<string>("");
  const [configFilePath, setConfigFilePath] = useState<string>("");
  const [configFileFound, setConfigFileFound] = useState<boolean>(false);

  // History & backups
  const [historyRows, setHistoryRows] = useState<TuningHistoryEntry[]>([]);
  const [backups, setBackups] = useState<ConfigBackupEntry[]>([]);

  // Optimization state
  const [optProfile, setOptProfile] = useState<OptimizationProfileType>("balanced");
  const [optTargetFps, setOptTargetFps] = useState<number>(60);
  const [previewRecommendation, setPreviewRecommendation] = useState<OptimizationRecommendation | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState<boolean>(false);
  const [optimizing, setOptimizing] = useState<boolean>(false);

  // FPS Diagnostics state
  const [showFpsDiagModal, setShowFpsDiagModal] = useState<boolean>(false);
  const [fpsDiag, setFpsDiag] = useState<{
    is_active: boolean;
    state: string;
    provider: string;
    target_pids: number[];
    target_window_found: boolean;
    sample_count: number;
    last_present_ms_ago: number;
    measured_fps: number;
    frame_time_ms: number;
  } | null>(null);

  // Poll diagnostics when modal is open
  useEffect(() => {
    if (!showFpsDiagModal) return;
    const fetchDiag = async () => {
      try {
        const diag = await invoke<any>("get_fps_tracker_diagnostics");
        setFpsDiag(diag);
      } catch (err) {
        console.warn("Diag error:", err);
      }
    };
    fetchDiag();
    const interval = setInterval(fetchDiag, 500);
    return () => clearInterval(interval);
  }, [showFpsDiagModal]);

  // Category filter for game settings
  const [settingCategory, setSettingCategory] = useState<GameSettingCategory | "all">("all");

  // Fetch Hardware Info
  const fetchHardware = useCallback(async (force = false) => {
    setLoadingHardware(true);
    try {
      const info = await invoke<HardwareInfo>("get_hardware_info", { forceRefresh: force });
      setHardware(info);
    } catch (err) {
      console.warn("Failed to fetch hardware info:", err);
    } finally {
      setLoadingHardware(false);
    }
  }, []);

  useEffect(() => {
    fetchHardware();
  }, [fetchHardware]);

  // Detected game capabilities
  const capabilities = useMemo(() => {
    if (!selectedGame) return null;
    return adapterRegistry.getCapabilities(selectedGame);
  }, [selectedGame]);

  const activeAdapter = useMemo(() => {
    if (!selectedGame) return null;
    return adapterRegistry.findForGame(selectedGame);
  }, [selectedGame]);

  // Load Tuning Settings and Config for selected game
  const loadGameTuning = useCallback(async (game: Game) => {
    if (!game) return;

    try {
      const stored = await invoke<UniversalTuningSettings | null>("get_game_tuning_settings", { gameId: game.id });
      if (stored) {
        setTuningSettings(stored);
        setOptProfile((stored.active_profile as OptimizationProfileType) || "balanced");
        setOptTargetFps(stored.target_fps || 60);
      } else {
        setTuningSettings({ ...DEFAULT_UNIVERSAL_SETTINGS, game_id: game.id });
      }

      // Load History & Backups
      const hist = await invoke<TuningHistoryEntry[]>("get_game_tuning_history", { gameId: game.id });
      setHistoryRows(hist);

      const bkps = await invoke<ConfigBackupEntry[]>("get_tuning_backups", {
        gameId: game.id,
        gameName: game.name,
      });
      setBackups(bkps);

      // Check if game has adapter and load its config file
      const adapter = adapterRegistry.findForGame(game);
      if (adapter) {
        const candidatePaths = adapter.getConfigPaths(game);
        let loaded = false;

        for (const p of candidatePaths) {
          try {
            const readRes = await invoke<{ success: boolean; path: string; content: string; error_message: string | null }>(
              "read_game_config_file",
              { targetPath: p }
            );
            if (readRes.success && readRes.content) {
              setRawConfigFileContent(readRes.content);
              setConfigFilePath(readRes.path);
              const parsed = adapter.parse(readRes.content);
              setGameConfigValues(parsed);
              setConfigFileFound(true);
              loaded = true;
              break;
            }
          } catch {}
        }

        if (!loaded) {
          setConfigFileFound(false);
          setConfigFilePath(candidatePaths[0] || "");
          // Populate default fields from adapter
          const defaults: Record<string, SettingOptionValue> = {};
          adapter.getSettingFields().forEach((f) => {
            defaults[f.id] = f.defaultValue;
          });
          setGameConfigValues(defaults);
        }
      } else {
        setConfigFileFound(false);
        setGameConfigValues({});
      }
    } catch (err) {
      console.warn("Failed to load game tuning:", err);
    }
  }, []);

  useEffect(() => {
    if (selectedGame) {
      loadGameTuning(selectedGame);
    }
  }, [selectedGame, loadGameTuning]);

  // Tab switching via LB / RB
  const subTabs: TuningSubTab[] = ["universal", "game_settings", "optimize", "history"];
  const handleNextTab = () => {
    const curIdx = subTabs.indexOf(activeTab);
    const nextTab = subTabs[(curIdx + 1) % subTabs.length];
    setActiveTab(nextTab);
    playSound("switch");
  };
  const handlePrevTab = () => {
    const curIdx = subTabs.indexOf(activeTab);
    const prevTab = subTabs[(curIdx - 1 + subTabs.length) % subTabs.length];
    setActiveTab(prevTab);
    playSound("switch");
  };

  // Keyboard navigation for subtabs
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (showPreviewModal) {
        if (e.key === "Escape") {
          setShowPreviewModal(false);
          playSound("nav");
        }
        return;
      }
      if (e.key === "q" || e.key === "Q") handlePrevTab();
      if (e.key === "e" || e.key === "E") handleNextTab();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Save Universal Settings
  const saveUniversalSetting = async <K extends keyof UniversalTuningSettings>(
    key: K,
    val: UniversalTuningSettings[K]
  ) => {
    if (!selectedGame) return;
    const updated = { ...tuningSettings, [key]: val };
    setTuningSettings(updated);
    try {
      await invoke("save_game_tuning_settings", { settings: updated });
    } catch (err) {
      showNotification("Save Failed", String(err), "error");
    }
  };

  // Stepper value helpers
  const stepFpsLimit = (delta: number) => {
    const current = tuningSettings.fps_limit || 0;
    const curIdx = FPS_PRESETS.indexOf(current);
    const nextIdx = curIdx === -1 ? 3 : Math.max(0, Math.min(FPS_PRESETS.length - 1, curIdx + delta));
    const nextVal = FPS_PRESETS[nextIdx];
    saveUniversalSetting("fps_limit", nextVal);
    playSound("nav");
  };

  const stepProcessPriority = (delta: number) => {
    const priorities: Array<"normal" | "above_normal" | "high"> = ["normal", "above_normal", "high"];
    const curIdx = priorities.indexOf(tuningSettings.process_priority || "normal");
    const nextIdx = Math.max(0, Math.min(priorities.length - 1, curIdx + delta));
    saveUniversalSetting("process_priority", priorities[nextIdx]);
    playSound("nav");
  };

  const stepCpuAffinityMode = (delta: number) => {
    const modes: Array<"all_cores" | "performance_cores"> = ["all_cores", "performance_cores"];
    const curIdx = modes.indexOf(tuningSettings.cpu_affinity_mode as any || "all_cores");
    const nextIdx = Math.max(0, Math.min(modes.length - 1, curIdx + delta));
    saveUniversalSetting("cpu_affinity_mode", modes[nextIdx]);
    playSound("nav");
  };

  const stepPowerPlan = (delta: number) => {
    const plans: Array<"default" | "high_performance" | "ultimate_performance"> = [
      "default",
      "high_performance",
      "ultimate_performance",
    ];
    const curIdx = plans.indexOf(tuningSettings.power_plan as any || "default");
    const nextIdx = Math.max(0, Math.min(plans.length - 1, curIdx + delta));
    saveUniversalSetting("power_plan", plans[nextIdx]);
    playSound("nav");
  };

  const stepDriverVsync = (delta: number) => {
    const modes: Array<"default" | "on" | "off" | "adaptive"> = ["default", "on", "off", "adaptive"];
    const curIdx = modes.indexOf(tuningSettings.driver_vsync as any || "default");
    const nextIdx = Math.max(0, Math.min(modes.length - 1, curIdx + delta));
    saveUniversalSetting("driver_vsync", modes[nextIdx]);
    playSound("nav");
  };

  const stepDriverLatencyMode = (delta: number) => {
    const isAmd = hardware?.primary_gpu.vendor === "amd";
    const modes = isAmd
      ? ["default", "anti_lag", "anti_lag_plus", "chill"]
      : ["default", "on", "ultra", "off"];
    const curIdx = modes.indexOf(tuningSettings.driver_latency_mode as any || "default");
    const nextIdx = Math.max(0, Math.min(modes.length - 1, curIdx + delta));
    saveUniversalSetting("driver_latency_mode", modes[nextIdx] as any);
    playSound("nav");
  };

  const stepDriverTextureFiltering = (delta: number) => {
    const modes: Array<"default" | "high_quality" | "quality" | "performance" | "high_performance"> = [
      "default",
      "high_quality",
      "quality",
      "performance",
      "high_performance",
    ];
    const curIdx = modes.indexOf(tuningSettings.driver_texture_filtering as any || "default");
    const nextIdx = Math.max(0, Math.min(modes.length - 1, curIdx + delta));
    saveUniversalSetting("driver_texture_filtering", modes[nextIdx]);
    playSound("nav");
  };

  const OVERLAY_POSITIONS: Array<UniversalTuningSettings["fps_overlay_position"]> = [
    "top_left",
    "top_right",
    "top_center",
    "bottom_left",
    "bottom_right",
  ];

  const stepOverlayPosition = (delta: number) => {
    const cur = tuningSettings.fps_overlay_position || "top_left";
    const curIdx = OVERLAY_POSITIONS.indexOf(cur);
    const nextIdx = curIdx === -1 ? 0 : (curIdx + delta + OVERLAY_POSITIONS.length) % OVERLAY_POSITIONS.length;
    saveUniversalSetting("fps_overlay_position", OVERLAY_POSITIONS[nextIdx]);
    playSound("nav");
  };

  // Game Setting Stepper
  const stepGameSetting = (fieldId: string, delta: number) => {
    if (!activeAdapter) return;
    const field = activeAdapter.getSettingFields().find((f) => f.id === fieldId);
    if (!field) return;

    const curVal = gameConfigValues[fieldId] !== undefined ? gameConfigValues[fieldId] : field.defaultValue;
    const curIdx = field.options.findIndex((o) => o.value === curVal);
    const nextIdx = curIdx === -1 ? 0 : Math.max(0, Math.min(field.options.length - 1, curIdx + delta));
    const nextVal = field.options[nextIdx].value;

    const nextConfig = { ...gameConfigValues, [fieldId]: nextVal };
    setGameConfigValues(nextConfig);
    playSound("nav");

    // Automatically persist config to file if path exists
    if (configFilePath) {
      const serialized = activeAdapter.serialize(rawConfigFileContent, nextConfig);
      invoke("write_game_config_file", {
        gameName: selectedGame.name,
        targetPath: configFilePath,
        content: serialized,
        backupFirst: true,
      }).catch((e) => console.warn("Failed to write config:", e));
    }
  };

  // Generate Optimization Preview
  const handlePreviewOptimization = () => {
    if (!selectedGame || !hardware) return;
    const rec = gameFunOptimizer.generateRecommendation(
      selectedGame,
      optProfile,
      optTargetFps,
      hardware,
      gameConfigValues
    );
    setPreviewRecommendation(rec);
    setShowPreviewModal(true);
    playSound("switch");
  };

  // Apply Optimization
  const handleApplyOptimization = async () => {
    if (!selectedGame || !previewRecommendation || !hardware) return;
    setOptimizing(true);
    try {
      // 1. Record Previous vs New in History
      const prevJson = JSON.stringify(gameConfigValues);
      const newValuesMap: Record<string, SettingOptionValue> = {};
      previewRecommendation.changes.forEach((c) => {
        newValuesMap[c.settingId] = c.recommendedValue;
      });
      const newJson = JSON.stringify(newValuesMap);

      await invoke("record_tuning_history", {
        gameId: selectedGame.id,
        profileUsed: optProfile.toUpperCase(),
        targetFps: optTargetFps,
        previousSettings: prevJson,
        newSettings: newJson,
      });

      // 2. Write Config File with Backup
      if (activeAdapter && configFilePath) {
        const serialized = activeAdapter.serialize(rawConfigFileContent, newValuesMap);
        const writeRes = await invoke<{ success: boolean; backup_created: boolean; backup_path: string | null; error_message: string | null }>(
          "write_game_config_file",
          {
            gameName: selectedGame.name,
            targetPath: configFilePath,
            content: serialized,
            backupFirst: true,
          }
        );
        if (writeRes.success) {
          setRawConfigFileContent(serialized);
          setGameConfigValues(newValuesMap);
        }
      }

      // 3. Save Tuning settings profile
      const updatedTuning: UniversalTuningSettings = {
        ...tuningSettings,
        active_profile: optProfile,
        target_fps: optTargetFps,
        last_optimized_at: new Date().toISOString(),
      };
      setTuningSettings(updatedTuning);
      await invoke("save_game_tuning_settings", { settings: updatedTuning });

      setShowPreviewModal(false);
      showNotification(
        "Optimization Applied",
        `Configured for ${optProfile.toUpperCase()} profile targeting ~${optTargetFps} FPS.`
      );
      playSound("notification");

      // Reload history & backups
      loadGameTuning(selectedGame);
    } catch (err) {
      showNotification("Optimization Error", String(err), "error");
    } finally {
      setOptimizing(false);
    }
  };

  // Rollback to previous settings
  const handleRollback = async (historyItem: TuningHistoryEntry) => {
    if (!selectedGame || !activeAdapter) return;
    try {
      const prevVals: Record<string, SettingOptionValue> = JSON.parse(historyItem.previous_settings);
      setGameConfigValues(prevVals);

      if (configFilePath) {
        const serialized = activeAdapter.serialize(rawConfigFileContent, prevVals);
        await invoke("write_game_config_file", {
          gameName: selectedGame.name,
          targetPath: configFilePath,
          content: serialized,
          backupFirst: true,
        });
      }

      showNotification("Settings Restored", `Rolled back to settings from ${new Date(historyItem.timestamp).toLocaleTimeString()}.`);
      playSound("notification");
      loadGameTuning(selectedGame);
    } catch (err) {
      showNotification("Rollback Failed", String(err), "error");
    }
  };

  // Restore file backup
  const handleRestoreBackup = async (backupItem: ConfigBackupEntry) => {
    if (!configFilePath) return;
    try {
      await invoke("restore_game_config_backup", {
        backupFilePath: backupItem.backup_file_path,
        targetPath: configFilePath,
      });
      showNotification("Backup Restored", `Restored snapshot "${backupItem.file_name}".`);
      playSound("notification");
      if (selectedGame) loadGameTuning(selectedGame);
    } catch (err) {
      showNotification("Restore Failed", String(err), "error");
    }
  };

  // Launch GPU Control Panel
  const handleOpenGpuControlPanel = async () => {
    try {
      const msg = await invoke<string>("launch_gpu_control_panel");
      showNotification("GPU Control Panel", msg);
      playSound("launch");
    } catch (err) {
      showNotification("Control Panel Unavailable", String(err), "error");
    }
  };

  const isNvidia = hardware?.primary_gpu.vendor === "nvidia";
  const isAmd = hardware?.primary_gpu.vendor === "amd";

  return (
    <div id="tuning-view-container" className="tuning-container">
      {/* 1. TOP HARDWARE & GPU HERO CARD */}
      <div className="hardware-hero-card">
        <div className="hardware-hero-left">
          <div className={`gpu-vendor-badge ${hardware?.primary_gpu.vendor || "unknown"}`}>
            {hardware?.primary_gpu.vendor === "nvidia"
              ? "NVIDIA GEFORCE"
              : hardware?.primary_gpu.vendor === "amd"
              ? "AMD RADEON"
              : hardware?.primary_gpu.vendor === "intel"
              ? "INTEL ARC"
              : "UNIVERSAL GPU"}
          </div>
          <h2 className="gpu-title">{hardware?.primary_gpu.name || "Detecting GPU..."}</h2>
          <div className="gpu-specs-row">
            <span className="spec-pill highlight">⚡ {hardware?.primary_gpu.vram_formatted || "—"}</span>
            {hardware?.primary_gpu.driver_version && (
              <span className="spec-pill">Driver: {hardware.primary_gpu.driver_version}</span>
            )}
            <span className="spec-pill">🖥 {hardware?.display.formatted || "1920x1080 @ 60Hz"}</span>
            <span className="spec-pill">🧠 {hardware?.cpu_name || "Multi-Core CPU"}</span>
            <span className="spec-pill">💾 {hardware?.ram_total_gb || 16} GB RAM</span>
            <span className="spec-tier-badge">{hardware?.performance_tier.toUpperCase() || "MID"} TIER</span>
          </div>
        </div>

        <div className="hardware-hero-actions">
          <button
            type="button"
            className="btn btn-ghost gpu-cpl-btn"
            onClick={handleOpenGpuControlPanel}
            tabIndex={0}
            title="Open official NVIDIA/AMD graphics control panel"
          >
            ⚙ Open GPU Control Panel
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: "8px 12px", fontSize: 12 }}
            disabled={loadingHardware}
            onClick={() => fetchHardware(true)}
            tabIndex={0}
          >
            {loadingHardware ? "Detecting..." : "🔄 Refresh"}
          </button>
        </div>
      </div>

      {/* 2. GAME SELECTION RAIL WITH CAPABILITY BADGES */}
      <div className="tuning-game-select-section">
        <div className="tuning-section-header">
          <span className="tuning-section-title">🎮 Select Game to Tune</span>
          <span style={{ fontSize: 12, color: "var(--text-dim)" }}>
            {games.length} titles detected in library
          </span>
        </div>

        <div className="tuning-game-rail">
          {games.map((g, idx) => {
            const isSelected = idx === selectedGameIndex;
            const caps = adapterRegistry.getCapabilities(g);

            return (
              <div
                key={g.id}
                className={`tune-game-card ${isSelected ? "selected" : ""}`}
                tabIndex={0}
                onClick={() => {
                  onSelectGameIndex(idx);
                  playSound("nav");
                }}
                onFocus={() => {
                  if (!isSelected) {
                    onSelectGameIndex(idx);
                  }
                }}
              >
                <div
                  className="tune-game-thumb"
                  style={{ backgroundImage: g.cover_path ? `url(${coverUrl(g.cover_path)})` : undefined }}
                >
                  {g.store_id && g.store_id !== "custom" && (
                    <span className={`tune-store-badge ${g.store_id}`}>{g.store_id.toUpperCase()}</span>
                  )}
                </div>
                <div className="tune-game-info">
                  <div className="tune-game-name">{g.name}</div>
                  <div className="tune-game-caps">
                    <span className="cap-pill supported" title="Universal tuning available">
                      ✓ Universal
                    </span>
                    <span
                      className={`cap-pill ${caps.gameConfigSupported ? "supported" : "unsupported"}`}
                      title={caps.gameConfigSupported ? "Game settings adapter active" : "No game config adapter"}
                    >
                      {caps.gameConfigSupported ? "✓ Game Settings" : "✕ Game Settings"}
                    </span>
                    <span className="cap-pill supported" title="Optimization engine active">
                      ✓ Optimize
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. SUB-NAVIGATION TABS (LB / RB) */}
      <div className="tuning-tabs-bar">
        <div className="tuning-tabs-left">
          <button
            type="button"
            className={`tab ${activeTab === "universal" ? "active" : ""}`}
            tabIndex={0}
            onClick={() => {
              setActiveTab("universal");
              playSound("switch");
            }}
          >
            ⚡ Level 1: Universal Settings
          </button>
          <button
            type="button"
            className={`tab ${activeTab === "game_settings" ? "active" : ""}`}
            tabIndex={0}
            onClick={() => {
              setActiveTab("game_settings");
              playSound("switch");
            }}
          >
            🎮 Level 2: Game Settings {activeAdapter ? `(${activeAdapter.name})` : ""}
          </button>
          <button
            type="button"
            className={`tab ${activeTab === "optimize" ? "active" : ""}`}
            tabIndex={0}
            onClick={() => {
              setActiveTab("optimize");
              playSound("switch");
            }}
          >
            ✨ Level 3: GameFun Optimization
          </button>
          <button
            type="button"
            className={`tab ${activeTab === "history" ? "active" : ""}`}
            tabIndex={0}
            onClick={() => {
              setActiveTab("history");
              playSound("switch");
            }}
          >
            ↺ History & Backups ({historyRows.length + backups.length})
          </button>
        </div>

        {controllerConnected && (
          <div className="tuning-bumper-prompts">
            <ControllerPrompt action="TAB_PREVIOUS" style={promptStyle} label="LB / RB Tabs" />
          </div>
        )}
      </div>

      {/* 4. ACTIVE TAB CONTENT BODY */}
      <div className="tuning-body-area">
        {/* ==================== TAB 1: UNIVERSAL SETTINGS ==================== */}
        {activeTab === "universal" && (
          <div className="tuning-grid-layout">
            {/* Column A: FPS & Process Priority */}
            <div className="tuning-card-panel">
              <h3 className="panel-title">⚡ Process & Frame Limiting</h3>
              <p className="panel-sub">Applied when launching {selectedGame?.name || "the game"}</p>

              <div className="tune-setting-row">
                <div>
                  <div className="tune-label">FPS Limit</div>
                  <div className="tune-sub">Smooth frame-time pacing and power reduction</div>
                </div>
                <div className="tune-stepper">
                  <button type="button" className="tune-step-btn" tabIndex={0} onClick={() => stepFpsLimit(-1)}>
                    −
                  </button>
                  <span className="tune-step-val">{formatFpsLabel(tuningSettings.fps_limit)}</span>
                  <button type="button" className="tune-step-btn" tabIndex={0} onClick={() => stepFpsLimit(1)}>
                    +
                  </button>
                </div>
              </div>

              <div className="tune-setting-row">
                <div>
                  <div className="tune-label">Process Priority</div>
                  <div className="tune-sub">Windows CPU scheduling priority</div>
                </div>
                <div className="tune-stepper">
                  <button type="button" className="tune-step-btn" tabIndex={0} onClick={() => stepProcessPriority(-1)}>
                    −
                  </button>
                  <span className="tune-step-val">{(tuningSettings.process_priority || "normal").toUpperCase()}</span>
                  <button type="button" className="tune-step-btn" tabIndex={0} onClick={() => stepProcessPriority(1)}>
                    +
                  </button>
                </div>
              </div>

              <div className="tune-setting-row">
                <div>
                  <div className="tune-label">CPU Affinity</div>
                  <div className="tune-sub">Pin process to performance cores or all threads</div>
                </div>
                <div className="tune-stepper">
                  <button type="button" className="tune-step-btn" tabIndex={0} onClick={() => stepCpuAffinityMode(-1)}>
                    −
                  </button>
                  <span className="tune-step-val">
                    {tuningSettings.cpu_affinity_mode === "performance_cores" ? "PERF CORES" : "ALL CORES"}
                  </span>
                  <button type="button" className="tune-step-btn" tabIndex={0} onClick={() => stepCpuAffinityMode(1)}>
                    +
                  </button>
                </div>
              </div>

              <div className="tune-setting-row">
                <div>
                  <div className="tune-label">Power Management Plan</div>
                  <div className="tune-sub">Windows power scheme boost during gaming</div>
                </div>
                <div className="tune-stepper">
                  <button type="button" className="tune-step-btn" tabIndex={0} onClick={() => stepPowerPlan(-1)}>
                    −
                  </button>
                  <span className="tune-step-val">{(tuningSettings.power_plan || "default").toUpperCase()}</span>
                  <button type="button" className="tune-step-btn" tabIndex={0} onClick={() => stepPowerPlan(1)}>
                    +
                  </button>
                </div>
              </div>

              {/* In-Game FPS Tracker Overlay */}
              <div className="tune-setting-row">
                <div>
                  <div className="tune-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span>In-Game FPS Tracker Overlay</span>
                    <span className="spec-pill highlight" style={{ fontSize: 10, padding: "2px 6px" }}>
                      {(tuningSettings.fps_overlay_position || "top_left").replace("_", " ").toUpperCase()}
                    </span>
                  </div>
                  <div className="tune-sub">
                    Real-time exact FPS & frametime overlay (Zero game performance impact)
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ fontSize: 11, padding: "6px 10px" }}
                    tabIndex={0}
                    onClick={async () => {
                      try {
                        const pos = tuningSettings.fps_overlay_position || "top_left";
                        await invoke("toggle_fps_overlay", { enable: true, position: pos });
                        showNotification("Live HUD Preview", `FPS overlay active at ${pos.replace("_", " ")}. Auto-closing in 5s...`);
                        playSound("notification");
                        setTimeout(() => {
                          invoke("toggle_fps_overlay", { enable: false, position: pos }).catch(() => {});
                        }, 5000);
                      } catch (err) {
                        showNotification("HUD Preview Error", String(err), "error");
                      }
                    }}
                  >
                    👁 Test HUD
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ fontSize: 11, padding: "6px 10px", borderColor: "rgba(74, 222, 128, 0.3)", color: "#4ade80" }}
                    tabIndex={0}
                    onClick={() => {
                      setShowFpsDiagModal(true);
                      playSound("nav");
                    }}
                  >
                    📊 Diagnostics
                  </button>
                  <div className="tune-stepper">
                    <button
                      type="button"
                      className="tune-step-btn"
                      tabIndex={0}
                      onClick={() => {
                        saveUniversalSetting("fps_overlay_enabled", !tuningSettings.fps_overlay_enabled);
                        playSound("nav");
                      }}
                    >
                      −
                    </button>
                    <span className="tune-step-val" style={{ color: tuningSettings.fps_overlay_enabled ? "#4ade80" : "var(--text-dim)" }}>
                      {tuningSettings.fps_overlay_enabled ? "🟢 ENABLED" : "OFF"}
                    </span>
                    <button
                      type="button"
                      className="tune-step-btn"
                      tabIndex={0}
                      onClick={() => {
                        saveUniversalSetting("fps_overlay_enabled", !tuningSettings.fps_overlay_enabled);
                        playSound("nav");
                      }}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Overlay Screen Position */}
              <div className="tune-setting-row">
                <div>
                  <div className="tune-label">Overlay Screen Position</div>
                  <div className="tune-sub">Corner or edge of display where the FPS tracker appears</div>
                </div>
                <div className="tune-stepper">
                  <button type="button" className="tune-step-btn" tabIndex={0} onClick={() => stepOverlayPosition(-1)}>
                    −
                  </button>
                  <span className="tune-step-val" style={{ minWidth: 120 }}>
                    {(tuningSettings.fps_overlay_position || "top_left").replace("_", " ").toUpperCase()}
                  </span>
                  <button type="button" className="tune-step-btn" tabIndex={0} onClick={() => stepOverlayPosition(1)}>
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Column B: Driver Level (Vendor-Aware) */}
            <div className="tuning-card-panel">
              <h3 className="panel-title">
                🎮 {hardware?.primary_gpu.vendor_display || "GPU"} Driver Options
              </h3>
              <p className="panel-sub">
                {isNvidia
                  ? "NVIDIA Application Driver Profile Integration"
                  : isAmd
                  ? "AMD Radeon Adrenalin Driver Profile Integration"
                  : "Universal GPU Display & Sync Settings"}
              </p>

              <div className="tune-setting-row">
                <div>
                  <div className="tune-label">V-Sync Mode</div>
                  <div className="tune-sub">Prevent screen tearing without input lag penalties</div>
                </div>
                <div className="tune-stepper">
                  <button type="button" className="tune-step-btn" tabIndex={0} onClick={() => stepDriverVsync(-1)}>
                    −
                  </button>
                  <span className="tune-step-val">{(tuningSettings.driver_vsync || "default").toUpperCase()}</span>
                  <button type="button" className="tune-step-btn" tabIndex={0} onClick={() => stepDriverVsync(1)}>
                    +
                  </button>
                </div>
              </div>

              {/* Vendor-Aware Low Latency / Anti-Lag */}
              <div className="tune-setting-row">
                <div>
                  <div className="tune-label">
                    {isNvidia ? "NVIDIA Low Latency Mode" : isAmd ? "AMD Radeon Anti-Lag" : "Low Latency Queue"}
                  </div>
                  <div className="tune-sub">
                    {isNvidia
                      ? "Reduces render queue latency (On / Ultra)"
                      : isAmd
                      ? "AMD driver-level input latency reduction"
                      : "Standard frame-queue optimization"}
                  </div>
                </div>
                <div className="tune-stepper">
                  <button type="button" className="tune-step-btn" tabIndex={0} onClick={() => stepDriverLatencyMode(-1)}>
                    −
                  </button>
                  <span className="tune-step-val">
                    {(tuningSettings.driver_latency_mode || "default").toUpperCase()}
                  </span>
                  <button type="button" className="tune-step-btn" tabIndex={0} onClick={() => stepDriverLatencyMode(1)}>
                    +
                  </button>
                </div>
              </div>

              <div className="tune-setting-row">
                <div>
                  <div className="tune-label">Texture Filtering Quality</div>
                  <div className="tune-sub">Anisotropic filtering optimization in driver</div>
                </div>
                <div className="tune-stepper">
                  <button type="button" className="tune-step-btn" tabIndex={0} onClick={() => stepDriverTextureFiltering(-1)}>
                    −
                  </button>
                  <span className="tune-step-val">
                    {(tuningSettings.driver_texture_filtering || "default").toUpperCase()}
                  </span>
                  <button type="button" className="tune-step-btn" tabIndex={0} onClick={() => stepDriverTextureFiltering(1)}>
                    +
                  </button>
                </div>
              </div>

              {/* NVIDIA-Specific Power Management (Hidden on AMD) */}
              {isNvidia && (
                <div className="tune-setting-row">
                  <div>
                    <div className="tune-label">NVIDIA Power Management</div>
                    <div className="tune-sub">Prefer maximum clock states during gameplay</div>
                  </div>
                  <div className="tune-stepper">
                    <button
                      type="button"
                      className="tune-step-btn"
                      tabIndex={0}
                      onClick={() =>
                        saveUniversalSetting(
                          "driver_power_mode",
                          tuningSettings.driver_power_mode === "max_perf" ? "optimal" : "max_perf"
                        )
                      }
                    >
                      −
                    </button>
                    <span className="tune-step-val">
                      {tuningSettings.driver_power_mode === "max_perf" ? "MAX PERF" : "OPTIMAL"}
                    </span>
                    <button
                      type="button"
                      className="tune-step-btn"
                      tabIndex={0}
                      onClick={() =>
                        saveUniversalSetting(
                          "driver_power_mode",
                          tuningSettings.driver_power_mode === "max_perf" ? "optimal" : "max_perf"
                        )
                      }
                    >
                      +
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 2: GAME SETTINGS ==================== */}
        {activeTab === "game_settings" && (
          <div className="tuning-game-settings-area">
            {activeAdapter ? (
              <>
                <div className="game-settings-header-banner">
                  <div className="banner-info">
                    <span className="banner-tag">ACTIVE ADAPTER: {activeAdapter.name.toUpperCase()}</span>
                    <div className="banner-desc">{activeAdapter.description}</div>
                    {configFilePath && (
                      <div className="banner-path" title={configFilePath}>
                        Config: {configFilePath} {configFileFound ? "✓ Detected" : "(Will create on apply)"}
                      </div>
                    )}
                  </div>
                  <div className="banner-categories">
                    {(["all", "graphics", "upscaling", "ray_tracing", "display", "effects"] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        className={`tag-pill ${settingCategory === cat ? "active" : ""}`}
                        tabIndex={0}
                        onClick={() => {
                          setSettingCategory(cat);
                          playSound("nav");
                        }}
                      >
                        {cat === "all" ? "All Settings" : cat.replace("_", " ").toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="game-settings-grid">
                  {activeAdapter
                    .getSettingFields()
                    .filter((f) => {
                      if (settingCategory !== "all" && f.category !== settingCategory) return false;
                      if (f.vendorRequirement && hardware && f.vendorRequirement !== hardware.primary_gpu.vendor) {
                        return false;
                      }
                      return true;
                    })
                    .map((field) => {
                      const currentVal =
                        gameConfigValues[field.id] !== undefined
                          ? gameConfigValues[field.id]
                          : field.defaultValue;
                      const opt = field.options.find((o) => o.value === currentVal);
                      const displayLabel = opt ? opt.label : String(currentVal);

                      return (
                        <div key={field.id} className="game-setting-card">
                          <div className="game-setting-header">
                            <span className="game-setting-name">{field.name}</span>
                            <span className={`impact-badge ${opt?.performanceImpact || "medium"}`}>
                              {opt?.performanceImpact ? `${opt.performanceImpact.toUpperCase()} IMPACT` : field.category.toUpperCase()}
                            </span>
                          </div>
                          {field.description && <div className="game-setting-sub">{field.description}</div>}

                          <div className="game-setting-stepper-wrap">
                            <button
                              type="button"
                              className="tune-step-btn"
                              tabIndex={0}
                              onClick={() => stepGameSetting(field.id, -1)}
                            >
                              −
                            </button>
                            <span className="game-setting-value">{displayLabel}</span>
                            <button
                              type="button"
                              className="tune-step-btn"
                              tabIndex={0}
                              onClick={() => stepGameSetting(field.id, 1)}
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </>
            ) : (
              <div className="unsupported-adapter-box">
                <div className="unsupported-icon">⚙</div>
                <h3>Game-Specific Tuning Format Unavailable</h3>
                <p>
                  GameFun does not have a dedicated configuration parser for <strong>{selectedGame?.name}</strong> yet.
                </p>
                <p style={{ color: "var(--text-dim)", fontSize: 13 }}>
                  Universal settings (FPS limiter, process priorities, GPU power plans, and driver-level controls) are
                  fully functional.
                </p>
                <div style={{ marginTop: 16 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    tabIndex={0}
                    onClick={() => {
                      setActiveTab("universal");
                      playSound("switch");
                    }}
                  >
                    ⚡ Open Universal Settings
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 3: GAMEFUN OPTIMIZATION ==================== */}
        {activeTab === "optimize" && (
          <div className="tuning-optimize-area">
            <div className="optimize-profile-selector">
              {(
                [
                  { id: "quality", title: "QUALITY", desc: "Prioritize photorealistic visual fidelity & textures", icon: "💎" },
                  { id: "balanced", title: "BALANCED", desc: "Optimal balance of image clarity & stable framerates", icon: "⚖" },
                  { id: "performance", title: "PERFORMANCE", desc: "Maximize FPS and minimize rendering latency", icon: "⚡" },
                  { id: "custom", title: "CUSTOM", desc: "Manual granular control over each parameter", icon: "✎" },
                ] as const
              ).map((p) => (
                <div
                  key={p.id}
                  className={`opt-profile-card ${optProfile === p.id ? "active" : ""}`}
                  tabIndex={0}
                  onClick={() => {
                    setOptProfile(p.id);
                    playSound("nav");
                  }}
                >
                  <div className="opt-icon">{p.icon}</div>
                  <div className="opt-title">{p.title}</div>
                  <div className="opt-desc">{p.desc}</div>
                </div>
              ))}
            </div>

            {/* Target FPS Selector & Recommendation Confidence */}
            <div className="optimize-controls-card">
              <div className="opt-target-row">
                <div>
                  <div className="tune-label">Target Framerate</div>
                  <div className="tune-sub">Optimization recommendations will adapt to this target</div>
                </div>
                <div className="tune-stepper">
                  <button
                    type="button"
                    className="tune-step-btn"
                    tabIndex={0}
                    onClick={() => {
                      const presets = [30, 40, 60, 72, 90, 120, 144];
                      const idx = presets.indexOf(optTargetFps);
                      const next = idx === -1 ? 2 : Math.max(0, idx - 1);
                      setOptTargetFps(presets[next]);
                      playSound("nav");
                    }}
                  >
                    −
                  </button>
                  <span className="tune-step-val">{optTargetFps} FPS</span>
                  <button
                    type="button"
                    className="tune-step-btn"
                    tabIndex={0}
                    onClick={() => {
                      const presets = [30, 40, 60, 72, 90, 120, 144];
                      const idx = presets.indexOf(optTargetFps);
                      const next = idx === -1 ? 2 : Math.min(presets.length - 1, idx + 1);
                      setOptTargetFps(presets[next]);
                      playSound("nav");
                    }}
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="opt-confidence-row">
                <span className="conf-label">Recommendation Confidence:</span>
                <span className={`conf-badge ${activeAdapter ? "high" : "low"}`}>
                  {activeAdapter ? "High (Verified Adapter)" : "Standard (Universal Heuristics)"}
                </span>
              </div>

              <div className="opt-action-row">
                <button
                  type="button"
                  className="btn btn-primary opt-big-btn"
                  tabIndex={0}
                  autoFocus
                  onClick={handlePreviewOptimization}
                >
                  ⚡ PREVIEW & OPTIMIZE {selectedGame?.name?.toUpperCase()}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 4: HISTORY & BACKUPS ==================== */}
        {activeTab === "history" && (
          <div className="tuning-history-area">
            <div className="history-column">
              <h3 className="panel-title">↺ Optimization History</h3>
              {historyRows.length === 0 ? (
                <div className="empty-sub-notice">No previous optimizations applied yet.</div>
              ) : (
                historyRows.map((h) => (
                  <div key={h.id} className="tune-history-row" tabIndex={0}>
                    <div>
                      <strong className="hist-prof-tag">{h.profile_used} Profile</strong>
                      <div style={{ fontSize: 11, color: "var(--text-dim)" }}>
                        Target: {h.target_fps} FPS · {new Date(h.timestamp).toLocaleString()}
                      </div>
                    </div>
                    {h.rollback_available && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ fontSize: 12, padding: "6px 12px" }}
                        onClick={() => handleRollback(h)}
                        tabIndex={0}
                      >
                        ↺ Rollback
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="history-column">
              <h3 className="panel-title">💾 Config Snapshots & Backups</h3>
              {backups.length === 0 ? (
                <div className="empty-sub-notice">No configuration backups recorded yet.</div>
              ) : (
                backups.map((b) => (
                  <div key={b.backup_id} className="tune-history-row" tabIndex={0}>
                    <div>
                      <strong style={{ fontSize: 13 }}>{b.file_name}</strong>
                      <div style={{ fontSize: 11, color: "var(--text-dim)" }}>
                        Size: {Math.round(b.size_bytes / 1024)} KB · {new Date(b.timestamp).toLocaleString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ fontSize: 12, padding: "6px 12px" }}
                      onClick={() => handleRestoreBackup(b)}
                      tabIndex={0}
                    >
                      ↺ Restore
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* 5. OPTIMIZATION PREVIEW & CONFIRMATION MODAL */}
      {showPreviewModal && previewRecommendation && (
        <div id="tune-preview-modal" className="show" onClick={() => setShowPreviewModal(false)}>
          <div className="tune-preview-box" onClick={(e) => e.stopPropagation()}>
            <div className="tune-preview-header">
              <div>
                <span className="hero-eyebrow" style={{ color: "var(--accent-b)" }}>
                  GAMEFUN OPTIMIZATION PREVIEW
                </span>
                <h2 style={{ margin: "4px 0 0 0", fontSize: 24 }}>{previewRecommendation.gameName}</h2>
                <div style={{ fontSize: 13, color: "var(--text-dim)", marginTop: 4 }}>
                  {previewRecommendation.targetDescription} · Confidence:{" "}
                  <strong style={{ color: "#4ade80" }}>{previewRecommendation.confidence}</strong>
                </div>
              </div>
              <button
                type="button"
                className="details-close-btn"
                onClick={() => setShowPreviewModal(false)}
                tabIndex={0}
              >
                ✕
              </button>
            </div>

            <div className="tune-preview-hw-summary">
              <span>🖥 {previewRecommendation.hardwareSummary.gpuName}</span>
              <span>⚡ {previewRecommendation.hardwareSummary.vram}</span>
              <span>🧠 {previewRecommendation.hardwareSummary.cpuName}</span>
              <span>💾 {previewRecommendation.hardwareSummary.ram}</span>
              <span>📺 {previewRecommendation.hardwareSummary.display}</span>
            </div>

            <div className="tune-diff-table-wrap">
              <table className="tune-diff-table">
                <thead>
                  <tr>
                    <th>Setting</th>
                    <th>Current Value</th>
                    <th>Recommended Value</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRecommendation.changes.map((c) => (
                    <tr key={c.settingId} className={c.changed ? "diff-row-changed" : ""}>
                      <td>
                        <strong>{c.settingName}</strong>
                        <span className="diff-cat-tag">{c.category}</span>
                      </td>
                      <td>
                        <span className={`diff-pill ${c.changed ? "current" : "same"}`}>
                          {c.currentValueLabel}
                        </span>
                      </td>
                      <td>
                        <span className={`diff-pill ${c.changed ? "target" : "same"}`}>
                          {c.recommendedValueLabel}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {previewRecommendation.changes.length === 0 && (
                    <tr>
                      <td colSpan={3} style={{ textAlign: "center", color: "var(--text-dim)", padding: 24 }}>
                        Universal process and framerate optimizations will be applied directly.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="tune-preview-footer">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowPreviewModal(false)}
                tabIndex={0}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={optimizing}
                onClick={handleApplyOptimization}
                tabIndex={0}
                autoFocus
              >
                {optimizing ? "Applying Optimization..." : "✓ Apply Optimization"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FPS Diagnostics Modal */}
      {showFpsDiagModal && (
        <div className="tune-modal-overlay" onClick={() => setShowFpsDiagModal(false)}>
          <div
            className="tune-modal-content"
            style={{ maxWidth: 540 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tune-modal-header">
              <h3>📊 Real-Time FPS Tracker Diagnostics</h3>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowFpsDiagModal(false)}
                tabIndex={0}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: "16px 0" }}>
              <div
                style={{
                  background: "rgba(0,0,0,0.4)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  borderRadius: 12,
                  padding: 16,
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                  fontFamily: "monospace",
                  fontSize: 13,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid rgba(255,255,255,0.06)", paddingBottom: 8 }}>
                  <span style={{ color: "var(--text-dim)" }}>Tracker Status:</span>
                  <span style={{ fontWeight: "bold", color: fpsDiag?.state === "TRACKING" ? "#4ade80" : fpsDiag?.state === "PAUSED" ? "#f59e0b" : "#94a3b8" }}>
                    {fpsDiag?.state || "NO DATA"}
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid rgba(255,255,255,0.06)", paddingBottom: 8 }}>
                  <span style={{ color: "var(--text-dim)" }}>Active Provider:</span>
                  <span style={{ color: "#38bdf8", fontWeight: "bold" }}>
                    {fpsDiag?.provider || "None"}
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid rgba(255,255,255,0.06)", paddingBottom: 8 }}>
                  <span style={{ color: "var(--text-dim)" }}>Target Process PIDs:</span>
                  <span style={{ color: "#e2e8f0" }}>
                    {fpsDiag?.target_pids && fpsDiag.target_pids.length > 0 ? fpsDiag.target_pids.join(", ") : "None (Waiting for Game launch)"}
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid rgba(255,255,255,0.06)", paddingBottom: 8 }}>
                  <span style={{ color: "var(--text-dim)" }}>Game Window Hooked:</span>
                  <span style={{ color: fpsDiag?.target_window_found ? "#4ade80" : "#f87171" }}>
                    {fpsDiag?.target_window_found ? "YES (Active)" : "NO"}
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid rgba(255,255,255,0.06)", paddingBottom: 8 }}>
                  <span style={{ color: "var(--text-dim)" }}>Total Frame Samples Captured:</span>
                  <span style={{ color: "#facc15", fontWeight: "bold" }}>
                    {fpsDiag?.sample_count ?? 0} frames
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid rgba(255,255,255,0.06)", paddingBottom: 8 }}>
                  <span style={{ color: "var(--text-dim)" }}>Last Presentation Event:</span>
                  <span style={{ color: "#cbd5e1" }}>
                    {fpsDiag?.last_present_ms_ago !== undefined && fpsDiag.last_present_ms_ago >= 0
                      ? `${fpsDiag.last_present_ms_ago.toFixed(1)} ms ago`
                      : "Never"}
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 4 }}>
                  <span style={{ color: "var(--text-dim)" }}>Measured Game FPS & Frame-time:</span>
                  <span style={{ color: "#4ade80", fontWeight: "bold", fontSize: 15 }}>
                    ⚡ {fpsDiag?.measured_fps ?? 0} FPS · {fpsDiag?.frame_time_ms ? fpsDiag.frame_time_ms.toFixed(1) : "0.0"}ms
                  </span>
                </div>
              </div>
            </div>

            <div className="tune-preview-footer">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setShowFpsDiagModal(false)}
                tabIndex={0}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
