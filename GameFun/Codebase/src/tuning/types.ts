export type GpuVendor = "nvidia" | "amd" | "intel" | "unknown";

export type GpuInfo = {
  name: string;
  vendor: GpuVendor;
  vendor_display: string;
  vram_mb: number;
  vram_formatted: string;
  driver_version: string | null;
  is_primary: boolean;
  control_panel_available: boolean;
};

export type DisplayInfo = {
  resolution_width: number;
  resolution_height: number;
  refresh_rate_hz: number;
  formatted: string;
};

export type HardwareInfo = {
  primary_gpu: GpuInfo;
  secondary_gpu: GpuInfo | null;
  cpu_name: string;
  cpu_cores_physical: number;
  cpu_cores_logical: number;
  ram_total_gb: number;
  ram_total_mb: number;
  display: DisplayInfo;
  os_name: string;
  performance_tier: "entry" | "mid" | "high" | "enthusiast";
};

export type UniversalTuningSettings = {
  id?: number | null;
  game_id: number;
  fps_limit: number | null; // 0 = unlimited, 30, 40, 60, 72, 90, 120, 144, etc.
  process_priority: "normal" | "above_normal" | "high";
  cpu_affinity_mode: "all_cores" | "performance_cores" | "custom";
  cpu_affinity_mask: number | null;
  custom_launch_args: string | null;
  custom_working_dir: string | null;
  run_as_admin: boolean;
  window_mode_override: "default" | "fullscreen" | "borderless" | "windowed";
  power_plan: "default" | "high_performance" | "ultimate_performance";
  // Driver-level options (vendor-aware)
  driver_vsync: "default" | "on" | "off" | "adaptive";
  driver_latency_mode: "default" | "on" | "ultra" | "anti_lag" | "anti_lag_plus" | "chill";
  driver_power_mode: "default" | "optimal" | "max_perf";
  driver_texture_filtering: "default" | "high_quality" | "quality" | "performance" | "high_performance";
  shader_cache_mode: "default" | "unlimited" | "driver";
  // Optimization state
  active_profile: "quality" | "balanced" | "performance" | "custom";
  target_fps: number;
  fps_overlay_enabled: boolean;
  fps_overlay_position: "top_left" | "top_right" | "bottom_left" | "bottom_right" | "top_center";
  last_optimized_at: string | null;
  custom_settings_json: string;
};

export type GameTuningCapability = {
  universalSupported: boolean;
  gameConfigSupported: boolean;
  optimizationSupported: boolean;
  driverProfileSupported: boolean;
  adapterName?: string;
  adapterDescription?: string;
  configLocation?: string | null;
  configFound?: boolean;
};

export type SettingOptionValue = string | number | boolean;

export type SettingOptionDef = {
  label: string;
  value: SettingOptionValue;
  description?: string;
  performanceImpact?: "low" | "medium" | "high" | "very_high";
  vendorRequirement?: GpuVendor;
};

export type GameSettingCategory = "graphics" | "upscaling" | "ray_tracing" | "display" | "effects";

export type GameSettingField = {
  id: string;
  name: string;
  category: GameSettingCategory;
  description?: string;
  options: SettingOptionDef[];
  defaultValue: SettingOptionValue;
  currentValue: SettingOptionValue;
  vendorRequirement?: GpuVendor;
};

export type OptimizationProfileType = "quality" | "balanced" | "performance" | "custom";

export type TargetFpsPreset = 30 | 40 | 60 | 72 | 90 | 120 | 144 | 0;

export type OptimizationRecommendation = {
  gameId: number;
  gameName: string;
  profile: OptimizationProfileType;
  targetFps: number;
  confidence: "High" | "Medium" | "Low";
  targetDescription: string;
  hardwareSummary: {
    gpuName: string;
    vram: string;
    cpuName: string;
    ram: string;
    display: string;
  };
  changes: Array<{
    settingId: string;
    settingName: string;
    category: GameSettingCategory;
    currentValueLabel: string;
    currentValue: SettingOptionValue;
    recommendedValueLabel: string;
    recommendedValue: SettingOptionValue;
    changed: boolean;
  }>;
};

export type TuningHistoryEntry = {
  id: number;
  game_id: number;
  profile_used: string;
  target_fps: number;
  previous_settings: string;
  new_settings: string;
  timestamp: string;
  rollback_available: boolean;
};

export type ConfigBackupEntry = {
  backup_id: string;
  game_id: number;
  game_name: string;
  file_name: string;
  file_path: string;
  backup_file_path: string;
  timestamp: string;
  size_bytes: number;
};
