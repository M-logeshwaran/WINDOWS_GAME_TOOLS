import { ControllerPromptStyle } from "../controller/ControllerPrompt";
import { VibrationIntensity, AnalogSensitivity } from "../controller/ControllerManager";
import { SoundEventKey } from "../services/audioEngine";

export type Game = {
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
  backup_mode?: "default" | "override" | "session" | null;
  canonical_game_id?: string | null;
  store_id?: string | null;
  store_game_id?: string | null;
  install_status?: "installed" | "owned" | "available" | "not_installed" | "unknown" | null;
  price_info?: string | null;
  developer?: string | null;
  publisher?: string | null;
  release_date?: string | null;
  description?: string | null;
};

export type StoreProviderInfo = {
  id: string;
  name: string;
  display_name: string;
  logo: string;
  installed: boolean;
  enabled: boolean;
  supports_library_scan: boolean;
  supports_game_launch: boolean;
  supports_game_details: boolean;
  supports_online_search: boolean;
  supports_price: boolean;
  supports_profile: boolean;
  supports_big_screen: boolean;
  supports_deep_links: boolean;
  executable_path?: string | null;
  launch_uri?: string | null;
  big_screen_uri?: string | null;
};

export type StoreScanResult = {
  store_id: string;
  store_name: string;
  detected: boolean;
  games_count: number;
  new_games_count: number;
};

export type ScanLaunchersReport = {
  total_launchers_detected: number;
  total_games_found: number;
  total_new_games: number;
  store_results: StoreScanResult[];
};

export type OnlineStorePrice = {
  store_id: string;
  store_name: string;
  formatted_price: string;
  initial_price?: string | null;
  discount_percent: number;
  is_free: boolean;
  store_url: string;
  direct_link?: string | null;
};

export type OnlineSearchResultItem = {
  id: number;
  store_game_id?: string;
  name: string;
  canonical_game_id: string;
  store_id: string;
  store_name: string;
  cover_image: string;
  header_image: string;
  background_image?: string | null;
  release_year?: string;
  price?: OnlineStorePrice;
  is_installed: boolean;
  is_in_library: boolean;
  local_game_id?: number | null;
  is_dlc?: boolean;
};

export type OnlineMovie = {
  id: number;
  name: string;
  thumbnail: string;
  mp4_url?: string | null;
  webm_url?: string | null;
};

export type OnlineGameDetails = {
  store_id: string;
  store_name: string;
  store_game_id: string;
  canonical_game_id: string;
  name: string;
  developer: string;
  publisher: string;
  release_date: string;
  description: string;
  short_description: string;
  genres: string[];
  categories: string[];
  header_image: string;
  background_image: string;
  screenshots: string[];
  movies?: OnlineMovie[];
  prices: OnlineStorePrice[];
  is_installed: boolean;
  is_in_library: boolean;
  local_game_id?: number | null;
};

export type SteamProfileData = {
  steam_id: string;
  persona_name: string;
  avatar_url: string;
  profile_url: string;
  real_name?: string | null;
  state_message?: string | null;
  total_games_count?: number | null;
  is_private: boolean;
  total_steam_playtime_minutes?: number | null;
};

export type HistoryRow = {
  id: number;
  game_id: number;
  game_name: string;
  start_time: string;
  end_time: string;
  duration: number;
  duration_seconds: number;
};

export type HistoryViewMode = "grid" | "compact" | "list" | "timeline";
export type HistoryDateFilter = "all" | "today" | "yesterday" | "7days" | "30days" | "this_month" | "last_month" | "this_year";
export type HistoryActivityFilter = "all" | "short" | "medium" | "long";
export type HistorySortMode = "recent" | "playtime" | "sessions" | "longest" | "name";

export type ActiveSessionDto = {
  game_id: number;
  game_name: string;
  start_time: string;
  duration_seconds: number;
};

export type GameSession = {
  id: number;
  gameId: number;
  gameName: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  durationSeconds: number;
  formattedDuration: string;
  relativeTime: string;
  startDate: Date;
  endDate: Date;
};

export type GameHistoryGroup = {
  gameId: number;
  gameName: string;
  game?: Game;
  totalDurationMinutes: number;
  totalDurationSeconds: number;
  sessionCount: number;
  sessions: GameSession[];
  lastPlayedDate: Date;
  lastPlayedFormatted: string;
  firstPlayedDate: Date;
};

export type DateGroup = {
  key: string;
  label: string;
  subLabel?: string;
  date: Date;
  totalDurationSeconds: number;
  totalDurationMinutes: number;
  sessionCount: number;
  gameGroups: GameHistoryGroup[];
};

export function formatHistDuration(seconds: number, minutesFallback: number = 0): string {
  const effectiveSec = seconds > 0 ? seconds : minutesFallback * 60;
  if (effectiveSec <= 0) return "< 1m";
  if (effectiveSec < 60) return `${effectiveSec}s`;
  const m = Math.floor(effectiveSec / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM === 0 ? `${h}h` : `${h}h ${remM}m`;
}

export function formatExactTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function formatRelativeTime(date: Date): string {
  const now = new Date();
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function formatHeaderDate(date: Date): { label: string; subLabel: string } {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((today.getTime() - targetDay.getTime()) / (1000 * 60 * 60 * 24));

  const fullDateStr = date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  if (diffDays === 0) {
    return { label: "TODAY", subLabel: fullDateStr };
  } else if (diffDays === 1) {
    return { label: "YESTERDAY", subLabel: fullDateStr };
  } else if (diffDays < 7) {
    return {
      label: date.toLocaleDateString(undefined, { weekday: "long" }).toUpperCase(),
      subLabel: fullDateStr,
    };
  } else {
    return {
      label: date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" }).toUpperCase(),
      subLabel: fullDateStr,
    };
  }
}

export type Profile = {
  username: string;
  display_name: string;
  bio: string;
  profile_image: string | null;
  favorite_game: number | null;
  banner_image?: string | null;
  profile_theme?: string | null;
  steam_id?: string | null;
  steam_connected?: boolean | null;
};

export type Settings = {
  theme: string;
  accent_color: string;
  animation_settings: string;
  sound_settings: string;
  controller_settings: string;
  library_view: string;
  list_density: string;
  sort_mode: string;
  sort_direction: string;
  animation_intensity: string;
  background_blur: number;
  ui_scale: number;
  card_scale: number;
  background_music: string;
  background_music_volume: number;
  common_backup_path: string | null;
  backup_mode?: "override" | "session";
  default_library_store?: string | null;
  enabled_stores?: string | null;
  show_store_badges?: boolean | null;
  show_store_rows_home?: boolean | null;
  prefer_steam_big_picture?: boolean | null;
  search_provider?: string | null;
  search_default_sort?: string | null;
  steam_id?: string | null;
  steam_connected?: boolean | null;
  profile_theme?: string | null;
  profile_banner?: string | null;
  show_profile_badges?: boolean | null;
  show_profile_stats?: boolean | null;
  custom_wallpaper_enabled?: boolean | null;
  custom_wallpaper_path?: string | null;
  custom_store_paths?: string | null;
  home_show_recent?: boolean | null;
  home_show_launchers?: boolean | null;
  home_show_games?: boolean | null;
  bg_pos_x?: number | null;
  bg_pos_y?: number | null;
  bg_scale?: number | null;
  bg_fade_left?: number | null;
  bg_fade_right?: number | null;
  bg_fade_top?: number | null;
  bg_fade_bottom?: number | null;
  bg_animation_style?: "none" | "zoom" | "drift" | "ken_burns" | string | null;
  bg_animation_speed?: "slow" | "normal" | "fast" | string | null;
  bg_animation_strength?: number | null;
};

export type LibraryView = "grid" | "list";
export type SortMode = "name" | "recent" | "playtime" | "launches" | "date_added" | "favorites";
export type SortDirection = "ascending" | "descending";
export type GameDraft = {
  name: string;
  exe_path: string;
  working_directory: string;
  launch_arguments: string;
  cover_path: string;
  wallpaper_path: string;
  logo_path: string;
  priority: "normal" | "above_normal" | "high";
  save_source_path: string;
  backup_path: string;
  tags: string;
  backup_mode: "default" | "override" | "session";
};

export const VIEWS = ["home", "library", "tuning", "search", "history", "profile", "settings"] as const;
export type View = (typeof VIEWS)[number];

export const ACCENTS = [
  ["#4c7dff", "#9b5cff"],
  ["#ff5c8a", "#ff8a5c"],
  ["#2fd97e", "#1fb6a8"],
  ["#ffb347", "#ff5c5c"],
  ["#5cf0ff", "#4c7dff"],
];

export type SoundSettings = {
  master: number; // 0-100
  bg_music_enabled?: boolean;
  events: Partial<Record<SoundEventKey, string>>; // event -> file path
};
export const DEFAULT_SOUND_SETTINGS: SoundSettings = { master: 70, bg_music_enabled: true, events: {} };

export type ControllerSettingsState = {
  promptStyle: ControllerPromptStyle;
  vibrationEnabled: boolean;
  vibrationIntensity: VibrationIntensity;
  deadzone: number;
  analogSensitivity: AnalogSensitivity;
};

export const DEFAULT_CONTROLLER_SETTINGS: ControllerSettingsState = {
  promptStyle: "xbox",
  vibrationEnabled: true,
  vibrationIntensity: "medium",
  deadzone: 0.15,
  analogSensitivity: "normal",
};
