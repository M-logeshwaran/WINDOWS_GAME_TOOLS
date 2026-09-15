import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ControllerManager, type ControllerAction, type ControllerSnapshot, type VibrationIntensity, type AnalogSensitivity } from "./controller/ControllerManager";
import { FocusManager } from "./controller/FocusManager";
import { ControllerPrompt, type ControllerPromptStyle } from "./controller/ControllerPrompt";
import { VirtualKeyboard } from "./components/VirtualKeyboard";
import { ControllerTest } from "./components/ControllerTest";
import { ArtworkViewer } from "./components/ArtworkViewer";
import { TuningView } from "./components/TuningView";
import { audioEngine, type SoundEventKey, SOUND_EVENTS } from "./services/audioEngine";
import { HomeView } from "./views/HomeView";
import { LibraryView } from "./views/LibraryView";
import { SearchView } from "./views/SearchView";
import { HistoryView } from "./views/HistoryView";
import { ProfileView } from "./views/ProfileView";
import { SettingsView } from "./views/SettingsView";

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

type StoreProviderInfo = {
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

type StoreScanResult = {
  store_id: string;
  store_name: string;
  detected: boolean;
  games_count: number;
  new_games_count: number;
};

type ScanLaunchersReport = {
  total_launchers_detected: number;
  total_games_found: number;
  total_new_games: number;
  store_results: StoreScanResult[];
};

type OnlineStorePrice = {
  store_id: string;
  store_name: string;
  formatted_price: string;
  initial_price?: string | null;
  discount_percent: number;
  is_free: boolean;
  store_url: string;
  direct_link?: string | null;
};

type OnlineSearchResultItem = {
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

type OnlineMovie = {
  id: number;
  name: string;
  thumbnail: string;
  mp4_url?: string | null;
  webm_url?: string | null;
};

type OnlineGameDetails = {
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

type SteamProfileData = {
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

type HistoryRow = {
  id: number;
  game_id: number;
  game_name: string;
  start_time: string;
  end_time: string;
  duration: number;
  duration_seconds: number;
};

type HistoryViewMode = "grid" | "compact" | "list" | "timeline";
type HistoryDateFilter = "all" | "today" | "yesterday" | "7days" | "30days" | "this_month" | "last_month" | "this_year";
type HistoryActivityFilter = "all" | "short" | "medium" | "long";
type HistorySortMode = "recent" | "playtime" | "sessions" | "longest" | "name";

type ActiveSessionDto = {
  game_id: number;
  game_name: string;
  start_time: string;
  duration_seconds: number;
};

type GameSession = {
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

type GameHistoryGroup = {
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

type DateGroup = {
  key: string;
  label: string;
  subLabel?: string;
  date: Date;
  totalDurationSeconds: number;
  totalDurationMinutes: number;
  sessionCount: number;
  gameGroups: GameHistoryGroup[];
};

function formatHistDuration(seconds: number, minutesFallback: number = 0): string {
  const effectiveSec = seconds > 0 ? seconds : minutesFallback * 60;
  if (effectiveSec <= 0) return "< 1m";
  if (effectiveSec < 60) return `${effectiveSec}s`;
  const m = Math.floor(effectiveSec / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM === 0 ? `${h}h` : `${h}h ${remM}m`;
}

function formatExactTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatRelativeTime(date: Date): string {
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

function formatHeaderDate(date: Date): { label: string; subLabel: string } {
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

type Profile = {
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

type Settings = {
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

type LibraryView = "grid" | "list";
type SortMode = "name" | "recent" | "playtime" | "launches" | "date_added" | "favorites";
type SortDirection = "ascending" | "descending";
type GameDraft = {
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

const VIEWS = ["home", "library", "tuning", "search", "history", "profile", "settings"] as const;
type View = (typeof VIEWS)[number];

const ACCENTS = [
  ["#4c7dff", "#9b5cff"],
  ["#ff5c8a", "#ff8a5c"],
  ["#2fd97e", "#1fb6a8"],
  ["#ffb347", "#ff5c5c"],
  ["#5cf0ff", "#4c7dff"],
];

type SoundSettings = {
  master: number; // 0-100
  bg_music_enabled?: boolean;
  events: Partial<Record<SoundEventKey, string>>; // event -> file path
};
const DEFAULT_SOUND_SETTINGS: SoundSettings = { master: 70, bg_music_enabled: true, events: {} };

type ControllerSettingsState = {
  promptStyle: ControllerPromptStyle;
  vibrationEnabled: boolean;
  vibrationIntensity: VibrationIntensity;
  deadzone: number;
  analogSensitivity: AnalogSensitivity;
};
const DEFAULT_CONTROLLER_SETTINGS: ControllerSettingsState = {
  promptStyle: "playstation",
  vibrationEnabled: true,
  vibrationIntensity: "medium",
  deadzone: 0.32,
  analogSensitivity: "normal",
};

function parseControllerSettings(raw: string | undefined): ControllerSettingsState {
  if (!raw) return DEFAULT_CONTROLLER_SETTINGS;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return {
        promptStyle: parsed.promptStyle || "playstation",
        vibrationEnabled: typeof parsed.vibrationEnabled === "boolean" ? parsed.vibrationEnabled : true,
        vibrationIntensity: parsed.vibrationIntensity || "medium",
        deadzone: typeof parsed.deadzone === "number" ? parsed.deadzone : 0.32,
        analogSensitivity: parsed.analogSensitivity || "normal",
      };
    }
  } catch {}
  return DEFAULT_CONTROLLER_SETTINGS;
}

function parseSoundSettings(raw: string | undefined): SoundSettings {
  if (!raw) return DEFAULT_SOUND_SETTINGS;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return {
        master: typeof parsed.master === "number" ? Math.max(0, Math.min(100, parsed.master)) : 70,
        bg_music_enabled: typeof parsed.bg_music_enabled === "boolean" ? parsed.bg_music_enabled : true,
        events: typeof parsed.events === "object" && parsed.events ? parsed.events : {},
      };
    }
  } catch {}
  return DEFAULT_SOUND_SETTINGS;
}

function fileLabel(path?: string) {
  if (!path) return "Default tone";
  return path.split(/[\\/]/).pop() || path;
}

function fmtTime(min: number) {
  const h = Math.floor(min / 60);
  return h > 0 ? `${h}h ${min % 60}m` : `${min}m`;
}

function coverUrl(path: string | null | undefined) {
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

export default function App() {
  const [games, setGames] = useState<Game[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [storeProviders, setStoreProviders] = useState<StoreProviderInfo[]>([]);

  const [view, setView] = useState<View>("home");
  const [currentDateTime, setCurrentDateTime] = useState(() => new Date());
  const [selRail, setSelRail] = useState(0);
  const [libFilter, setLibFilter] = useState<"all" | "favorites" | "recent">("all");
  const [libTypeFilter, setLibTypeFilter] = useState<"all" | "games" | "stores">("all");
  const [libStoreFilter, setLibStoreFilter] = useState<string>("all");
  const [quickOpen, setQuickOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{ title: string; sub: string; onOk: () => void } | null>(null);
  const [notif, setNotif] = useState<{ t: string; d: string } | null>(null);
  const [launching, setLaunching] = useState<Game | null>(null);
  const [actionGame, setActionGame] = useState<Game | null>(null);
  const [saveStatus, setSaveStatus] = useState<{ source_path: string | null; backup_path: string; has_save_files: boolean } | null>(null);
  const [editingGame, setEditingGame] = useState<Game | null>(null);
  const [editName, setEditName] = useState("");
  const [editExePath, setEditExePath] = useState("");
  const [editWorkingDirectory, setEditWorkingDirectory] = useState("");
  const [editArguments, setEditArguments] = useState("");
  const [editCoverPath, setEditCoverPath] = useState("");
  const [editWallpaperPath, setEditWallpaperPath] = useState("");
  const [editLogoPath, setEditLogoPath] = useState("");
  const [editPriority, setEditPriority] = useState<Game["priority"]>("normal");
  type VkTarget = {
    title: string;
    value: string;
    onChange: (val: string) => void;
    placeholder?: string;
    onSubmit?: (val?: string) => void;
  };
  const [vkTarget, setVkTarget] = useState<VkTarget | null>(null);
  const [artworkGame, setArtworkGame] = useState<Game | null>(null);
  const [consoleTheme, setConsoleTheme] = useState<string>("neon");

  const [editSaveSource, setEditSaveSource] = useState("");
  const [editBackupPath, setEditBackupPath] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editBackupMode, setEditBackupMode] = useState<"default" | "override" | "session">("default");
  const [setSection, setSetSection] = useState<"background" | "appearance" | "sound" | "controller" | "display" | "library" | "history" | "search" | "stores" | "profile" | "data" | "advanced" | "general">("background");
  const [selectedTrailerIdx, setSelectedTrailerIdx] = useState(0);
  const [previewScreenshotUrl, setPreviewScreenshotUrl] = useState<string | null>(null);
  const [soundSettings, setSoundSettings] = useState<SoundSettings>(DEFAULT_SOUND_SETTINGS);
  const [controllerSettings, setControllerSettings] = useState<ControllerSettingsState>(DEFAULT_CONTROLLER_SETTINGS);
  const [vkOpen, setVkOpen] = useState(false);
  const [startup, setStartup] = useState(true);
  const [libraryView, setLibraryView] = useState<LibraryView>("grid");
  const [sortMode, setSortMode] = useState<SortMode>("date_added");
  const [sortDirection, setSortDirection] = useState<SortDirection>("descending");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [showMoreTagsModal, setShowMoreTagsModal] = useState(false);
  const [newCustomTag, setNewCustomTag] = useState("");
  const [fetchingArtwork, setFetchingArtwork] = useState(false);
  const [fetchingTags, setFetchingTags] = useState(false);
  const [uiScale, setUiScale] = useState(100);
  const [backgroundGames, setBackgroundGames] = useState<[Game | null, Game | null]>([null, null]);
  const [backgroundLayer, setBackgroundLayer] = useState(0);
  const [search, setSearch] = useState("");
  const [scanningSteam, setScanningSteam] = useState(false);
  const [commonBackupPath, setCommonBackupPath] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [gameDraft, setGameDraft] = useState<GameDraft>({ name: "", exe_path: "", working_directory: "", launch_arguments: "", cover_path: "", wallpaper_path: "", logo_path: "", priority: "normal", save_source_path: "", backup_path: "", tags: "", backup_mode: "default" });

  // Library Filter & Sort modal
  const [showLibFilterModal, setShowLibFilterModal] = useState(false);

  // Offline Warning Alert modal
  const [offlineAlertOpen, setOfflineAlertOpen] = useState<{ actionName: string } | null>(null);

  // Scan Launchers Flow modal
  const [showScanModal, setShowScanModal] = useState(false);
  const [scanReport, setScanReport] = useState<ScanLaunchersReport | null>(null);
  const [scanningPhase, setScanningPhase] = useState<"idle" | "scanning" | "done">("idle");

  // Store Detail modal
  const [selectedStoreDetail, setSelectedStoreDetail] = useState<StoreProviderInfo | null>(null);

  // Search view state
  const [searchOnlineQuery, setSearchOnlineQuery] = useState("");
  const [searchOnlineFilter, setSearchOnlineFilter] = useState("all");
  const [searchSortMode, setSearchSortMode] = useState<"relevance" | "name" | "price_low_high" | "price_high_low" | "discount">("relevance");
  const [searchResults, setSearchResults] = useState<OnlineSearchResultItem[]>([]);
  const [searchingOnline, setSearchingOnline] = useState(false);
  const [selectedGameDetails, setSelectedGameDetails] = useState<OnlineGameDetails | null>(null);
  const [loadingGameDetails, setLoadingGameDetails] = useState(false);
  const [installModalGame, setInstallModalGame] = useState<OnlineGameDetails | Game | null>(null);
  const [onlineBackgroundUrl, setOnlineBackgroundUrl] = useState<string | null>(null);

  // Profile Steam sync modal & data
  const [showProfileSyncModal, setShowProfileSyncModal] = useState(false);
  const [steamInputId, setSteamInputId] = useState("");
  const [syncingSteamProfile, setSyncingSteamProfile] = useState(false);
  const [steamProfileData, setSteamProfileData] = useState<SteamProfileData | null>(null);

  const notifTimer = useRef<number | undefined>(undefined);
  const soundSettingsRef = useRef(soundSettings);
  const viewRef = useRef(view);
  const gamesRef = useRef(games);
  const selRailRef = useRef(selRail);
  const libFilterRef = useRef(libFilter);
  const searchRef = useRef(search);
  const searchOnlineFilterRef = useRef(searchOnlineFilter);
  const searchOnlineQueryRef = useRef(searchOnlineQuery);
  const controllerRef = useRef(new ControllerManager());
  const focusRef = useRef(new FocusManager());
  const [controllerConnected, setControllerConnected] = useState(false);
  const [controllerDeviceName, setControllerDeviceName] = useState("");

  useEffect(() => { viewRef.current = view; }, [view]);
  useEffect(() => { soundSettingsRef.current = soundSettings; }, [soundSettings]);
  useEffect(() => { gamesRef.current = games; }, [games]);
  useEffect(() => { selRailRef.current = selRail; }, [selRail]);
  useEffect(() => { libFilterRef.current = libFilter; }, [libFilter]);
  useEffect(() => { searchRef.current = search; }, [search]);
  useEffect(() => { searchOnlineFilterRef.current = searchOnlineFilter; }, [searchOnlineFilter]);
  useEffect(() => { searchOnlineQueryRef.current = searchOnlineQuery; }, [searchOnlineQuery]);

  function setNativeInputValue(el: HTMLElement, val: string) {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const prototype = el instanceof HTMLInputElement
        ? window.HTMLInputElement.prototype
        : window.HTMLTextAreaElement.prototype;
      const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
      if (descriptor && descriptor.set) {
        descriptor.set.call(el, val);
      } else {
        el.value = val;
      }
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  useEffect(() => {
    const handleActivateElement = (e: Event) => {
      if (!controllerConnected && !document.documentElement.classList.contains("controller-mode")) {
        return;
      }
      const customEv = e as CustomEvent<{ element: HTMLElement }>;
      const el = customEv.detail?.element;
      if (!el) return;

      if (el.closest("#virtual-keyboard")) return;

      if ((el instanceof HTMLInputElement && el.type !== "range") || el instanceof HTMLTextAreaElement) {
        const placeholder = el.placeholder || el.getAttribute("aria-label") || "Type text...";
        const title = el.getAttribute("data-vk-title") || el.placeholder || "Virtual Keyboard";

        setVkTarget({
          title,
          value: el.value || "",
          placeholder,
          onChange: (val: string) => {
            setNativeInputValue(el, val);
          },
          onSubmit: (val?: string) => {
            const finalVal = val !== undefined ? val : el.value;
            setNativeInputValue(el, finalVal);
            if (el.classList.contains("search-input-field")) {
              executeOnlineSearch(finalVal, searchOnlineFilterRef.current);
            }
          },
        });
      }
    };
    window.addEventListener("gamefun-activate-element", handleActivateElement);
    return () => window.removeEventListener("gamefun-activate-element", handleActivateElement);
  }, [controllerConnected]);

  const [historyLayout, setHistoryLayout] = useState<HistoryViewMode>(() => {
    return (localStorage.getItem("gamefun_history_layout") as HistoryViewMode) || "grid";
  });
  const [histDateFilter, setHistDateFilter] = useState<HistoryDateFilter>("all");
  const [histGameFilter, setHistGameFilter] = useState<number | "all">("all");
  const [histStoreFilter, setHistStoreFilter] = useState<string>("all");
  const [histActivityFilter, setHistActivityFilter] = useState<HistoryActivityFilter>("all");
  const [histSortMode, setHistSortMode] = useState<HistorySortMode>("recent");
  const [histSearch, setHistSearch] = useState("");
  const [detailHistGame, setDetailHistGame] = useState<Game | null>(null);
  const [showClearHistConfirm, setShowClearHistConfirm] = useState(false);
  const [activeSessions, setActiveSessions] = useState<ActiveSessionDto[]>([]);

  useEffect(() => {
    let mounted = true;
    const pollActive = async () => {
      try {
        const sessions = await invoke<ActiveSessionDto[]>("get_active_sessions");
        if (mounted) setActiveSessions(sessions);
      } catch {}
    };
    pollActive();
    const interval = setInterval(pollActive, 2000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  async function applyConsoleTheme(themeName: string) {
    setConsoleTheme(themeName);
    document.documentElement.setAttribute("data-theme", themeName);
    if (settings && settings.theme !== themeName) {
      const next = { ...settings, theme: themeName };
      setSettings(next);
      await invoke("save_settings", { settings: next });
    }
  }

  const refreshGames = useCallback(async () => {
    const g = await invoke<Game[]>("get_games");
    setGames(g);
    if (g.length > 0) {
      setBackgroundGames((prev) => (prev[0] ? prev : [g[0], g[0]]));
    }
  }, []);
  const refreshHistory = useCallback(async () => {
    const h = await invoke<HistoryRow[]>("get_history");
    setHistory(h);
  }, []);
  const refreshLaunchers = useCallback(async () => {
    try {
      const providers = await invoke<StoreProviderInfo[]>("detect_launchers");
      setStoreProviders(providers);
    } catch {}
  }, []);

  useEffect(() => {
    const handleBack = () => {
      if (offlineAlertOpen) { setOfflineAlertOpen(null); focusRef.current.popFocus(); return; }
      if (previewScreenshotUrl) { setPreviewScreenshotUrl(null); focusRef.current.popFocus(); return; }
      if (showLibFilterModal) { setShowLibFilterModal(false); focusRef.current.popFocus(); return; }
      if (selectedStoreDetail) { setSelectedStoreDetail(null); focusRef.current.popFocus(); return; }
      if (showScanModal) { setShowScanModal(false); focusRef.current.popFocus(); return; }
      if (showProfileSyncModal) { setShowProfileSyncModal(false); focusRef.current.popFocus(); return; }
      if (installModalGame) { setInstallModalGame(null); focusRef.current.popFocus(); return; }
      if (selectedGameDetails) { setSelectedGameDetails(null); focusRef.current.popFocus(); return; }
      if (showClearHistConfirm) { setShowClearHistConfirm(false); focusRef.current.popFocus(); return; }
      if (detailHistGame) { setDetailHistGame(null); focusRef.current.popFocus(); return; }
      if (showMoreTagsModal) { setShowMoreTagsModal(false); focusRef.current.popFocus(); return; }
      if (artworkGame) { setArtworkGame(null); focusRef.current.popFocus(); return; }
      if (confirmState) { setConfirmState(null); focusRef.current.popFocus(); return; }
      if (vkTarget) { setVkTarget(null); focusRef.current.popFocus(); return; }
      if (vkOpen) { setVkOpen(false); focusRef.current.popFocus(); return; }
      if (quickOpen) { setQuickOpen(false); focusRef.current.popFocus(); return; }
      if (actionGame) { setActionGame(null); focusRef.current.popFocus(); return; }
      if (editingGame) { setEditingGame(null); focusRef.current.popFocus(); return; }
      if (addOpen) { setAddOpen(false); focusRef.current.popFocus(); return; }
      if (view !== "home") goView("home");
    };
    window.addEventListener("gamefun-controller-back", handleBack);
    return () => window.removeEventListener("gamefun-controller-back", handleBack);
  }, [actionGame, addOpen, artworkGame, confirmState, detailHistGame, editingGame, installModalGame, offlineAlertOpen, previewScreenshotUrl, quickOpen, selectedGameDetails, selectedStoreDetail, showClearHistConfirm, showLibFilterModal, showMoreTagsModal, showProfileSyncModal, showScanModal, view, vkOpen, vkTarget]);

  async function scanAllLaunchersFlow() {
    focusRef.current.pushFocus();
    setShowScanModal(true);
    setScanningPhase("scanning");
    playSound("switch");
    window.setTimeout(() => {
      focusRef.current.focusFirstInModal();
    }, 40);
    try {
      const report = await invoke<ScanLaunchersReport>("scan_all_launchers_detailed");
      setScanReport(report);
      setScanningPhase("done");
      await refreshGames();
      await refreshLaunchers();
      playSound("notification");
      window.setTimeout(() => {
        focusRef.current.focusFirstInModal();
      }, 50);
    } catch (error) {
      setScanningPhase("done");
      showNotif("Scan failed", String(error), "error");
      window.setTimeout(() => {
        focusRef.current.focusFirstInModal();
      }, 50);
    }
  }

  async function launchStoreApp(storeId: string, bigScreen: boolean = false) {
    try {
      if (bigScreen) {
        await invoke("launch_store_big_picture", { storeId });
        showNotif("Opening Big Picture", `Launching ${storeId.toUpperCase()} Big Picture Mode...`);
      } else {
        await invoke("launch_store", { storeId });
        showNotif("Opening Launcher", `Launching ${storeId.toUpperCase()}...`);
      }
      playSound("launch");
    } catch (error) {
      showNotif("Launch failed", String(error), "error");
    }
  }

  async function executeOnlineSearch(queryText: string, storeFilter: string = "all") {
    if (!queryText.trim()) {
      setSearchResults([]);
      setOnlineBackgroundUrl(null);
      return;
    }
    if (!await verifyInternet("Online Search")) {
      return;
    }
    setSearchingOnline(true);
    try {
      const results = await invoke<OnlineSearchResultItem[]>("search_online_games", {
        query: queryText.trim(),
        storeFilter: storeFilter === "all" ? null : storeFilter,
      });
      setSearchResults(results);
      if (results.length === 0) {
        showNotif("No Games Found", `No online results found for "${queryText.trim()}".`);
      }
    } catch (error) {
      showNotif("Search Error", String(error), "error");
    } finally {
      setSearchingOnline(false);
    }
  }

  async function openOnlineGameDetails(item: OnlineSearchResultItem) {
    if (!await verifyInternet("Store Details")) {
      return;
    }
    focusRef.current.pushFocus();
    setLoadingGameDetails(true);
    setSelectedTrailerIdx(0);
    setPreviewScreenshotUrl(null);
    try {
      const details = await invoke<OnlineGameDetails>("get_game_details_online", {
        store: item.store_id,
        storeGameId: item.store_game_id || String(item.id),
      });
      setSelectedGameDetails(details);
      playSound("switch");
      window.setTimeout(() => {
        focusRef.current.focusFirstInModal();
      }, 50);
    } catch (error) {
      showNotif("Store Details Unavailable", String(error), "error");
    } finally {
      setLoadingGameDetails(false);
    }
  }

  async function addDiscoveredGameToLibrary(details: OnlineGameDetails) {
    try {
      const added = await invoke<Game>("add_discovered_game", {
        game: {
          name: details.name,
          exe_path: details.store_id === "steam" ? `steam://run/${details.store_game_id}` : "",
          working_directory: null,
          launch_arguments: null,
          cover_path: details.header_image,
          wallpaper_path: details.background_image || details.header_image,
          logo_path: null,
          priority: "normal",
          save_source_path: null,
          backup_path: null,
          category: details.genres[0] || "Discovered",
          tags: details.genres.join(", "),
          backup_mode: "default",
          canonical_game_id: details.canonical_game_id,
          store_id: details.store_id,
          store_game_id: details.store_game_id,
          install_status: details.is_installed ? "installed" : "owned",
          price_info: details.prices[0]?.formatted_price || "",
          developer: details.developer,
          publisher: details.publisher,
          release_date: details.release_date,
          description: details.short_description || details.description,
        },
      });
      await refreshGames();
      setSelectedGameDetails({ ...details, is_in_library: true, local_game_id: added.id });
      showNotif("Added to GAMEFUN", `"${details.name}" is now saved in your Library representation.`);
      playSound("notification");
    } catch (error) {
      showNotif("Failed to add", String(error), "error");
    }
  }

  async function handleSteamProfileSync() {
    if (!steamInputId.trim()) return;
    if (!await verifyInternet("Steam Account Sync")) {
      return;
    }
    setSyncingSteamProfile(true);
    try {
      const data = await invoke<SteamProfileData>("get_steam_profile_data", { steamId: steamInputId.trim() });
      setSteamProfileData(data);
      const updatedProfile = await invoke<Profile>("get_profile");
      setProfile(updatedProfile);
      setShowProfileSyncModal(false);
      focusRef.current.popFocus();
      showNotif("Steam Profile Synced", `Connected as ${data.persona_name}.`);
      playSound("notification");
    } catch (error) {
      showNotif("Steam Sync Failed", String(error), "error");
    } finally {
      setSyncingSteamProfile(false);
    }
  }

  async function fetchOnlineArtworkForGame(g: Game) {
    if (!await verifyInternet("Online Artwork Search")) {
      return;
    }
    setFetchingArtwork(true);
    showNotif("Searching online artwork & tags...", `Querying Steam Store for "${g.name}"`);
    try {
      const [cover, wallpaper] = await invoke<[string, string]>("fetch_online_artwork", { id: g.id });
      const cacheBust = `?t=${Date.now()}`;
      const updatedCover = cover ? cover + cacheBust : g.cover_path;
      const updatedWallpaper = wallpaper ? wallpaper + cacheBust : g.wallpaper_path;

      await refreshGames();
      const allG = await invoke<Game[]>("get_games");
      const latest = allG.find((x) => x.id === g.id);

      setGames((prev) =>
        prev.map((game) =>
          game.id === g.id
            ? { ...game, cover_path: updatedCover, wallpaper_path: updatedWallpaper, tags: latest?.tags || game.tags }
            : game
        )
      );
      if (editingGame?.id === g.id) {
        setEditCoverPath(updatedCover || "");
        setEditWallpaperPath(updatedWallpaper || "");
        if (latest?.tags) setEditTags(latest.tags);
      }
      if (actionGame?.id === g.id) {
        setActionGame({ ...actionGame, cover_path: updatedCover, wallpaper_path: updatedWallpaper, tags: latest?.tags || actionGame.tags });
      }
      showNotif("Artwork & Tags Applied", `Successfully updated media and tags for "${g.name}".`);
    } catch (error) {
      showNotif("Artwork search failed", String(error), "error");
    } finally {
      setFetchingArtwork(false);
    }
  }



  useEffect(() => {
    const startupFailsafe = window.setTimeout(() => setStartup(false), 7500);
    (async () => {
      try {
        await refreshGames();
        await refreshHistory();
        await refreshLaunchers();
        const p = await invoke<Profile>("get_profile");
        setProfile(p);
        if (p?.steam_id) {
          setSteamInputId(p.steam_id);
        }
        const s = await invoke<Settings>("get_settings");
        setSettings(s);
        setCommonBackupPath(s.common_backup_path || "");
        applyAccent(s.accent_color || "#4c7dff,#9b5cff");
        applyConsoleTheme(s.theme || "neon");
        const loadedSoundSettings = parseSoundSettings(s.sound_settings);
        soundSettingsRef.current = loadedSoundSettings;
        setSoundSettings(loadedSoundSettings);
        const loadedCtrlSettings = parseControllerSettings(s.controller_settings);
        setControllerSettings(loadedCtrlSettings);
        controllerRef.current.vibrationEnabled = loadedCtrlSettings.vibrationEnabled;
        controllerRef.current.vibrationIntensity = loadedCtrlSettings.vibrationIntensity;
        controllerRef.current.deadzone = loadedCtrlSettings.deadzone;
        controllerRef.current.setSensitivity(loadedCtrlSettings.analogSensitivity);
        setLibraryView(s.library_view === "list" ? "list" : "grid");
        setSortMode((s.sort_mode as SortMode) || "date_added");
        setSortDirection(s.sort_direction === "ascending" ? "ascending" : "descending");
        setUiScale(Math.min(125, Math.max(80, s.ui_scale || 100)));
        document.documentElement.style.setProperty("--ui-scale", String(Math.min(125, Math.max(80, s.ui_scale || 100)) / 100));
        const currentWindow = getCurrentWindow();
        await currentWindow.setFullscreen(true).catch(() => {});
        await audioEngine.ensureAudioContext();
        
        // Auto-play and loop configured background music on startup if enabled
        if (s.background_music) {
          audioEngine.setBackgroundMusic(
            s.background_music,
            s.background_music_volume || 45,
            loadedSoundSettings.bg_music_enabled ?? true
          );
        }

        audioEngine.playSound("startup");
        window.setTimeout(() => setStartup(false), 6000);
      } catch (error) {
        setStartup(false);
        showNotif("GameFun startup issue", String(error), "error");
      }
    })();

    const clockTimer = window.setInterval(() => setCurrentDateTime(new Date()), 1000);

    const handleWindowBlur = () => {
      audioEngine.handleWindowBlur();
    };

    const handleWindowFocus = () => {
      audioEngine.handleWindowFocus();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        handleWindowBlur();
      } else {
        handleWindowFocus();
      }
    };

    window.addEventListener("focus", handleWindowFocus);
    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("click", handleWindowFocus);
    window.addEventListener("keydown", handleWindowFocus);

    const currentWin = getCurrentWindow();
    let unlistenFocusPromise: Promise<() => void> | null = null;
    try {
      unlistenFocusPromise = currentWin.onFocusChanged(({ payload: focused }) => {
        if (!focused) {
          handleWindowBlur();
        } else {
          handleWindowFocus();
        }
      });
    } catch {}

    const unlistenLaunched = listen<number>("game-launched", () => {
      audioEngine.pauseMusicForGame();
    });
    const unlistenWindowReady = listen<number>("game-window-ready", () => {
      getCurrentWindow().hide().catch(() => {});
      setLaunching(null);
    });
    const unlistenExited = listen<[number, number]>("game-exited", async (e) => {
      setLaunching(null);
      audioEngine.resumeMusicAfterGame();
      const win = getCurrentWindow();
      await win.unminimize().catch(() => {});
      await win.show().catch(() => {});
      await win.setFocus().catch(() => {});
      const [, minutes] = e.payload;
      refreshGames();
      refreshHistory();
      showNotif("Session ended", `Played for ${fmtTime(minutes)}.`);
    });
    const unlistenErr = listen<{ game_id: number; message: string }>("game-launch-error", async (e) => {
      audioEngine.resumeMusicAfterGame();
      setLaunching(null);
      showNotif("Launch failed", e.payload.message, "error");
    });

    return () => {
      window.clearTimeout(startupFailsafe);
      window.clearInterval(clockTimer);
      window.removeEventListener("focus", handleWindowFocus);
      window.removeEventListener("blur", handleWindowBlur);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("click", handleWindowFocus);
      window.removeEventListener("keydown", handleWindowFocus);
      if (unlistenFocusPromise) unlistenFocusPromise.then((f) => f && f());
      unlistenLaunched.then((f) => f());
      unlistenWindowReady.then((f) => f());
      unlistenExited.then((f) => f());
      unlistenErr.then((f) => f());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function applyAccent(pair: string) {
    const [a, b] = pair.split(",");
    if (a) document.documentElement.style.setProperty("--accent-a", a);
    if (b) document.documentElement.style.setProperty("--accent-b", b);
  }

  const isSavingSoundSettingsRef = useRef(false);
  const pendingSoundSettingsSaveRef = useRef<SoundSettings | null>(null);
  const settingsRef = useRef(settings);
  useEffect(() => { settingsRef.current = settings; }, [settings]);

  async function persistSoundSettings(next: SoundSettings) {
    soundSettingsRef.current = next;
    setSoundSettings(next);
    audioEngine.updateSettings({
      master: next.master,
      bg_music_enabled: next.bg_music_enabled ?? true,
      events: next.events,
    });
    pendingSoundSettingsSaveRef.current = next;

    if (isSavingSoundSettingsRef.current) return;
    isSavingSoundSettingsRef.current = true;

    while (pendingSoundSettingsSaveRef.current) {
      const toSave = pendingSoundSettingsSaveRef.current;
      pendingSoundSettingsSaveRef.current = null;
      try {
        const currentSettings = settingsRef.current;
        if (currentSettings) {
          const nextSettings = { ...currentSettings, sound_settings: JSON.stringify(toSave) };
          settingsRef.current = nextSettings;
          setSettings(nextSettings);
          await invoke("save_settings", { settings: nextSettings });
        }
      } catch (err) {
        console.warn("[GameFun Audio] Error persisting sound settings:", err);
      }
    }
    isSavingSoundSettingsRef.current = false;
  }

  async function persistControllerSettings(next: ControllerSettingsState) {
    setControllerSettings(next);
    controllerRef.current.vibrationEnabled = next.vibrationEnabled;
    controllerRef.current.vibrationIntensity = next.vibrationIntensity;
    controllerRef.current.deadzone = next.deadzone;
    controllerRef.current.setSensitivity(next.analogSensitivity);
    if (!settings) return;
    const nextSettings = { ...settings, controller_settings: JSON.stringify(next) };
    setSettings(nextSettings);
    await invoke("save_settings", { settings: nextSettings });
  }

  function parseTags(tagsStr?: string | null): string[] {
    if (!tagsStr) return [];
    return tagsStr
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
  }

  function playSound(kind: SoundEventKey) {
    audioEngine.playSound(kind);
  }

  function stopPreview() {
    audioEngine.stopPreview();
  }

  function previewSound(key: SoundEventKey) {
    audioEngine.previewSound(key);
  }

  async function chooseSoundFor(key: SoundEventKey) {
    const picked = await open({
      title: "Choose a song or sound effect",
      filters: [{ name: "Audio", extensions: ["mp3", "wav", "ogg", "flac", "m4a", "aac"] }],
      multiple: false,
    });
    if (!picked || Array.isArray(picked)) return;

    const nextEvents = { ...soundSettingsRef.current.events, [key]: picked };
    const nextSoundSettings: SoundSettings = {
      ...soundSettingsRef.current,
      events: nextEvents,
    };
    soundSettingsRef.current = nextSoundSettings;
    setSoundSettings(nextSoundSettings);
    audioEngine.updateSettings({ events: nextEvents });
    audioEngine.getAudioBuffer(picked).catch(() => {});

    await persistSoundSettings(nextSoundSettings);
    showNotif("Sound updated", `${SOUND_EVENTS.find((e) => e.key === key)?.label} now uses ${fileLabel(picked)}.`);
  }

  useEffect(() => {
    audioEngine.updateSettings({
      master: soundSettings.master,
      bg_music_enabled: soundSettings.bg_music_enabled ?? true,
      bg_music_volume: settings?.background_music_volume || 45,
      events: soundSettings.events,
    });
  }, [soundSettings.master, soundSettings.bg_music_enabled, settings?.background_music_volume]);

  async function toggleBackgroundMusicEnabled() {
    const currentEnabled = soundSettings.bg_music_enabled ?? true;
    const nextEnabled = !currentEnabled;
    const nextSoundSettings: SoundSettings = { ...soundSettingsRef.current, bg_music_enabled: nextEnabled };
    soundSettingsRef.current = nextSoundSettings;
    setSoundSettings(nextSoundSettings);
    await persistSoundSettings(nextSoundSettings);

    audioEngine.updateSettings({ bg_music_enabled: nextEnabled });
    if (!nextEnabled) {
      audioEngine.stopBackgroundMusic();
      showNotif("Background Music Disabled", "Music stopped and will stay off on app startup.");
    } else {
      if (settings?.background_music) {
        audioEngine.setBackgroundMusic(settings.background_music, settings.background_music_volume || 45, true);
      }
      showNotif("Background Music Enabled", "Music will loop in background and on app startup.");
    }
    playSound("switch");
  }

  async function chooseBackgroundMusic() {
    if (!settings) return;
    const picked = await open({
      title: "Choose background music",
      filters: [{ name: "Audio", extensions: ["mp3", "wav", "ogg", "flac", "m4a", "aac"] }],
      multiple: false,
    });
    if (!picked || Array.isArray(picked)) return;

    const nextSoundSettings: SoundSettings = { ...soundSettingsRef.current, bg_music_enabled: true };
    soundSettingsRef.current = nextSoundSettings;
    setSoundSettings(nextSoundSettings);
    await persistSoundSettings(nextSoundSettings);

    const next = { ...settings, background_music: picked };
    setSettings(next);
    settingsRef.current = next;
    await invoke("save_settings", { settings: next });

    audioEngine.setBackgroundMusic(picked, next.background_music_volume || 45, true);
    showNotif("Background Music Set", `Now looping: ${fileLabel(picked)}.`);
  }

  function toggleBackgroundMusicPlayback() {
    audioEngine.toggleBackgroundMusic();
  }

  async function clearAllSoundCustomizations() {
    audioEngine.clearAudioCache();

    const nextSoundSettings: SoundSettings = { master: soundSettings.master, bg_music_enabled: true, events: {} };
    soundSettingsRef.current = nextSoundSettings;
    setSoundSettings(nextSoundSettings);

    if (settings) {
      const nextSettings: Settings = {
        ...settings,
        sound_settings: JSON.stringify(nextSoundSettings),
        background_music: "",
      };
      settingsRef.current = nextSettings;
      setSettings(nextSettings);
      await invoke("save_settings", { settings: nextSettings });
    }

    showNotif("Audio Customizations Cleared", "All custom sounds, background music, and audio cache reset to default.");
    playSound("notification");
  }

  async function resetSound(key: SoundEventKey) {
    audioEngine.removeCustomSound(key);
    const events = { ...soundSettings.events };
    delete events[key];
    const nextSoundSettings: SoundSettings = { ...soundSettings, events };
    soundSettingsRef.current = nextSoundSettings;
    setSoundSettings(nextSoundSettings);
    await persistSoundSettings(nextSoundSettings);
    showNotif("Sound reset", `${SOUND_EVENTS.find((e) => e.key === key)?.label} restored to default.`);
  }

  function showNotif(t: string, d: string, sound: SoundEventKey = "notification") {
    setNotif({ t, d });
    playSound(sound);
    window.clearTimeout(notifTimer.current);
    notifTimer.current = window.setTimeout(() => setNotif(null), 3400);
  }

  function launchGame(g: Game) {
    focusRef.current.pushFocus();
    setActionGame(g);
    invoke<{ source_path: string | null; backup_path: string; has_save_files: boolean }>("get_save_status", { id: g.id })
      .then((st) => setSaveStatus(st))
      .catch(() => setSaveStatus(null));
  }

  async function startGame(g: Game, administrator: boolean) {
    setActionGame(null);
    focusRef.current.popFocus();
    setLaunching(g);
    playSound("launch");
    try {
      await invoke("backup_game", { id: g.id }).catch(() => {});
      await invoke("launch_game", { id: g.id, administrator });
    } catch (e) {
      setLaunching(null);
      showNotif("Launch failed", String(e), "error");
    }
  }

  async function chooseGameFolder(setter: (value: string) => void, title: string) {
    const picked = await open({ title, directory: true, multiple: false });
    if (picked && !Array.isArray(picked)) setter(picked);
  }

  async function backupGame(g: Game) {
    try {
      const destination = await invoke<string>("backup_game", { id: g.id });
      showNotif("Save backup created", destination.split(/[\\/]/).pop() || "Backup saved.");
    } catch (error) {
      showNotif("Backup unavailable", String(error), "error");
    }
  }

  async function restoreGame(g: Game) {
    try {
      await invoke("restore_latest_backup", { id: g.id });
      showNotif("Save restored", `${g.name}'s latest backup was restored.`);
    } catch (error) {
      showNotif("Restore unavailable", String(error), "error");
    }
  }

  async function addCustomTagToGame(g: Game, tag: string) {
    const clean = tag.trim().replace(/,/g, "");
    if (!clean) return;
    const current = parseTags(g.tags);
    if (current.includes(clean)) return;
    const updatedTags = [...current, clean].join(", ");
    const updatedGame = { ...g, tags: updatedTags };
    setActionGame(updatedGame);
    setGames((prev) => prev.map((x) => (x.id === g.id ? updatedGame : x)));
    setNewCustomTag("");
    playSound("nav");
    await invoke("update_game_tags", { id: g.id, tags: updatedTags });
  }

  async function removeTagFromGame(g: Game, tagToRemove: string) {
    const current = parseTags(g.tags);
    const updatedTags = current.filter((t) => t !== tagToRemove).join(", ");
    const updatedGame = { ...g, tags: updatedTags };
    setActionGame(updatedGame);
    setGames((prev) => prev.map((x) => (x.id === g.id ? updatedGame : x)));
    playSound("nav");
    await invoke("update_game_tags", { id: g.id, tags: updatedTags });
  }

  async function fetchTagsForGame(g: Game) {
    setFetchingTags(true);
    try {
      const tags = await invoke<string[]>("fetch_game_tags", { id: g.id });
      const updatedTags = tags.join(", ");
      const updatedGame = { ...g, tags: updatedTags };
      setActionGame(updatedGame);
      setGames((prev) => prev.map((x) => (x.id === g.id ? updatedGame : x)));
      showNotif("Tags Updated", `Added: ${updatedTags}`);
      playSound("notification");
    } catch (error) {
      showNotif("Tag fetch failed", String(error), "error");
    } finally {
      setFetchingTags(false);
    }
  }

  function handleAddGame() {
    focusRef.current.pushFocus();
    setGameDraft({ name: "", exe_path: "", working_directory: "", launch_arguments: "", cover_path: "", wallpaper_path: "", logo_path: "", priority: "normal", save_source_path: "", backup_path: "", tags: "", backup_mode: "default" });
    setAddOpen(true);
  }

  async function pickDraftFile(field: "exe_path" | "cover_path" | "wallpaper_path" | "logo_path") {
    const isExe = field === "exe_path";
    const picked = await open({
      title: isExe ? "Select Game Executable" : "Select Artwork Image",
      filters: isExe ? [{ name: "Executable", extensions: ["exe"] }] : [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp"] }],
      multiple: false,
    });
    if (!picked || Array.isArray(picked)) return;
    setGameDraft((prev) => {
      const next = { ...prev, [field]: picked };
      if (isExe && !prev.name) {
        const fileStem = picked.split(/[\\/]/).pop()?.replace(/\.exe$/i, "") || "";
        next.name = fileStem;
      }
      return next;
    });
  }

  async function saveNewGame() {
    if (!gameDraft.name.trim() || !gameDraft.exe_path.trim()) return;
    const created = await invoke<Game>("add_game", {
      game: {
        name: gameDraft.name.trim(),
        exe_path: gameDraft.exe_path.trim(),
        working_directory: gameDraft.working_directory.trim() || null,
        launch_arguments: gameDraft.launch_arguments.trim() || null,
        cover_path: gameDraft.cover_path || null,
        wallpaper_path: gameDraft.wallpaper_path || null,
        logo_path: gameDraft.logo_path || null,
        priority: gameDraft.priority,
        save_source_path: gameDraft.save_source_path.trim() || null,
        backup_path: gameDraft.backup_path.trim() || null,
        category: "Custom",
        tags: gameDraft.tags.trim() || null,
        backup_mode: gameDraft.backup_mode,
        canonical_game_id: null,
        store_id: "custom",
        store_game_id: null,
        install_status: "installed",
        price_info: null,
        developer: null,
        publisher: null,
        release_date: null,
        description: null,
      },
    });
    await refreshGames();
    setAddOpen(false);
    focusRef.current.popFocus();
    showNotif("Game Added", `${created.name} successfully added.`);
  }

  async function toggleFavorite(g: Game) {
    await invoke("toggle_favorite", { id: g.id });
    await refreshGames();
  }

  async function deleteGame(g: Game) {
    focusRef.current.pushFocus();
    setConfirmState({
      title: `Remove ${g.name}?`,
      sub: "This removes it from GameFun but does not delete the game's files.",
      onOk: async () => {
        await invoke("delete_game", { id: g.id });
        setGames((prev) => {
          const updated = prev.filter((x) => x.id !== g.id);
          setSelRail((cur) => Math.max(0, Math.min(cur, updated.length - 1)));
          return updated;
        });
        await refreshGames();
        await refreshHistory();
        const p = await invoke<Profile>("get_profile").catch(() => null);
        if (p) setProfile(p);
        setConfirmState(null);
        focusRef.current.popFocus();
        showNotif("Game Removed", `${g.name} was removed from your library.`);
      },
    });
  }

  function startEditingGame(g: Game) {
    focusRef.current.pushFocus();
    setEditingGame(g);
    setEditName(g.name);
    setEditExePath(g.exe_path);
    setEditWorkingDirectory(g.working_directory || "");
    setEditArguments(g.launch_arguments || "");
    setEditCoverPath(g.cover_path || "");
    setEditWallpaperPath(g.wallpaper_path || "");
    setEditLogoPath(g.logo_path || "");
    setEditPriority(g.priority || "normal");
    setEditSaveSource(g.save_source_path || "");
    setEditBackupPath(g.backup_path || "");
    setEditTags(g.tags || "");
    setEditBackupMode((g.backup_mode as "default" | "override" | "session") || "default");
  }

  async function setGamePriority(g: Game, priority: Game["priority"]) {
    const updated = { ...g, priority };
    setActionGame(updated);
    await invoke("update_game", { game: updated });
    await refreshGames();
    showNotif("Priority updated", `${g.name} will launch at ${priority === "above_normal" ? "above normal" : priority} priority.`);
  }

  async function setGameBackupMode(g: Game, backup_mode: "default" | "override" | "session") {
    const updated = { ...g, backup_mode };
    setActionGame(updated);
    await invoke("update_game", { game: updated });
    await refreshGames();
    showNotif("Backup mode updated", `${g.name} backup set to ${backup_mode === "default" ? "Default (Launcher setting)" : backup_mode === "override" ? "Override Save" : "Session Snapshots"}.`);
  }

  async function handlePowerExit() {
    try {
      await invoke("exit_app");
    } catch {
      win.close();
    }
  }

  async function saveGameDetails() {
    if (!editingGame || !editName.trim()) return;
    await invoke("update_game", {
      game: {
        ...editingGame,
        name: editName.trim(),
        exe_path: editExePath.trim(),
        working_directory: editWorkingDirectory.trim() || null,
        launch_arguments: editArguments.trim() || null,
        cover_path: editCoverPath || null,
        wallpaper_path: editWallpaperPath || null,
        logo_path: editLogoPath || null,
        priority: editPriority,
        save_source_path: editSaveSource.trim() || null,
        backup_path: editBackupPath.trim() || null,
        tags: editTags.trim() || null,
        backup_mode: editBackupMode,
      },
    });
    await refreshGames();
    setEditingGame(null);
    focusRef.current.popFocus();
    showNotif("Game updated", `${editName.trim()} settings saved.`);
  }

  async function saveAccent(idx: number) {
    if (!settings) return;
    const pair = ACCENTS[idx].join(",");
    const next = { ...settings, accent_color: pair };
    setSettings(next);
    applyAccent(pair);
    await invoke("save_settings", { settings: next });
  }

  async function saveProfileField(field: keyof Profile, value: string) {
    if (!profile) return;
    const next = { ...profile, [field]: value };
    setProfile(next);
    await invoke("save_profile", { profile: next });
  }

  async function chooseProfileImage() {
    if (!profile) return;
    const picked = await open({ title: "Choose profile image", filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp"] }], multiple: false });
    if (!picked || Array.isArray(picked)) return;
    const next = { ...profile, profile_image: picked };
    setProfile(next);
    await invoke("save_profile", { profile: next });
  }

  function goView(v: View) {
    focusRef.current.vanishFocus();
    if (v !== "search") setOnlineBackgroundUrl(null);
    setView(v);
    setQuickOpen(false);
    playSound("switch");
    window.setTimeout(() => {
      focusRef.current.restore(v);
    }, 40);
  }

  function selectSetSection(s: "background" | "appearance" | "sound" | "controller" | "display" | "library" | "history" | "search" | "stores" | "profile" | "data" | "advanced" | "general") {
    focusRef.current.vanishFocus();
    setSetSection(s);
    playSound("switch");
    window.setTimeout(() => {
      const firstSettingItem = document.querySelector<HTMLElement>(".setbody button, .setbody input, .setbody select, .setbody .sw, .setbody .stepper-btn");
      firstSettingItem?.focus();
    }, 40);
  }

  function selectGame(g: Game) {
    launchGame(g);
  }

  function previewBackground(g: Game) {
    if (!g) return;
    const idx = games.findIndex((x) => x.id === g.id);
    if (idx >= 0) {
      setSelRail(idx);
    }
    if (settings?.custom_wallpaper_enabled) return;

    setBackgroundGames((prevGames) => {
      const currentActiveGame = prevGames[backgroundLayer];
      if (currentActiveGame && currentActiveGame.id === g.id) {
        return prevGames;
      }
      const nextLayer = backgroundLayer === 0 ? 1 : 0;
      const nextGames: [Game | null, Game | null] = [...prevGames];
      nextGames[nextLayer] = g;
      setBackgroundLayer(nextLayer);
      return nextGames;
    });
  }

  async function updateBackgroundSetting<K extends keyof Settings>(key: K, val: Settings[K]) {
    if (!settings) return;
    const updated = { ...settings, [key]: val };
    setSettings(updated);
    await invoke("save_settings", { settings: updated });
  }

  async function resetBackgroundSettings() {
    if (!settings) return;
    const updated: Settings = {
      ...settings,
      bg_pos_x: 0,
      bg_pos_y: 0,
      bg_scale: 100,
      bg_fade_left: 70,
      bg_fade_right: 20,
      bg_fade_top: 15,
      bg_fade_bottom: 50,
      bg_animation_style: "drift",
      bg_animation_speed: "normal",
      bg_animation_strength: 5,
    };
    setSettings(updated);
    await invoke("save_settings", { settings: updated });
    showNotif("Background Settings Reset", "Restored default position, scale, fades & animation.");
    playSound("notification");
  }

  async function saveUiScale(val: number) {
    setUiScale(val);
    document.documentElement.style.setProperty("--ui-scale", String(val / 100));
    if (!settings) return;
    const next = { ...settings, ui_scale: val };
    setSettings(next);
    await invoke("save_settings", { settings: next });
  }

  async function chooseCommonBackupPath() {
    const picked = await open({ title: "Select common save backup folder", directory: true, multiple: false });
    if (!picked || Array.isArray(picked)) return;
    setCommonBackupPath(picked);
    if (!settings) return;
    const next = { ...settings, common_backup_path: picked };
    setSettings(next);
    await invoke("save_settings", { settings: next });
  }

  // Keyboard navigation
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (confirmState) return;
      if (quickOpen) {
        if (e.key === "Escape") setQuickOpen(false);
        return;
      }
      if (e.key === "Escape") {
        if (focusRef.current.getActiveModalContainer()) {
          focusRef.current.back();
          return;
        }
        setQuickOpen((q) => !q);
        return;
      }
      if (view === "home" && games.length && !focusRef.current.getActiveModalContainer()) {
        if (e.key === "ArrowRight") { setSelRail((i) => Math.min(i + 1, games.length - 1)); playSound("nav"); }
        if (e.key === "ArrowLeft") { setSelRail((i) => Math.max(i - 1, 0)); playSound("nav"); }
        if (e.key === "Enter") launchGame(games[selRail]);
      }
      const idx = VIEWS.indexOf(view);
      if (e.key === "]" || e.key === "PageDown") goView(VIEWS[(idx + 1) % VIEWS.length]);
      if (e.key === "[" || e.key === "PageUp") goView(VIEWS[(idx - 1 + VIEWS.length) % VIEWS.length]);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, selRail, games, quickOpen, confirmState]);

  // Controller interaction
  useEffect(() => {
    const manager = controllerRef.current;
    const handleAction = (event: { action: ControllerAction }) => {
      const action = event.action;

      // When Virtual Keyboard is open, route controller shortcuts directly to it
      const isVkOpen = Boolean(document.querySelector("#virtual-keyboard.show"));
      if (isVkOpen) {
        if (action.startsWith("NAV_")) {
          focusRef.current.move(action.replace("NAV_", "").toLowerCase() as "up" | "down" | "left" | "right");
          playSound("nav");
        } else if (action === "SELECT") {
          focusRef.current.activate();
          manager.triggerVibration("select");
        } else if (action === "BACK") {
          manager.triggerVibration("back");
          setVkTarget(null);
          focusRef.current.popFocus();
          playSound("nav");
        } else if (action === "TAB_PREVIOUS") {
          window.dispatchEvent(new CustomEvent("gamefun-vk-cursor-left"));
          manager.triggerVibration("nav");
          playSound("nav");
        } else if (action === "TAB_NEXT") {
          window.dispatchEvent(new CustomEvent("gamefun-vk-cursor-right"));
          manager.triggerVibration("nav");
          playSound("nav");
        } else if (action === "OPTIONS") {
          window.dispatchEvent(new CustomEvent("gamefun-vk-backspace"));
          manager.triggerVibration("select");
          playSound("nav");
        } else if (action === "FILTER") {
          window.dispatchEvent(new CustomEvent("gamefun-vk-clear"));
          manager.triggerVibration("select");
          playSound("nav");
        } else if (action === "MENU") {
          window.dispatchEvent(new CustomEvent("gamefun-vk-submit"));
          manager.triggerVibration("select");
          playSound("notification");
        }
        return;
      }

      if (action.startsWith("NAV_")) {
        focusRef.current.move(action.replace("NAV_", "").toLowerCase() as "up" | "down" | "left" | "right");
        playSound("nav");
      } else if (action === "SELECT") {
        focusRef.current.activate();
        manager.triggerVibration("select");
      } else if (action === "BACK") {
        manager.triggerVibration("back");
        focusRef.current.back();
      } else if (action === "OPTIONS") {
        manager.triggerVibration("select");
        const active = document.activeElement;
        if (active && (active.closest(".card") || active.closest(".game-list-row"))) {
          const cardEl = active.closest(".card") || active.closest(".game-list-row");
          const gameId = cardEl?.getAttribute("data-game-id");
          const found = gamesRef.current.find((g) => g.id === Number(gameId));
          if (found) {
            deleteGame(found);
            return;
          }
        }
        const selectedHeroGame = gamesRef.current[selRailRef.current];
        if (selectedHeroGame && viewRef.current === "home") {
          deleteGame(selectedHeroGame);
          return;
        }
        focusRef.current.context();
      } else if (action === "FILTER") {
        manager.triggerVibration("select");
        if (viewRef.current === "library") {
          const filters: Array<"all" | "favorites" | "recent"> = ["all", "favorites", "recent"];
          const curIdx = filters.indexOf(libFilterRef.current);
          const nextIdx = (curIdx + 1) % filters.length;
          setLibFilter(filters[nextIdx]);
          playSound("switch");
        } else {
          goView("search");
        }
      } else if (action === "KEYBOARD") {
        manager.triggerVibration("select");
        const active = document.activeElement;
        if ((active instanceof HTMLInputElement && active.type !== "range") || active instanceof HTMLTextAreaElement) {
          const placeholder = active.placeholder || active.getAttribute("aria-label") || "Type text...";
          const title = active.getAttribute("data-vk-title") || active.placeholder || "Virtual Keyboard";
          setVkTarget({
            title,
            value: active.value || "",
            placeholder,
            onChange: (val: string) => {
              setNativeInputValue(active, val);
            },
            onSubmit: (val?: string) => {
              const finalVal = val !== undefined ? val : active.value;
              setNativeInputValue(active, finalVal);
              if (active.classList.contains("search-input-field")) {
                executeOnlineSearch(finalVal, searchOnlineFilterRef.current);
              }
            },
          });
        } else {
          setVkTarget({
            title: viewRef.current === "search" ? "Search Games Online" : "Search Library",
            value: viewRef.current === "search" ? searchOnlineQueryRef.current : searchRef.current,
            placeholder: "Search games...",
            onChange: (val) => {
              if (viewRef.current === "search") {
                setSearchOnlineQuery(val);
              } else {
                setSearch(val);
              }
            },
            onSubmit: (val) => {
              if (viewRef.current === "search" && val) {
                executeOnlineSearch(val, searchOnlineFilterRef.current);
              }
            },
          });
        }
      } else if (action === "TAB_PREVIOUS" || action === "TAB_NEXT") {
        manager.triggerVibration("nav");
        focusRef.current.vanishFocus();
        const index = VIEWS.indexOf(viewRef.current);
        const nextView = VIEWS[(index + (action === "TAB_NEXT" ? 1 : -1) + VIEWS.length) % VIEWS.length];
        setView(nextView);
        playSound("switch");
        window.setTimeout(() => {
          const navItem = document.querySelector(`#bottomnav .navitem[title="Open ${nextView}"]`) as HTMLElement;
          navItem?.focus();
        }, 40);
      } else if (action === "MENU" || action === "QUICK_ACCESS") {
        manager.triggerVibration("select");
        setQuickOpen((open) => !open);
        playSound("switch");
      } else if (action === "REFRESH_APP") {
        manager.triggerVibration("select");
        showNotif("🔄 Refreshing Launcher", "Restarting GameFun from startup...");
        playSound("notification");
        window.setTimeout(() => {
          window.location.reload();
        }, 180);
      } else if (action === "SCROLL_UP") {
        const factor = typeof (event as any).value === "number" ? Math.max(25, Math.round((event as any).value * 120)) : 80;
        focusRef.current.scroll(-factor);
      } else if (action === "SCROLL_DOWN") {
        const factor = typeof (event as any).value === "number" ? Math.max(25, Math.round((event as any).value * 120)) : 80;
        focusRef.current.scroll(factor);
      }
    };
    const unsubscribeAction = manager.onAction(handleAction);
    const unsubscribeConnection = manager.onConnectionChange((e) => {
      setControllerConnected(e.connected);
      setControllerDeviceName(e.id || "");
      if (e.connected) {
        showNotif("Controller Ready", `${e.id || "XInput Gamepad"} connected.`);
        focusRef.current.restore(viewRef.current);
      } else {
        showNotif("Controller Disconnected", "Mouse & keyboard controls active.");
      }
    });
    manager.start();
    return () => {
      unsubscribeAction();
      unsubscribeConnection();
      manager.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);



  const heroGame = games[selRail];
  const win = getCurrentWindow();

  const allLibraryTags = Array.from(new Set(games.flatMap((g) => parseTags(g.tags)))).sort();

  const detectedInstalledStores = useMemo(() => {
    return storeProviders.filter((p) => p.installed && p.enabled);
  }, [storeProviders]);

  const storeGamesCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    games.forEach((g) => {
      const st = (g.store_id || "custom").toLowerCase();
      map[st] = (map[st] || 0) + 1;
    });
    return map;
  }, [games]);

  const visibleGames = useMemo(() => {
    return games
      .filter((g) => {
        const query = search.trim().toLowerCase();
        if (query && !g.name.toLowerCase().includes(query)) return false;
        if (libFilter === "favorites" && !g.favorite) return false;
        if (libFilter === "recent" && (!g.last_played || g.launch_count === 0)) return false;
        if (libTypeFilter === "games" && g.store_id === "store") return false;
        if (libTypeFilter === "stores") return false;
        if (libStoreFilter !== "all") {
          if (g.store_id?.toLowerCase() !== libStoreFilter.toLowerCase()) return false;
        }
        if (selectedTag) {
          const gameTags = parseTags(g.tags);
          if (!gameTags.includes(selectedTag)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const result = sortMode === "name" ? a.name.localeCompare(b.name)
          : sortMode === "recent" ? (b.last_played ?? "").localeCompare(a.last_played ?? "")
          : sortMode === "playtime" ? a.total_playtime_seconds - b.total_playtime_seconds
          : sortMode === "launches" ? a.launch_count - b.launch_count
          : sortMode === "favorites" ? Number(a.favorite) - Number(b.favorite)
          : a.id - b.id;
        return sortDirection === "ascending" ? result : -result;
      });
  }, [games, search, libFilter, libTypeFilter, libStoreFilter, selectedTag, sortMode, sortDirection]);

  function extractPriceValue(item: OnlineSearchResultItem): number {
    if (!item.price) return 999999;
    if (item.price.is_free) return 0;
    const str = item.price.formatted_price || "";
    if (/free/i.test(str)) return 0;
    const cleaned = str.replace(/[^\d.,]/g, "");
    if (!cleaned) return 0;
    if (cleaned.includes(",") && cleaned.includes(".")) {
      const withoutThousand = cleaned.replace(/,/g, "");
      return parseFloat(withoutThousand) || 0;
    } else if (cleaned.includes(",")) {
      const parts = cleaned.split(",");
      if (parts.length === 2 && parts[1].length === 2) {
        return parseFloat(parts[0] + "." + parts[1]) || 0;
      } else {
        return parseFloat(cleaned.replace(/,/g, "")) || 0;
      }
    }
    return parseFloat(cleaned) || 0;
  }

  // Partitioned Search Results: Main games vs DLCs / extra packages
  const searchMainGames = useMemo(() => {
    const list = [...searchResults.filter((item) => !item.is_dlc)];
    if (searchSortMode === "name") {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else if (searchSortMode === "price_low_high") {
      list.sort((a, b) => extractPriceValue(a) - extractPriceValue(b));
    } else if (searchSortMode === "price_high_low") {
      list.sort((a, b) => extractPriceValue(b) - extractPriceValue(a));
    } else if (searchSortMode === "discount") {
      list.sort((a, b) => {
        const discA = a.price?.discount_percent || 0;
        const discB = b.price?.discount_percent || 0;
        return discB - discA;
      });
    }
    return list;
  }, [searchResults, searchSortMode]);

  const searchDlcItems = useMemo(() => {
    const list = [...searchResults.filter((item) => item.is_dlc)];
    if (searchSortMode === "name") {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else if (searchSortMode === "price_low_high") {
      list.sort((a, b) => extractPriceValue(a) - extractPriceValue(b));
    } else if (searchSortMode === "price_high_low") {
      list.sort((a, b) => extractPriceValue(b) - extractPriceValue(a));
    } else if (searchSortMode === "discount") {
      list.sort((a, b) => {
        const discA = a.price?.discount_percent || 0;
        const discB = b.price?.discount_percent || 0;
        return discB - discA;
      });
    }
    return list;
  }, [searchResults, searchSortMode]);

  async function saveLibrarySetting(field: "library_view" | "sort_mode" | "sort_direction", value: string) {
    if (!settings) return;
    const next = { ...settings, [field]: value };
    setSettings(next);
    await invoke("save_settings", { settings: next });
  }

  const handleSetHistoryLayout = (nextLayout: HistoryViewMode) => {
    setHistoryLayout(nextLayout);
    localStorage.setItem("gamefun_history_layout", nextLayout);
    playSound("switch");
  };

  const openGameDetail = (game: Game) => {
    focusRef.current.pushFocus();
    setDetailHistGame(game);
    playSound("switch");
    window.setTimeout(() => {
      const modalBtn = document.querySelector<HTMLElement>(".hist-modal-card .hist-modal-close, .hist-modal-card button, .hist-modal-card [tabindex='0']");
      modalBtn?.focus();
    }, 60);
  };

  const handleClearHistory = async () => {
    try {
      await invoke("clear_history");
      await refreshHistory();
      setShowClearHistConfirm(false);
      focusRef.current.popFocus();
      showNotif("History Cleared", "All gaming activity history has been cleared.");
      playSound("notification");
    } catch (err) {
      showNotif("Clear Failed", String(err), "error");
    }
  };

  const rawSessions: GameSession[] = useMemo(() => {
    return history.map((r) => {
      const startDate = r.start_time ? new Date(r.start_time) : new Date();
      const endDate = r.end_time ? new Date(r.end_time) : startDate;
      const durationSeconds = r.duration_seconds > 0 ? r.duration_seconds : (r.duration || 0) * 60;
      const durationMinutes = Math.floor(durationSeconds / 60);

      return {
        id: r.id,
        gameId: r.game_id,
        gameName: r.game_name,
        startTime: r.start_time || startDate.toISOString(),
        endTime: r.end_time || endDate.toISOString(),
        durationMinutes,
        durationSeconds,
        formattedDuration: formatHistDuration(durationSeconds, durationMinutes),
        relativeTime: formatRelativeTime(startDate),
        startDate,
        endDate,
      };
    });
  }, [history]);

  const handleExportJson = () => {
    try {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(rawSessions, null, 2));
      const downloadAnchor = document.createElement("a");
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `GameFun_History_${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      showNotif("History Exported", "Downloaded JSON session file.");
      playSound("notification");
    } catch {
      showNotif("Export Failed", "Could not create export file", "error");
    }
  };

  const handleExportCsv = () => {
    try {
      const headers = ["ID", "Game Name", "Start Time", "End Time", "Duration (Minutes)", "Duration (Seconds)"];
      const rows = rawSessions.map((s) => [
        s.id,
        `"${s.gameName.replace(/"/g, '""')}"`,
        s.startTime,
        s.endTime,
        s.durationMinutes,
        s.durationSeconds,
      ]);
      const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `GameFun_History_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      showNotif("History Exported", "Downloaded CSV session report.");
      playSound("notification");
    } catch {
      showNotif("Export Failed", "Could not create export file", "error");
    }
  };

  const overallHistStats = useMemo(() => {
    const totalPlaytimeSeconds = rawSessions.reduce((acc, s) => acc + s.durationSeconds, 0);
    const uniqueGames = new Set(rawSessions.map((s) => s.gameId)).size;
    const totalSessions = rawSessions.length;

    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;

    let todaySeconds = 0;
    let weekSeconds = 0;

    rawSessions.forEach((s) => {
      const t = s.startDate.getTime();
      if (t >= todayMidnight) todaySeconds += s.durationSeconds;
      if (t >= sevenDaysAgo) weekSeconds += s.durationSeconds;
    });

    return {
      totalPlaytime: formatHistDuration(totalPlaytimeSeconds),
      totalPlaytimeRawSec: totalPlaytimeSeconds,
      uniqueGames,
      totalSessions,
      todayPlaytime: formatHistDuration(todaySeconds),
      weekPlaytime: formatHistDuration(weekSeconds),
    };
  }, [rawSessions]);

  // GAMEFUN Native Badges
  const profileBadges = useMemo(() => {
    const badges = [
      {
        id: "first_game",
        title: "FIRST LAUNCH",
        desc: "Launched your first game on GameFun",
        icon: "🚀",
        unlocked: overallHistStats.totalSessions >= 1 || games.length > 0,
      },
      {
        id: "ten_hours",
        title: "10 HOURS CLUB",
        desc: "Played for over 10 hours in GameFun",
        icon: "⏱",
        unlocked: overallHistStats.totalPlaytimeRawSec >= 36000,
      },
      {
        id: "hundred_hours",
        title: "CENTURY GAMER",
        desc: "Recorded over 100 hours of gameplay",
        icon: "👑",
        unlocked: overallHistStats.totalPlaytimeRawSec >= 360000,
      },
      {
        id: "explorer",
        title: "LIBRARY EXPLORER",
        desc: "Added or played 5 or more games",
        icon: "🧭",
        unlocked: games.length >= 5 || overallHistStats.uniqueGames >= 5,
      },
      {
        id: "night_owl",
        title: "NIGHT OWL",
        desc: "Completed a gaming session past midnight",
        icon: "🦉",
        unlocked: rawSessions.some((s) => s.startDate.getHours() >= 0 && s.startDate.getHours() < 5),
      },
      {
        id: "marathon",
        title: "MARATHON RUNNER",
        desc: "Completed a continuous 2+ hour session",
        icon: "🔥",
        unlocked: rawSessions.some((s) => s.durationSeconds >= 7200),
      },
    ];
    return badges;
  }, [overallHistStats, games, rawSessions]);

  const recentGames = useMemo(() => {
    return games
      .filter((g) => g.last_played)
      .sort((a, b) => (b.last_played || "").localeCompare(a.last_played || ""))
      .slice(0, 8);
  }, [games]);

  const homeGreeting = useMemo(() => {
    const hour = new Date().getHours();
    const displayName = profile?.display_name || "Logesh";

    if (hour >= 5 && hour < 12) {
      return {
        greeting: `Good Morning, ${displayName}`,
        sub: "Ready for a new adventure?",
      };
    } else if (hour >= 12 && hour < 17) {
      return {
        greeting: `Good Afternoon, ${displayName}`,
        sub: "What are we playing today?",
      };
    } else if (hour >= 17 && hour < 21) {
      return {
        greeting: `Good Evening, ${displayName}`,
        sub: "Ready for a night hunt?",
      };
    } else {
      return {
        greeting: `Good Night, ${displayName}`,
        sub: "One more game before we call it?",
      };
    }
  }, [profile?.display_name]);

  const filteredHistSessions = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const yesterdayStart = todayStart - 24 * 60 * 60 * 1000;
    const yesterdayEnd = todayStart - 1;
    const sevenDaysStart = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const thirtyDaysStart = now.getTime() - 30 * 24 * 60 * 60 * 1000;
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
    const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59).getTime();
    const thisYearStart = new Date(now.getFullYear(), 0, 1).getTime();

    const query = histSearch.trim().toLowerCase();

    return rawSessions.filter((s) => {
      const t = s.startDate.getTime();
      if (histDateFilter === "today" && t < todayStart) return false;
      if (histDateFilter === "yesterday" && (t < yesterdayStart || t > yesterdayEnd)) return false;
      if (histDateFilter === "7days" && t < sevenDaysStart) return false;
      if (histDateFilter === "30days" && t < thirtyDaysStart) return false;
      if (histDateFilter === "this_month" && t < thisMonthStart) return false;
      if (histDateFilter === "last_month" && (t < lastMonthStart || t > lastMonthEnd)) return false;
      if (histDateFilter === "this_year" && t < thisYearStart) return false;

      if (histGameFilter !== "all" && s.gameId !== histGameFilter) return false;

      const gameObj = games.find((g) => g.id === s.gameId);
      if (histStoreFilter !== "all" && gameObj?.store_id?.toLowerCase() !== histStoreFilter.toLowerCase()) {
        return false;
      }

      if (histActivityFilter === "short" && s.durationSeconds >= 900) return false;
      if (histActivityFilter === "medium" && (s.durationSeconds < 900 || s.durationSeconds >= 3600)) return false;
      if (histActivityFilter === "long" && s.durationSeconds < 3600) return false;

      if (query && !s.gameName.toLowerCase().includes(query)) {
        if (!gameObj?.tags?.toLowerCase().includes(query)) return false;
      }

      return true;
    });
  }, [rawSessions, histDateFilter, histGameFilter, histStoreFilter, histActivityFilter, histSearch, games]);

  const histDateGroups: DateGroup[] = useMemo(() => {
    const dayMap: Record<string, { date: Date; sessions: GameSession[] }> = {};

    filteredHistSessions.forEach((s) => {
      const dayKey = `${s.startDate.getFullYear()}-${String(s.startDate.getMonth() + 1).padStart(2, "0")}-${String(s.startDate.getDate()).padStart(2, "0")}`;
      if (!dayMap[dayKey]) {
        dayMap[dayKey] = {
          date: s.startDate,
          sessions: [],
        };
      }
      dayMap[dayKey].sessions.push(s);
    });

    const groups: DateGroup[] = Object.entries(dayMap).map(([dayKey, dayData]) => {
      const { label, subLabel } = formatHeaderDate(dayData.date);

      const gameSessionMap: Record<number, GameSession[]> = {};
      dayData.sessions.forEach((s) => {
        if (!gameSessionMap[s.gameId]) gameSessionMap[s.gameId] = [];
        gameSessionMap[s.gameId].push(s);
      });

      const gameGroups: GameHistoryGroup[] = Object.entries(gameSessionMap).map(([gameIdStr, gSessions]) => {
        const gameId = Number(gameIdStr);
        const game = games.find((g) => g.id === gameId);
        const gameName = gSessions[0]?.gameName || game?.name || "Unknown Game";

        gSessions.sort((a, b) => b.startDate.getTime() - a.startDate.getTime());

        const totalDurationSeconds = gSessions.reduce((acc, s) => acc + s.durationSeconds, 0);
        const totalDurationMinutes = Math.floor(totalDurationSeconds / 60);
        const lastPlayedDate = gSessions[0].startDate;
        const firstPlayedDate = gSessions[gSessions.length - 1].startDate;

        return {
          gameId,
          gameName,
          game,
          totalDurationMinutes,
          totalDurationSeconds,
          sessionCount: gSessions.length,
          sessions: gSessions,
          lastPlayedDate,
          lastPlayedFormatted: formatRelativeTime(lastPlayedDate),
          firstPlayedDate,
        };
      });

      gameGroups.sort((a, b) => {
        if (histSortMode === "recent") return b.lastPlayedDate.getTime() - a.lastPlayedDate.getTime();
        if (histSortMode === "playtime") return b.totalDurationSeconds - a.totalDurationSeconds;
        if (histSortMode === "sessions") return b.sessionCount - a.sessionCount;
        if (histSortMode === "longest") {
          const maxA = Math.max(...a.sessions.map((s) => s.durationSeconds));
          const maxB = Math.max(...b.sessions.map((s) => s.durationSeconds));
          return maxB - maxA;
        }
        if (histSortMode === "name") return a.gameName.localeCompare(b.gameName);
        return 0;
      });

      const totalDaySeconds = dayData.sessions.reduce((acc, s) => acc + s.durationSeconds, 0);

      return {
        key: dayKey,
        label,
        subLabel,
        date: dayData.date,
        totalDurationSeconds: totalDaySeconds,
        totalDurationMinutes: Math.floor(totalDaySeconds / 60),
        sessionCount: dayData.sessions.length,
        gameGroups,
      };
    });

    groups.sort((a, b) => b.date.getTime() - a.date.getTime());

    return groups;
  }, [filteredHistSessions, games, histSortMode]);

  const detailHistGameStats = useMemo(() => {
    if (!detailHistGame) return null;
    const gameSessions = rawSessions.filter((s) => s.gameId === detailHistGame.id);
    if (gameSessions.length === 0) {
      return {
        totalPlaytime: formatHistDuration(detailHistGame.total_playtime_seconds || detailHistGame.total_playtime * 60),
        sessionCount: detailHistGame.launch_count,
        avgDuration: "—",
        longestDuration: "—",
        firstPlayed: "Never",
        lastPlayed: detailHistGame.last_played ? new Date(detailHistGame.last_played).toLocaleDateString() : "Never",
        todayPlaytime: "0m",
        weekPlaytime: "0m",
        sessions: [],
      };
    }

    const totalSeconds = gameSessions.reduce((acc, s) => acc + s.durationSeconds, 0);
    const avgSeconds = Math.round(totalSeconds / gameSessions.length);
    const longestSeconds = Math.max(...gameSessions.map((s) => s.durationSeconds));

    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;

    let todaySec = 0;
    let weekSec = 0;

    gameSessions.forEach((s) => {
      const t = s.startDate.getTime();
      if (t >= todayMidnight) todaySec += s.durationSeconds;
      if (t >= sevenDaysAgo) weekSec += s.durationSeconds;
    });

    const sortedAsc = [...gameSessions].sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
    const sortedDesc = [...gameSessions].sort((a, b) => b.startDate.getTime() - a.startDate.getTime());

    return {
      totalPlaytime: formatHistDuration(totalSeconds),
      sessionCount: gameSessions.length,
      avgDuration: formatHistDuration(avgSeconds),
      longestDuration: formatHistDuration(longestSeconds),
      firstPlayed: sortedAsc[0].startDate.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }),
      lastPlayed: formatRelativeTime(sortedDesc[0].startDate),
      todayPlaytime: formatHistDuration(todaySec),
      weekPlaytime: formatHistDuration(weekSec),
      sessions: sortedDesc,
    };
  }, [detailHistGame, rawSessions]);

  const [isOnline, setIsOnline] = useState(true);

  const checkConnectivity = useCallback(async () => {
    try {
      const active = await invoke<boolean>("check_internet_connectivity");
      setIsOnline(active);
      return active;
    } catch {
      setIsOnline(false);
      return false;
    }
  }, []);

  useEffect(() => {
    checkConnectivity();
    const interval = window.setInterval(checkConnectivity, 8000);
    const handleOnline = () => { setIsOnline(true); checkConnectivity(); };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [checkConnectivity]);

  async function verifyInternet(featureName: string): Promise<boolean> {
    const active = await checkConnectivity();
    if (active) return true;
    setOfflineAlertOpen({ actionName: featureName });
    focusRef.current.pushFocus();
    playSound("error");
    window.setTimeout(() => focusRef.current.focusFirstInModal(), 40);
    return false;
  }

  const customWallpaperUrl = settings?.custom_wallpaper_enabled && settings?.custom_wallpaper_path
    ? convertFileSrc(settings.custom_wallpaper_path)
    : null;

  return (
    <div id="app">
      <div
        id="bgwrap"
        style={{
          ["--bg-pos-x" as any]: `${settings?.bg_pos_x ?? 0}`,
          ["--bg-pos-y" as any]: `${settings?.bg_pos_y ?? 0}`,
          ["--bg-scale" as any]: `${settings?.bg_scale ?? 100}`,
          ["--bg-fade-left" as any]: `${settings?.bg_fade_left ?? 70}%`,
          ["--bg-fade-right" as any]: `${settings?.bg_fade_right ?? 20}%`,
          ["--bg-fade-top" as any]: `${settings?.bg_fade_top ?? 15}%`,
          ["--bg-fade-bottom" as any]: `${settings?.bg_fade_bottom ?? 50}%`,
          ["--bg-anim-dur" as any]: (settings?.bg_animation_speed === "slow" ? "24s" : settings?.bg_animation_speed === "fast" ? "10s" : "16s"),
          ["--bg-anim-str" as any]: `${settings?.bg_animation_strength ?? 5}`,
        }}
      >
        {customWallpaperUrl ? (
          <div
            className={`bg-layer active bg-anim-${settings?.bg_animation_style || "drift"}`}
            style={{ backgroundImage: `url(${customWallpaperUrl})` }}
          />
        ) : (
          <>
            <div
              className={`bg-layer ${backgroundLayer === 0 ? `active bg-anim-${settings?.bg_animation_style || "drift"}` : ""}`}
              style={{
                backgroundImage: (view === "search" && onlineBackgroundUrl)
                  ? `url(${onlineBackgroundUrl})`
                  : (backgroundGames[0] || (backgroundLayer === 0 ? heroGame : null))
                    ? `url(${coverUrl((backgroundGames[0] || heroGame)!.wallpaper_path || (backgroundGames[0] || heroGame)!.cover_path)})`
                    : undefined,
              }}
            />
            <div
              className={`bg-layer ${backgroundLayer === 1 ? `active bg-anim-${settings?.bg_animation_style || "drift"}` : ""}`}
              style={{
                backgroundImage: (view === "search" && onlineBackgroundUrl)
                  ? `url(${onlineBackgroundUrl})`
                  : (backgroundGames[1] || (backgroundLayer === 1 ? heroGame : null))
                    ? `url(${coverUrl((backgroundGames[1] || heroGame)!.wallpaper_path || (backgroundGames[1] || heroGame)!.cover_path)})`
                    : undefined,
              }}
            />
          </>
        )}
        <div id="bgscrim" />
      </div>

      <div id="topbar">
        <div className="brand"><span className="g">G</span> GAMEFUN</div>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div className="topbar-clock">
            <span className="topbar-clock-date">
              {currentDateTime.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
            </span>
            <span className="topbar-clock-sep">•</span>
            <span className="topbar-clock-time">
              {currentDateTime.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", hour12: true })}
            </span>
          </div>
          <div className={`net-status-badge ${isOnline ? "online" : "offline"}`}>
            <span className="net-dot" />
            <span className="net-text">{isOnline ? "Online" : "Offline"}</span>
          </div>
          <div id="user-pill">{profile?.profile_image ? <img src={coverUrl(profile.profile_image)} alt="" /> : "◉"} {profile?.display_name || "Player"}</div>
        </div>
      </div>

      <div id="views">
        {/* ==================== 1. HOME VIEW ==================== */}
        <HomeView
          active={view === "home"}
          settings={settings}
          recentGames={recentGames}
          games={games}
          detectedInstalledStores={detectedInstalledStores}
          storeGamesCountMap={storeGamesCountMap}
          homeGreeting={homeGreeting}
          selRail={selRail}
          setSelRail={setSelRail}
          selectGame={selectGame}
          previewBackground={previewBackground}
          coverUrl={coverUrl}
          fmtTime={fmtTime}
          formatRelativeTime={formatRelativeTime}
          onSelectStore={(store) => {
            focusRef.current.pushFocus();
            setSelectedStoreDetail(store);
            playSound("switch");
          }}
        />

        {/* ==================== 2. LIBRARY VIEW ==================== */}
        <LibraryView
          active={view === "library"}
          games={games}
          visibleGames={visibleGames}
          search={search}
          setSearch={setSearch}
          openVirtualKeyboard={(title, value, onChange, placeholder) => {
            setVkTarget({ title, value, onChange, placeholder });
          }}
          selectedTag={selectedTag}
          setSelectedTag={setSelectedTag}
          libStoreFilter={libStoreFilter}
          setLibStoreFilter={setLibStoreFilter}
          sortMode={sortMode}
          setSortMode={setSortMode}
          setSortDirection={setSortDirection}
          libTypeFilter={libTypeFilter}
          setLibTypeFilter={setLibTypeFilter}
          libraryView={libraryView}
          setLibraryView={setLibraryView}
          saveLibrarySetting={saveLibrarySetting}
          scanningPhase={scanningPhase}
          scanAllLaunchersFlow={scanAllLaunchersFlow}
          detectedInstalledStores={detectedInstalledStores}
          storeGamesCountMap={storeGamesCountMap}
          onOpenFilterModal={() => {
            focusRef.current.pushFocus();
            setShowLibFilterModal(true);
            playSound("switch");
            window.setTimeout(() => focusRef.current.focusFirstInModal(), 40);
          }}
          onSelectStore={(st) => {
            focusRef.current.pushFocus();
            setSelectedStoreDetail(st);
            playSound("switch");
          }}
          selectGame={selectGame}
          previewBackground={previewBackground}
          deleteGame={deleteGame}
          toggleFavorite={toggleFavorite}
          startEditingGame={startEditingGame}
          handleAddGame={handleAddGame}
          launchGame={launchGame}
          coverUrl={coverUrl}
          fmtTime={fmtTime}
          parseTags={parseTags}
          playSound={playSound}
        />

        {/* ==================== 2.5. GAME TUNING VIEW ==================== */}
        <div className={`view ${view === "tuning" ? "active" : ""}`}>
          <TuningView
            games={games}
            selectedGameIndex={selRail}
            onSelectGameIndex={(idx) => {
              setSelRail(idx);
              if (games[idx]) previewBackground(games[idx]);
            }}
            controllerConnected={controllerConnected}
            promptStyle={controllerSettings.promptStyle}
            playSound={playSound}
            showNotification={showNotif}
            onLaunchGame={(g) => launchGame(g)}
          />
        </div>

        {/* ==================== 3. SEARCH & DISCOVERY VIEW ==================== */}
        <SearchView
          active={view === "search"}
          searchOnlineQuery={searchOnlineQuery}
          setSearchOnlineQuery={setSearchOnlineQuery}
          searchOnlineFilter={searchOnlineFilter}
          setSearchOnlineFilter={setSearchOnlineFilter}
          searchSortMode={searchSortMode}
          setSearchSortMode={setSearchSortMode}
          searchResults={searchResults}
          setSearchResults={setSearchResults}
          searchingOnline={searchingOnline}
          executeOnlineSearch={executeOnlineSearch}
          controllerConnected={controllerConnected}
          openVirtualKeyboard={(title, value, onChange, placeholder, onSubmit) => {
            setVkTarget({ title, value, onChange, placeholder, onSubmit });
          }}
          searchMainGames={searchMainGames}
          searchDlcItems={searchDlcItems}
          openOnlineGameDetails={openOnlineGameDetails}
          setOnlineBackgroundUrl={setOnlineBackgroundUrl}
          playSound={playSound}
        />

        {/* ==================== 4. HISTORY VIEW ==================== */}
        <HistoryView
          active={view === "history"}
          overallHistStats={overallHistStats}
          activeSessions={activeSessions}
          games={games}
          history={history}
          histDateGroups={histDateGroups}
          historyLayout={historyLayout}
          handleSetHistoryLayout={handleSetHistoryLayout}
          histSearch={histSearch}
          setHistSearch={setHistSearch}
          histDateFilter={histDateFilter}
          setHistDateFilter={setHistDateFilter}
          histStoreFilter={histStoreFilter}
          setHistStoreFilter={setHistStoreFilter}
          histGameFilter={histGameFilter}
          setHistGameFilter={setHistGameFilter}
          histSortMode={histSortMode}
          setHistSortMode={setHistSortMode}
          handleExportJson={handleExportJson}
          handleExportCsv={handleExportCsv}
          onOpenClearConfirm={() => {
            focusRef.current.pushFocus();
            setShowClearHistConfirm(true);
          }}
          onClearFilters={() => {
            setHistDateFilter("all");
            setHistGameFilter("all");
            setHistStoreFilter("all");
            setHistActivityFilter("all");
            setHistSearch("");
            playSound("switch");
          }}
          selectGame={selectGame}
          openGameDetail={openGameDetail}
          launchGame={launchGame}
          previewBackground={previewBackground}
          coverUrl={coverUrl}
          formatRelativeTime={formatRelativeTime}
          formatHistDuration={formatHistDuration}
          formatExactTime={formatExactTime}
          playSound={playSound}
        />

        {/* ==================== 5. PROFILE VIEW ==================== */}
        <ProfileView
          active={view === "profile"}
          profile={profile}
          games={games}
          overallHistStats={overallHistStats}
          steamProfileData={steamProfileData}
          storeProviders={storeProviders}
          profileBadges={profileBadges}
          chooseProfileImage={chooseProfileImage}
          saveProfileField={saveProfileField}
          openVirtualKeyboard={(title, value, onChange, placeholder) => {
            setVkTarget({ title, value, onChange, placeholder });
          }}
          onOpenProfileSyncModal={() => {
            focusRef.current.pushFocus();
            setShowProfileSyncModal(true);
          }}
          selectGame={selectGame}
          previewBackground={previewBackground}
          coverUrl={coverUrl}
        />

        {/* ==================== 6. SETTINGS VIEW ==================== */}
        <SettingsView
          active={view === "settings"}
          settings={settings}
          setSettings={setSettings}
          setSection={setSection}
          selectSetSection={selectSetSection}
          updateBackgroundSetting={updateBackgroundSetting}
          resetBackgroundSettings={resetBackgroundSettings}
          showNotif={showNotif}
          playSound={playSound}
          fileLabel={fileLabel}
          consoleTheme={consoleTheme}
          applyConsoleTheme={applyConsoleTheme}
          saveAccent={saveAccent}
          soundSettings={soundSettings}
          persistSoundSettings={persistSoundSettings}
          chooseSoundFor={chooseSoundFor}
          previewSound={previewSound}
          stopPreview={stopPreview}
          resetSound={resetSound}
          chooseBackgroundMusic={chooseBackgroundMusic}
          toggleBackgroundMusicEnabled={toggleBackgroundMusicEnabled}
          toggleBackgroundMusicPlayback={toggleBackgroundMusicPlayback}
          clearAllSoundCustomizations={clearAllSoundCustomizations}
          controllerSettings={controllerSettings}
          persistControllerSettings={persistControllerSettings}
          controllerConnected={controllerConnected}
          controllerDeviceName={controllerDeviceName}
          controllerManager={controllerRef.current}
          onTestVibration={() => controllerRef.current.triggerVibration("select")}
          uiScale={uiScale}
          saveUiScale={saveUiScale}
          libraryView={libraryView}
          setLibraryView={setLibraryView}
          saveLibrarySetting={saveLibrarySetting}
          sortMode={sortMode}
          setSortMode={setSortMode}
          historyLayout={historyLayout}
          handleSetHistoryLayout={handleSetHistoryLayout}
          storeProviders={storeProviders}
          scanAllLaunchersFlow={scanAllLaunchersFlow}
          refreshLaunchers={refreshLaunchers}
          chooseCommonBackupPath={chooseCommonBackupPath}
          commonBackupPath={commonBackupPath}
          refreshGames={refreshGames}
          refreshHistory={refreshHistory}
          handleExportJson={handleExportJson}
          handleExportCsv={handleExportCsv}
        />
      </div>

      {/* ==================== BOTTOM NAVIGATION ==================== */}
      <div id="bottomnav">
        {VIEWS.map((v) => (
          <div key={v} title={`Open ${v}`} className={`navitem ${view === v ? "active" : ""}`} tabIndex={0} onClick={() => goView(v)}>
            <span className="ic">{{ home: "⌂", library: "▦", tuning: "⚡", search: "🔍", history: "◷", profile: "◍", settings: "⚙" }[v]}</span>
            {v === "tuning" ? "Game Tuning" : v[0].toUpperCase() + v.slice(1)}
          </div>
        ))}
        {controllerConnected && (
          <div className="bottomnav-prompts">
            <ControllerPrompt action="SELECT" style={controllerSettings.promptStyle} label="Select" />
            <ControllerPrompt action="BACK" style={controllerSettings.promptStyle} label="Back" />
            <ControllerPrompt action="OPTIONS" style={controllerSettings.promptStyle} label="Options" />
            <ControllerPrompt action="FILTER" style={controllerSettings.promptStyle} label="Search / Filter" />
            <ControllerPrompt action="TAB_PREVIOUS" style={controllerSettings.promptStyle} label="Sections" />
          </div>
        )}
      </div>

      {/* Quick Menu */}
      <div className={`qmscrim ${quickOpen ? "show" : ""}`} onClick={() => setQuickOpen(false)} />
      <div id="quickmenu" className={quickOpen ? "open" : ""}>
        <div style={{ fontSize: 12, letterSpacing: 2, color: "var(--text-dim)", fontWeight: 700, marginBottom: 10 }}>QUICK MENU</div>
        <div className="qmitem" tabIndex={0} onClick={() => goView("home")}>Home</div>
        <div className="qmitem" tabIndex={0} onClick={() => goView("library")}>Library</div>
        <div className="qmitem" tabIndex={0} onClick={() => goView("tuning")}>Game Tuning</div>
        <div className="qmitem" tabIndex={0} onClick={() => goView("search")}>Discover & Search</div>
        <div className="qmitem" tabIndex={0} onClick={() => goView("history")}>History</div>
        <div className="qmitem" tabIndex={0} onClick={() => goView("profile")}>Profile</div>
        <div className="qmitem" tabIndex={0} onClick={() => goView("settings")}>Settings</div>
        <div
          className="qmitem power"
          tabIndex={0}
          onClick={() => {
            setQuickOpen(false);
            setConfirmState({ title: "Exit GameFun?", sub: "Running games will be closed and their save backups preserved.", onOk: handlePowerExit });
          }}
        >
          Power / Exit
        </div>
      </div>

      {/* Scan Launchers Progress & Report Modal */}
      {showScanModal && (
        <div id="scan-launchers-modal" className="show modal-backdrop" onClick={() => { setShowScanModal(false); focusRef.current.popFocus(); }}>
          <div className="install-modal-box" onClick={(e) => e.stopPropagation()} style={{ width: "min(560px, calc(100vw - 40px))" }}>
            <h3 style={{ font: "700 22px 'Space Grotesk', sans-serif" }}>
              {scanningPhase === "scanning" ? "Scanning Game Launchers..." : "Scan Complete"}
            </h3>
            <p style={{ fontSize: 13, color: "var(--text-dim)" }}>
              {scanningPhase === "scanning"
                ? "Discovering Steam, Epic Games, and PC launchers installed on this system..."
                : `${scanReport?.total_launchers_detected || 0} launchers detected · ${scanReport?.total_games_found || 0} games found (${scanReport?.total_new_games || 0} new imported)`}
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 10, margin: "10px 0" }}>
              {scanningPhase === "scanning" ? (
                <div style={{ padding: "20px 0", textAlign: "center", color: "var(--accent-b)", fontSize: 14 }}>
                  ⏳ Inspecting Windows registry and game manifests...
                </div>
              ) : (
                scanReport?.store_results.map((res) => (
                  <div
                    key={res.store_id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "10px 14px",
                      background: "rgba(255, 255, 255, 0.04)",
                      borderRadius: 10,
                      border: "1px solid var(--line)",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span style={{ fontSize: 16 }}>{res.detected ? "✓" : "—"}</span>
                      <div>
                        <strong style={{ fontSize: 14 }}>{res.store_name}</strong>
                        <div style={{ fontSize: 11, color: "var(--text-dim)" }}>
                          {res.detected ? (res.games_count > 0 ? `${res.games_count} games discovered` : "Installed") : "Not detected"}
                        </div>
                      </div>
                    </div>
                    {res.detected && res.new_games_count > 0 && (
                      <span className="search-card-discount" style={{ background: "#4ade80", color: "#000" }}>
                        +{res.new_games_count} new
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>

            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => { setShowScanModal(false); focusRef.current.popFocus(); }}
                tabIndex={0}
              >
                Close
              </button>
              {scanningPhase === "done" && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setShowScanModal(false);
                    focusRef.current.popFocus();
                    goView("library");
                  }}
                  tabIndex={0}
                >
                  View Library
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Store Detail Modal */}
      {selectedStoreDetail && (
        <div id="store-detail-modal" className="show modal-backdrop" onClick={() => { setSelectedStoreDetail(null); focusRef.current.popFocus(); }}>
          <div className="install-modal-box" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div className={`store-card-icon ${selectedStoreDetail.id}`} style={{ width: 44, height: 44, fontSize: 22 }}>
                {selectedStoreDetail.id === "steam" ? "♨" : selectedStoreDetail.id === "epic" ? "E" : selectedStoreDetail.id === "gog" ? "G" : "🎮"}
              </div>
              <div>
                <h3 style={{ font: "700 22px 'Space Grotesk', sans-serif", margin: 0 }}>{selectedStoreDetail.display_name}</h3>
                <span style={{ fontSize: 12, color: "#4ade80" }}>
                  ✓ {storeGamesCountMap[selectedStoreDetail.id.toLowerCase()] || 0} Installed Games
                </span>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
              <button
                type="button"
                className="store-choice-btn"
                onClick={() => {
                  launchStoreApp(selectedStoreDetail.id, false);
                  setSelectedStoreDetail(null);
                  focusRef.current.popFocus();
                }}
                tabIndex={0}
              >
                <span>🚀 Open {selectedStoreDetail.display_name}</span>
                <span style={{ fontSize: 11, color: "var(--accent-b)" }}>Launch App →</span>
              </button>

              {selectedStoreDetail.supports_big_screen && (
                <button
                  type="button"
                  className="store-choice-btn"
                  onClick={() => {
                    launchStoreApp(selectedStoreDetail.id, true);
                    setSelectedStoreDetail(null);
                    focusRef.current.popFocus();
                  }}
                  tabIndex={0}
                >
                  <span>📺 Open Big Picture Mode</span>
                  <span style={{ fontSize: 11, color: "var(--accent-b)" }}>Full Screen UI →</span>
                </button>
              )}

              <button
                type="button"
                className="store-choice-btn"
                onClick={() => {
                  setLibStoreFilter(selectedStoreDetail.id);
                  setSelectedStoreDetail(null);
                  focusRef.current.popFocus();
                  goView("library");
                }}
                tabIndex={0}
              >
                <span>▦ View {selectedStoreDetail.display_name} Games in Library</span>
                <span style={{ fontSize: 11, color: "var(--accent-b)" }}>Filter Library →</span>
              </button>
            </div>

            <button
              type="button"
              className="btn btn-ghost"
              style={{ marginTop: 8 }}
              onClick={() => { setSelectedStoreDetail(null); focusRef.current.popFocus(); }}
              tabIndex={0}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Confirm Dialog Modal */}
      {confirmState && (
        <div id="confirm" className="show">
          <div className="confirmbox">
            <h3>{confirmState.title}</h3>
            <p>{confirmState.sub}</p>
            <div className="confirmrow">
              <button className="btn btn-ghost" onClick={() => { setConfirmState(null); focusRef.current.popFocus(); }}>Cancel</button>
              <button className="btn btn-primary" onClick={confirmState.onOk}>Confirm</button>
            </div>
          </div>
        </div>
      )}

      {/* Game Details Modal (Search Discovery) */}
      {selectedGameDetails && (
        <div id="game-details-modal" className="show" onClick={() => { setSelectedGameDetails(null); focusRef.current.popFocus(); }}>
          <div className="game-details-box" onClick={(e) => e.stopPropagation()}>
            <div
              className="details-hero"
              style={{ backgroundImage: selectedGameDetails.background_image || selectedGameDetails.header_image ? `url(${selectedGameDetails.background_image || selectedGameDetails.header_image})` : undefined }}
            >
              <div className="details-hero-scrim" />
              <button
                type="button"
                className="details-close-btn"
                onClick={() => { setSelectedGameDetails(null); focusRef.current.popFocus(); }}
                title="Close (B / Esc)"
                tabIndex={0}
              >
                ✕
              </button>
              <div className="details-hero-content">
                <div className="hero-eyebrow" style={{ color: "var(--accent-b)" }}>{selectedGameDetails.store_name.toUpperCase()} STORE</div>
                <h1 className="details-title">{selectedGameDetails.name}</h1>
                <div className="details-meta-line">
                  {selectedGameDetails.developer && <span>Dev: {selectedGameDetails.developer}</span>}
                  {selectedGameDetails.release_date && <span>Released: {selectedGameDetails.release_date}</span>}
                  {selectedGameDetails.genres.length > 0 && <span>Genres: {selectedGameDetails.genres.join(", ")}</span>}
                </div>
              </div>
            </div>

            <div className="details-body">
              {/* Official Trailer Video Player (16:9 Display Aspect Ratio) */}
              {selectedGameDetails.movies && selectedGameDetails.movies.length > 0 && (
                <div className="details-media-section">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div className="details-media-label">Official Trailers & Gameplay</div>
                    <span style={{ fontSize: 11, color: "var(--accent-b)", fontWeight: 600 }}>
                      {selectedGameDetails.movies[selectedTrailerIdx || 0]?.name || "Trailer"}
                    </span>
                  </div>
                  <div className="details-video-wrapper">
                    <video
                      key={selectedGameDetails.movies[selectedTrailerIdx || 0]?.id || 0}
                      poster={selectedGameDetails.movies[selectedTrailerIdx || 0]?.thumbnail}
                      controls
                      autoPlay
                      muted
                      playsInline
                      preload="auto"
                      crossOrigin="anonymous"
                      className="details-video-player"
                    >
                      {selectedGameDetails.movies[selectedTrailerIdx || 0]?.mp4_url && (
                        <source
                          src={selectedGameDetails.movies[selectedTrailerIdx || 0]?.mp4_url!}
                          type="video/mp4"
                        />
                      )}
                      {selectedGameDetails.movies[selectedTrailerIdx || 0]?.webm_url && (
                        <source
                          src={selectedGameDetails.movies[selectedTrailerIdx || 0]?.webm_url!}
                          type="video/webm"
                        />
                      )}
                      Your launcher does not support embedded HTML5 video.
                    </video>
                  </div>
                  {selectedGameDetails.movies.length > 1 && (
                    <div className="details-trailer-tabs">
                      {selectedGameDetails.movies.map((m, idx) => (
                        <button
                          key={m.id}
                          type="button"
                          className={`tab ${(selectedTrailerIdx || 0) === idx ? "active" : ""}`}
                          tabIndex={0}
                          onClick={() => setSelectedTrailerIdx(idx)}
                        >
                          ▶ {m.name || `Trailer ${idx + 1}`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Screenshots Gallery */}
              {selectedGameDetails.screenshots && selectedGameDetails.screenshots.length > 0 && (
                <div className="details-media-section">
                  <div className="details-media-label">Screenshots</div>
                  <div className="details-screenshots-grid">
                    {selectedGameDetails.screenshots.map((s, idx) => (
                      <img
                        key={idx}
                        src={s}
                        alt="Screenshot"
                        className="details-screenshot-thumb"
                        tabIndex={0}
                        onClick={() => {
                          focusRef.current.pushFocus();
                          setPreviewScreenshotUrl(s);
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="details-desc" dangerouslySetInnerHTML={{ __html: selectedGameDetails.description || selectedGameDetails.short_description }} />

              {/* Pricing & Availability Matrix */}
              <div className="profile-section-title">Available Store Pricing</div>
              <div className="details-pricing-grid">
                {selectedGameDetails.prices.map((p) => (
                  <div key={p.store_id} className="details-price-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ fontSize: 13, textTransform: "uppercase" }}>{p.store_name}</strong>
                      {p.discount_percent > 0 && <span className="search-card-discount">-{p.discount_percent}%</span>}
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 800, color: "#4ade80" }}>{p.formatted_price}</div>
                    {p.initial_price && <div style={{ fontSize: 11, color: "var(--text-dim)", textDecoration: "line-through" }}>{p.initial_price}</div>}
                  </div>
                ))}
              </div>
            </div>

            {/* Fixed Action Buttons Bar - Always Visible and Accessible */}
            <div className="details-actions-bar">
              {selectedGameDetails.is_installed ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const local = games.find((g) => g.canonical_game_id === selectedGameDetails.canonical_game_id || g.id === selectedGameDetails.local_game_id);
                    if (local) {
                      setSelectedGameDetails(null);
                      launchGame(local);
                    }
                  }}
                  tabIndex={0}
                >
                  ▶ Play Now
                </button>
              ) : selectedGameDetails.is_in_library ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setInstallModalGame(selectedGameDetails);
                  }}
                  tabIndex={0}
                >
                  💾 Install via Store
                </button>
              ) : null}

              {selectedGameDetails.prices.length > 0 && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={async () => {
                    if (!await verifyInternet(`${selectedGameDetails.store_name} Store Page`)) return;
                    const p = selectedGameDetails.prices[0];
                    const url = p.direct_link || p.store_url;
                    try {
                      await invoke("open_url_external", { url });
                    } catch {
                      window.open(url, "_blank");
                    }
                  }}
                  tabIndex={0}
                >
                  🛒 View in {selectedGameDetails.store_name} Store
                </button>
              )}

              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => { setSelectedGameDetails(null); focusRef.current.popFocus(); }}
                tabIndex={0}
              >
                ✕ Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Screenshot Full Resolution Preview Overlay */}
      {previewScreenshotUrl && (
        <div
          id="artwork-viewer"
          className="show"
          onClick={() => { setPreviewScreenshotUrl(null); focusRef.current.popFocus(); }}
          style={{ zIndex: 1300 }}
        >
          <button
            type="button"
            className="art-close"
            onClick={() => { setPreviewScreenshotUrl(null); focusRef.current.popFocus(); }}
            tabIndex={0}
            title="Close Preview (B / Esc)"
          >
            ✕
          </button>
          <img
            src={previewScreenshotUrl}
            alt="Full screenshot"
            className="art-img"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "92vw", maxHeight: "90vh", borderRadius: 12, boxShadow: "0 20px 60px rgba(0,0,0,0.9)" }}
          />
        </div>
      )}

      {/* Store Install Dialog Modal */}
      {installModalGame && (
        <div id="install-modal" className="show" onClick={() => { setInstallModalGame(null); focusRef.current.popFocus(); }}>
          <div className="install-modal-box" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ font: "700 20px 'Space Grotesk', sans-serif" }}>Install {installModalGame.name}</h3>
            <p style={{ fontSize: 13, color: "var(--text-dim)" }}>Choose the store launcher to download and install this title:</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <button
                type="button"
                className="store-choice-btn"
                onClick={() => {
                  const appId = (installModalGame as any).store_game_id || "";
                  if (appId) {
                    invoke("open_url_external", { url: `steam://install/${appId}` }).catch(() => {
                      window.open(`steam://install/${appId}`);
                    });
                    showNotif("Steam Installation", `Sending install command for ${installModalGame.name} to Steam...`);
                  } else {
                    launchStoreApp("steam", false);
                  }
                  setInstallModalGame(null);
                  focusRef.current.popFocus();
                }}
              >
                <span>♨ Steam</span>
                <span style={{ fontSize: 11, color: "var(--accent-b)" }}>Deep Link Install →</span>
              </button>
              <button
                type="button"
                className="store-choice-btn"
                onClick={() => {
                  launchStoreApp("epic", false);
                  setInstallModalGame(null);
                  focusRef.current.popFocus();
                }}
              >
                <span>E Epic Games Launcher</span>
                <span style={{ fontSize: 11, color: "var(--accent-b)" }}>Open Epic →</span>
              </button>
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ marginTop: 8 }}
              onClick={() => { setInstallModalGame(null); focusRef.current.popFocus(); }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Store Detail & Launcher Actions Modal */}
      {selectedStoreDetail && (
        <div
          id="store-detail-modal"
          className="show"
          onClick={() => { setSelectedStoreDetail(null); focusRef.current.popFocus(); }}
        >
          <div className="store-detail-box" onClick={(e) => e.stopPropagation()}>
            <div className="store-detail-header">
              <div className={`store-card-icon lg ${selectedStoreDetail.id}`}>
                {selectedStoreDetail.id === "steam" ? "♨" : selectedStoreDetail.id === "epic" ? "E" : selectedStoreDetail.id === "gog" ? "G" : selectedStoreDetail.id === "xbox" ? "X" : "🎮"}
              </div>
              <div className="store-detail-header-info">
                <div className="hero-eyebrow">STORE & LAUNCHER</div>
                <h2>{selectedStoreDetail.display_name}</h2>
                <div className="store-detail-meta">
                  <span className={`store-status-pill ${selectedStoreDetail.installed ? "installed" : "not-installed"}`}>
                    {selectedStoreDetail.installed ? "● Installed & Detected" : "○ Not Installed"}
                  </span>
                  <span>{storeGamesCountMap[selectedStoreDetail.id.toLowerCase()] || 0} Games Imported</span>
                </div>
              </div>
              <button
                type="button"
                className="details-close-btn"
                onClick={() => { setSelectedStoreDetail(null); focusRef.current.popFocus(); }}
                tabIndex={0}
                title="Close (B / Esc)"
              >
                ✕
              </button>
            </div>

            <div className="store-detail-body">
              {selectedStoreDetail.executable_path && (
                <div className="store-detail-path-row">
                  <span className="store-detail-path-lbl">Detected Executable Path:</span>
                  <span className="store-detail-path-val">{selectedStoreDetail.executable_path}</span>
                </div>
              )}

              <div className="store-detail-actions-grid">
                <button
                  type="button"
                  className="btn btn-primary store-modal-btn"
                  onClick={() => {
                    launchStoreApp(selectedStoreDetail.id, false);
                    setSelectedStoreDetail(null);
                    focusRef.current.popFocus();
                  }}
                  tabIndex={0}
                  autoFocus
                >
                  🚀 Launch {selectedStoreDetail.display_name}
                </button>

                {selectedStoreDetail.supports_big_screen && (
                  <button
                    type="button"
                    className="btn btn-ghost store-modal-btn"
                    style={{ borderColor: "var(--accent-a)", background: "rgba(124, 108, 255, 0.15)" }}
                    onClick={() => {
                      launchStoreApp(selectedStoreDetail.id, true);
                      setSelectedStoreDetail(null);
                      focusRef.current.popFocus();
                    }}
                    tabIndex={0}
                  >
                    📺 Open in Big Picture Mode
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-ghost store-modal-btn"
                  onClick={() => {
                    setLibStoreFilter(selectedStoreDetail.id);
                    goView("library");
                    setSelectedStoreDetail(null);
                    focusRef.current.popFocus();
                  }}
                  tabIndex={0}
                >
                  🎮 View {selectedStoreDetail.display_name} Games in Library
                </button>

                <button
                  type="button"
                  className="btn btn-ghost store-modal-btn"
                  onClick={() => {
                    setSelectedStoreDetail(null);
                    focusRef.current.popFocus();
                    scanAllLaunchersFlow();
                  }}
                  tabIndex={0}
                >
                  🔍 Scan & Import Installed Games
                </button>

                <button
                  type="button"
                  className="btn btn-ghost store-modal-btn"
                  onClick={async () => {
                    if (!await verifyInternet(`${selectedStoreDetail.display_name} Web Store`)) return;
                    const storeUrls: Record<string, string> = {
                      steam: "https://store.steampowered.com",
                      epic: "https://store.epicgames.com",
                      gog: "https://www.gog.com",
                      xbox: "https://www.xbox.com/games",
                    };
                    const url = storeUrls[selectedStoreDetail.id] || "https://store.steampowered.com";
                    invoke("open_url_external", { url }).catch(() => window.open(url, "_blank"));
                  }}
                  tabIndex={0}
                >
                  🌐 Browse {selectedStoreDetail.display_name} Store Online
                </button>
              </div>
            </div>

            <div className="store-detail-footer">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => { setSelectedStoreDetail(null); focusRef.current.popFocus(); }}
                tabIndex={0}
              >
                ✕ Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scan Launchers Detailed Modal */}
      {showScanModal && (
        <div
          id="scan-launchers-modal"
          className="show"
          onClick={() => {
            if (scanningPhase === "done") {
              setShowScanModal(false);
              focusRef.current.popFocus();
              focusRef.current.restore(viewRef.current);
            }
          }}
        >
          <div className="scan-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="scan-modal-header">
              <div className="scan-modal-icon">
                {scanningPhase === "scanning" ? "🔄" : "✅"}
              </div>
              <div>
                <h3 style={{ font: "800 22px 'Space Grotesk', sans-serif", margin: 0 }}>
                  {scanningPhase === "scanning" ? "Scanning PC Launchers..." : "Launcher Scan Complete"}
                </h3>
                <span style={{ fontSize: 13, color: "var(--text-dim)" }}>
                  {scanningPhase === "scanning"
                    ? "Searching Steam, Epic Games, GOG Galaxy and installed launchers..."
                    : "Games library updated from detected launchers."}
                </span>
              </div>
            </div>

            {scanningPhase === "scanning" ? (
              <div className="scan-progress-box">
                <div className="scan-pulse-bar" />
                <div style={{ fontSize: 13, color: "var(--text-dim)", textAlign: "center" }}>
                  Reading local manifests and registry entries...
                </div>
              </div>
            ) : scanReport ? (
              <div className="scan-report-body">
                <div className="scan-stats-row">
                  <div className="scan-stat-card">
                    <span className="scan-stat-num">{scanReport.total_launchers_detected}</span>
                    <span className="scan-stat-lbl">Launchers Detected</span>
                  </div>
                  <div className="scan-stat-card">
                    <span className="scan-stat-num">{scanReport.total_games_found}</span>
                    <span className="scan-stat-lbl">Total Games Found</span>
                  </div>
                  <div className="scan-stat-card highlight">
                    <span className="scan-stat-num">{scanReport.total_new_games}</span>
                    <span className="scan-stat-lbl">New Games Added</span>
                  </div>
                </div>

                <div className="scan-stores-list">
                  {scanReport.store_results.map((st) => (
                    <div key={st.store_id} className="scan-store-row">
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span className={`store-dot ${st.detected ? "detected" : "not-detected"}`} />
                        <strong>{st.store_name}</strong>
                      </div>
                      <span style={{ fontSize: 12, color: "var(--text-dim)" }}>
                        {st.detected ? `${st.games_count} games (${st.new_games_count} new)` : "Not detected"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ padding: "20px 0", textAlign: "center", color: "var(--text-dim)" }}>
                No launchers detected on this system.
              </div>
            )}

            <div className="scan-modal-footer">
              <button
                type="button"
                className="btn btn-primary"
                disabled={scanningPhase === "scanning"}
                onClick={() => {
                  setShowScanModal(false);
                  focusRef.current.popFocus();
                  focusRef.current.restore(viewRef.current);
                }}
                tabIndex={0}
                autoFocus
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Library Filter & Sorting Modal */}
      {showLibFilterModal && (
        <div
          id="library-filter-modal"
          className="show"
          onClick={() => {
            setShowLibFilterModal(false);
            focusRef.current.popFocus();
          }}
        >
          <div className="lib-filter-box" onClick={(e) => e.stopPropagation()}>
            <div className="lib-filter-header">
              <div>
                <h3 style={{ font: "800 20px 'Space Grotesk', sans-serif", margin: 0 }}>Library Filters & Sorting</h3>
                <span style={{ fontSize: 13, color: "var(--text-dim)" }}>Customize your library display and view order</span>
              </div>
              <button
                type="button"
                className="details-close-btn"
                onClick={() => { setShowLibFilterModal(false); focusRef.current.popFocus(); }}
                tabIndex={0}
                title="Close"
              >
                ✕
              </button>
            </div>

            <div className="lib-filter-body">
              {/* 1. Sort Order */}
              <div className="lib-filter-section">
                <div className="lib-filter-section-title">SORT ORDER</div>
                <div className="lib-filter-pills-wrap">
                  {[
                    { id: "date_added", label: "Date Added" },
                    { id: "name", label: "Title (A-Z)" },
                    { id: "recent", label: "Recently Played" },
                    { id: "playtime", label: "Most Playtime" },
                    { id: "launches", label: "Launch Count" },
                    { id: "favorites", label: "Favorites First" },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`tag-pill ${sortMode === s.id ? "active" : ""}`}
                      tabIndex={0}
                      onClick={() => {
                        const value = s.id as SortMode;
                        setSortMode(value);
                        saveLibrarySetting("sort_mode", value);
                        playSound("nav");
                      }}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
                  <button
                    type="button"
                    className={`tab ${sortDirection === "descending" ? "active" : ""}`}
                    tabIndex={0}
                    onClick={() => {
                      setSortDirection("descending");
                      saveLibrarySetting("sort_direction", "descending");
                      playSound("nav");
                    }}
                  >
                    ↓ Descending (High to Low)
                  </button>
                  <button
                    type="button"
                    className={`tab ${sortDirection === "ascending" ? "active" : ""}`}
                    tabIndex={0}
                    onClick={() => {
                      setSortDirection("ascending");
                      saveLibrarySetting("sort_direction", "ascending");
                      playSound("nav");
                    }}
                  >
                    ↑ Ascending (Low to High)
                  </button>
                </div>
              </div>

              {/* 2. Platform / Store */}
              <div className="lib-filter-section">
                <div className="lib-filter-section-title">STORE / PLATFORM</div>
                <div className="lib-filter-pills-wrap">
                  {[
                    { id: "all", label: "All Platforms" },
                    { id: "steam", label: "♨ Steam" },
                    { id: "epic", label: "E Epic Games" },
                    { id: "gog", label: "G GOG Galaxy" },
                    { id: "xbox", label: "X Xbox" },
                    { id: "custom", label: "🎮 Custom / Local" },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      className={`tag-pill ${libStoreFilter === st.id ? "active" : ""}`}
                      tabIndex={0}
                      onClick={() => {
                        setLibStoreFilter(st.id);
                        playSound("nav");
                      }}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Tags & Genres */}
              {allLibraryTags.length > 0 && (
                <div className="lib-filter-section">
                  <div className="lib-filter-section-title">FILTER BY TAG / GENRE</div>
                  <div className="lib-filter-pills-wrap" style={{ maxHeight: 180, overflowY: "auto" }}>
                    <button
                      type="button"
                      className={`tag-pill ${selectedTag === null ? "active" : ""}`}
                      tabIndex={0}
                      onClick={() => { setSelectedTag(null); playSound("nav"); }}
                    >
                      All Tags
                    </button>
                    {allLibraryTags.map((tag) => {
                      const count = games.filter((g) => parseTags(g.tags).includes(tag)).length;
                      const isActive = selectedTag === tag;
                      return (
                        <button
                          key={tag}
                          type="button"
                          className={`tag-pill ${isActive ? "active" : ""}`}
                          tabIndex={0}
                          onClick={() => {
                            setSelectedTag(isActive ? null : tag);
                            playSound("nav");
                          }}
                        >
                          {tag} <span className="tag-pill-count">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="lib-filter-footer">
              <button
                type="button"
                className="btn btn-ghost"
                tabIndex={0}
                onClick={() => {
                  setLibStoreFilter("all");
                  setSelectedTag(null);
                  setSortMode("date_added");
                  setSortDirection("descending");
                  playSound("nav");
                }}
              >
                Reset All Filters
              </button>
              <button
                type="button"
                className="btn btn-primary"
                tabIndex={0}
                autoFocus
                onClick={() => {
                  setShowLibFilterModal(false);
                  focusRef.current.popFocus();
                  playSound("switch");
                }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Offline Warning Alert Modal */}
      {offlineAlertOpen && (
        <div
          id="offline-alert-modal"
          className="show"
          onClick={() => {
            setOfflineAlertOpen(null);
            focusRef.current.popFocus();
          }}
        >
          <div className="offline-alert-box" onClick={(e) => e.stopPropagation()}>
            <div className="offline-alert-header">
              <div className="offline-alert-icon">🌐</div>
              <div>
                <h3 style={{ font: "800 20px 'Space Grotesk', sans-serif", margin: 0, color: "var(--text)" }}>
                  No Internet Connection
                </h3>
                <span style={{ fontSize: 13, color: "#ef4444", fontWeight: 600 }}>
                  Network Required for {offlineAlertOpen.actionName}
                </span>
              </div>
            </div>

            <div className="offline-alert-body">
              <p style={{ margin: 0 }}>
                This feature requires an active internet connection to communicate with online store servers and fetch cloud data.
              </p>
              <p style={{ margin: 0, fontSize: 13, color: "var(--text-dim)" }}>
                Please verify your Wi-Fi, Ethernet, or internet service connection and try again.
              </p>
            </div>

            <div className="offline-alert-footer">
              <button
                type="button"
                className="btn btn-ghost"
                tabIndex={0}
                onClick={() => {
                  setOfflineAlertOpen(null);
                  focusRef.current.popFocus();
                  playSound("switch");
                }}
              >
                Dismiss
              </button>
              <button
                type="button"
                className="btn btn-primary"
                tabIndex={0}
                autoFocus
                onClick={async () => {
                  playSound("nav");
                  const active = await checkConnectivity();
                  if (active) {
                    setOfflineAlertOpen(null);
                    focusRef.current.popFocus();
                    showNotif("Internet Restored", "Online connection successfully established.");
                    playSound("notification");
                  } else {
                    showNotif("Still Offline", "No internet reachability detected yet. Check your network.", "error");
                    playSound("error");
                  }
                }}
              >
                🔄 Retry Connection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Steam Profile Sync Modal */}
      {showProfileSyncModal && (
        <div id="profile-sync-modal" className="show" onClick={() => { setShowProfileSyncModal(false); focusRef.current.popFocus(); }}>
          <div className="install-modal-box" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ font: "700 20px 'Space Grotesk', sans-serif" }}>Connect Steam Account</h3>
            <p style={{ fontSize: 13, color: "var(--text-dim)" }}>Enter your Steam custom vanity URL or 64-bit Steam ID to sync your Steam persona, avatar, and owned games representation:</p>
            <input
              className="tag-input"
              style={{ padding: "10px 14px", fontSize: 14 }}
              placeholder="e.g. gaben or 76561197960287930"
              value={steamInputId}
              onChange={(e) => setSteamInputId(e.target.value)}
              onClick={() => {
                setVkTarget({
                  title: "Enter Steam ID or Custom URL",
                  value: steamInputId,
                  placeholder: "e.g. gaben",
                  onChange: (val) => setSteamInputId(val),
                  onSubmit: (val) => {
                    const finalVal = val !== undefined ? val : steamInputId;
                    setSteamInputId(finalVal);
                    if (finalVal.trim()) {
                      handleSteamProfileSync();
                    }
                  },
                });
              }}
              tabIndex={0}
              autoFocus
            />
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => { setShowProfileSyncModal(false); focusRef.current.popFocus(); }}
                tabIndex={0}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={syncingSteamProfile || !steamInputId.trim()}
                onClick={handleSteamProfileSync}
                tabIndex={0}
              >
                {syncingSteamProfile ? "Syncing..." : "Sync Profile"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Actions Modal */}
      {actionGame && (
        <div id="game-actions" className="show" onClick={() => { setActionGame(null); focusRef.current.popFocus(); }}>
          <div className="game-action-box" onClick={(e) => e.stopPropagation()}>
            <div className="game-action-header">
              <div className="game-action-art" style={{ backgroundImage: actionGame.logo_path || actionGame.cover_path ? `url(${coverUrl(actionGame.logo_path || actionGame.cover_path)})` : undefined }} />
              <div className="game-action-header-info">
                <div className="hero-eyebrow">GAME SELECTED</div>
                <h2>{actionGame.name}</h2>
                <div className="game-action-meta">{fmtTime(actionGame.total_playtime)} played · {actionGame.launch_count} launches</div>
                <div className={`save-status ${saveStatus?.source_path ? "detected" : "not-detected"}`}>
                  {saveStatus?.source_path ? `Save folder detected${saveStatus.has_save_files ? "" : " (empty)"}` : "Save folder not detected"}
                </div>
                {saveStatus?.source_path && <div className="save-status-path" title={saveStatus.source_path}>{saveStatus.source_path}</div>}
                <div className="game-action-primary-btns">
                  <button className="btn btn-primary" autoFocus onClick={() => startGame(actionGame, false)}>▶ Launch game</button>
                  <button className="btn btn-ghost" onClick={() => startGame(actionGame, true)}>🔒 Run as administrator</button>
                </div>
              </div>
            </div>

            <div className="game-action-body-grid">
              <div className="game-action-tags-box">
                <div className="game-action-tags-header">
                  <span className="game-action-tags-title">🏷 Tags</span>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: "5px 10px", fontSize: 11 }}
                    disabled={fetchingTags}
                    onClick={() => fetchTagsForGame(actionGame)}
                  >
                    {fetchingTags ? "Fetching..." : "🏷 Auto-Fetch"}
                  </button>
                </div>

                <div className="tag-chips-wrap">
                  {parseTags(actionGame.tags).length === 0 && (
                    <span style={{ color: "var(--text-faint)", fontSize: 11 }}>No tags assigned yet. Add below or auto-fetch.</span>
                  )}
                  {parseTags(actionGame.tags).map((tag) => (
                    <span key={tag} className="tag-chip">
                      {tag}
                      <button
                        type="button"
                        className="tag-remove-btn"
                        title={`Remove ${tag}`}
                        onClick={() => removeTagFromGame(actionGame, tag)}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>

                <div className="add-tag-row">
                  <input
                    className="tag-input"
                    placeholder="Add tag (e.g. RPG)..."
                    value={newCustomTag}
                    onChange={(e) => setNewCustomTag(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCustomTagToGame(actionGame, newCustomTag);
                      }
                    }}
                    onClick={() => {
                      if (controllerConnected) {
                        setVkTarget({
                          title: "Add Custom Tag",
                          value: newCustomTag,
                          placeholder: "Type tag name...",
                          onChange: (val) => setNewCustomTag(val),
                        });
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-ghost tag-add-btn"
                    disabled={!newCustomTag.trim()}
                    onClick={() => addCustomTagToGame(actionGame, newCustomTag)}
                  >
                    + Add
                  </button>
                </div>
              </div>

              <div className="game-action-tools-box">
                <div className="tools-row">
                  <label className="priority-control">
                    Priority
                    <select value={actionGame.priority || "normal"} onChange={(e) => setGamePriority(actionGame, e.target.value as Game["priority"])}>
                      <option value="normal">Normal</option>
                      <option value="above_normal">Above normal</option>
                      <option value="high">High</option>
                    </select>
                  </label>
                  <label className="priority-control">
                    Backup
                    <select value={actionGame.backup_mode || "default"} onChange={(e) => setGameBackupMode(actionGame, e.target.value as "default" | "override" | "session")}>
                      <option value="default">Default (Launcher setting)</option>
                      <option value="override">Override Save</option>
                      <option value="session">Session Snapshots</option>
                    </select>
                  </label>
                  <button className="btn btn-ghost" style={{ padding: "6px 10px", fontSize: 11 }} onClick={() => { toggleFavorite(actionGame); setActionGame(null); focusRef.current.popFocus(); }}>
                    {actionGame.favorite ? "★" : "☆"}
                  </button>
                </div>
                <div className="tools-grid-btns">
                  <button className="btn btn-ghost" onClick={() => backupGame(actionGame)}>💾 Back up saves</button>
                  <button className="btn btn-ghost" onClick={() => restoreGame(actionGame)}>↺ Restore backup</button>
                  <button className="btn btn-ghost" onClick={() => { setArtworkGame(actionGame); setActionGame(null); }}>🖼 View Artwork</button>
                  <button className="btn btn-ghost" onClick={() => { startEditingGame(actionGame); setActionGame(null); }}>✎ Edit Game</button>
                </div>
                <button
                  className="btn btn-ghost"
                  style={{ width: "100%", justifyContent: "center", fontSize: 11, padding: "8px 12px" }}
                  disabled={fetchingArtwork}
                  onClick={() => fetchOnlineArtworkForGame(actionGame)}
                >
                  🌐 Fetch Online Cover & Wallpaper
                </button>
              </div>
            </div>

            <div className="game-action-footer">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setActionGame(null);
                  focusRef.current.popFocus();
                }}
                tabIndex={0}
              >
                ✕ Close
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  const g = actionGame;
                  setActionGame(null);
                  startEditingGame(g);
                }}
                tabIndex={0}
              >
                ⚙ Edit Details
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  const g = actionGame;
                  setActionGame(null);
                  deleteGame(g);
                }}
                tabIndex={0}
              >
                🗑 Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Game Modal */}
      {editingGame && (
        <div id="edit-modal" className="show" onClick={() => { setEditingGame(null); focusRef.current.popFocus(); }}>
          <form className="editbox" onSubmit={(e) => { e.preventDefault(); saveGameDetails(); }} onClick={(e) => e.stopPropagation()}>
            <div className="editbox-header">
              <h3>Edit Game</h3>
              <button type="button" className="btn btn-ghost" style={{ fontSize: 11, padding: "6px 12px" }} disabled={fetchingArtwork} onClick={() => fetchOnlineArtworkForGame(editingGame)}>🌐 Fetch Artwork</button>
            </div>
            <div className="editbox-grid">
              <div className="edit-col">
                <label>
                  Game name
                  <input value={editName} onChange={(e) => setEditName(e.target.value)} onClick={() => { if (controllerConnected) setVkTarget({ title: "Edit Game Name", value: editName, onChange: setEditName, placeholder: "Game title..." }); }} autoFocus required />
                </label>
                <label>
                  Executable
                  <div className="browse-row"><input value={editExePath} readOnly required /><button type="button" className="btn btn-ghost" onClick={async () => { const picked = await open({ title: "Select game executable", filters: [{ name: "Executable", extensions: ["exe"] }], multiple: false }); if (picked && !Array.isArray(picked)) setEditExePath(picked); }}>Browse</button></div>
                </label>
                <label>
                  Working directory
                  <input value={editWorkingDirectory} onChange={(e) => setEditWorkingDirectory(e.target.value)} onClick={() => { if (controllerConnected) setVkTarget({ title: "Working Directory", value: editWorkingDirectory, onChange: setEditWorkingDirectory, placeholder: "Working dir..." }); }} placeholder="Defaults to executable folder" />
                </label>
                <label>
                  Launch arguments
                  <input value={editArguments} onChange={(e) => setEditArguments(e.target.value)} onClick={() => { if (controllerConnected) setVkTarget({ title: "Launch Arguments", value: editArguments, onChange: setEditArguments, placeholder: "Launch arguments..." }); }} placeholder="Optional arguments" />
                </label>
                <label>
                  Launch priority
                  <select value={editPriority} onChange={(e) => setEditPriority(e.target.value as Game["priority"])}>
                    <option value="normal">Normal</option>
                    <option value="above_normal">Above normal</option>
                    <option value="high">High</option>
                  </select>
                </label>
              </div>

              <div className="edit-col">
                <label>
                  Tags (comma separated)
                  <input
                    value={editTags}
                    onChange={(e) => setEditTags(e.target.value)}
                    onClick={() => {
                      if (controllerConnected)
                        setVkTarget({
                          title: "Edit Tags",
                          value: editTags,
                          onChange: setEditTags,
                          placeholder: "Action, RPG, Singleplayer...",
                        });
                    }}
                    placeholder="Action, RPG, Singleplayer..."
                  />
                </label>
                <label>
                  Backup mode
                  <select value={editBackupMode} onChange={(e) => setEditBackupMode(e.target.value as "default" | "override" | "session")}>
                    <option value="default">Default (Follows launcher setting)</option>
                    <option value="override">Override save (Clean)</option>
                    <option value="session">Timestamped session snapshots</option>
                  </select>
                </label>
                <label>Save folder<div className="browse-row"><input value={editSaveSource} onChange={(e) => setEditSaveSource(e.target.value)} onClick={() => { if (controllerConnected) setVkTarget({ title: "Save Folder", value: editSaveSource, onChange: setEditSaveSource, placeholder: "Save folder path..." }); }} placeholder="Auto-detect or choose manually" /><button type="button" className="btn btn-ghost" onClick={() => chooseGameFolder(setEditSaveSource, "Choose game save folder")}>Browse</button></div></label>
                <label>Backup location<div className="browse-row"><input value={editBackupPath} onChange={(e) => setEditBackupPath(e.target.value)} onClick={() => { if (controllerConnected) setVkTarget({ title: "Backup Location", value: editBackupPath, onChange: setEditBackupPath, placeholder: "Backup location..." }); }} placeholder="Default: GameFun app data" /><button type="button" className="btn btn-ghost" onClick={() => chooseGameFolder(setEditBackupPath, "Choose save backup folder")}>Browse</button></div></label>
                {(["cover", "wallpaper", "logo"] as const).map((field) => <label key={field}>{field === "cover" ? "Cover Image" : field === "wallpaper" ? "Wallpaper Image" : "Logo Image"}<div className="browse-row"><input value={field === "cover" ? editCoverPath : field === "wallpaper" ? editWallpaperPath : editLogoPath} readOnly placeholder="Optional artwork" /><button type="button" className="btn btn-ghost" onClick={async () => { const picked = await open({ title: `Select ${field}`, filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp"] }], multiple: false }); if (!picked || Array.isArray(picked)) return; if (field === "cover") setEditCoverPath(picked); if (field === "wallpaper") setEditWallpaperPath(picked); if (field === "logo") setEditLogoPath(picked); }}>Select</button></div></label>)}
              </div>
            </div>
            <div className="confirmrow">
              <button type="button" className="btn btn-ghost" onClick={() => { setEditingGame(null); focusRef.current.popFocus(); }}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save Changes</button>
            </div>
          </form>
        </div>
      )}

      {/* Add Game Modal */}
      {addOpen && (
        <div id="edit-modal" className="show" onClick={() => { setAddOpen(false); focusRef.current.popFocus(); }}>
          <form className="editbox addbox" onSubmit={(e) => { e.preventDefault(); saveNewGame(); }} onClick={(e) => e.stopPropagation()}>
            <div className="editbox-header">
              <h3>Add Game</h3>
            </div>
            <div className="editbox-grid">
              <div className="edit-col">
                <label>Game name<input value={gameDraft.name} onChange={(e) => setGameDraft({ ...gameDraft, name: e.target.value })} required autoFocus /></label>
                <label>Executable<div className="browse-row"><input value={gameDraft.exe_path} readOnly placeholder="Choose an .exe file" required /><button type="button" className="btn btn-ghost" onClick={() => pickDraftFile("exe_path")}>Browse</button></div></label>
                <label>Working directory<input value={gameDraft.working_directory} onChange={(e) => setGameDraft({ ...gameDraft, working_directory: e.target.value })} placeholder="Defaults to executable folder" /></label>
                <label>Launch arguments<input value={gameDraft.launch_arguments} onChange={(e) => setGameDraft({ ...gameDraft, launch_arguments: e.target.value })} placeholder='Example: -game "My Custom Save"' /></label>
                <label>
                  Launch priority
                  <select value={gameDraft.priority} onChange={(e) => setGameDraft({ ...gameDraft, priority: e.target.value as Game["priority"] })}>
                    <option value="normal">Normal</option>
                    <option value="above_normal">Above normal</option>
                    <option value="high">High</option>
                  </select>
                </label>
              </div>

              <div className="edit-col">
                <label>Tags (comma separated)<input value={gameDraft.tags} onChange={(e) => setGameDraft({ ...gameDraft, tags: e.target.value })} placeholder="Action, RPG, Singleplayer..." /></label>
                <label>
                  Backup mode
                  <select value={gameDraft.backup_mode} onChange={(e) => setGameDraft({ ...gameDraft, backup_mode: e.target.value as "default" | "override" | "session" })}>
                    <option value="default">Default (Follows launcher setting)</option>
                    <option value="override">Override save (Clean)</option>
                    <option value="session">Timestamped session snapshots</option>
                  </select>
                </label>
                <label>Save folder<div className="browse-row"><input value={gameDraft.save_source_path} onChange={(e) => setGameDraft({ ...gameDraft, save_source_path: e.target.value })} placeholder="Auto-detect or choose manually" /><button type="button" className="btn btn-ghost" onClick={() => chooseGameFolder((value) => setGameDraft({ ...gameDraft, save_source_path: value }), "Choose game save folder")}>Browse</button></div></label>
                <label>Backup location<div className="browse-row"><input value={gameDraft.backup_path} onChange={(e) => setGameDraft({ ...gameDraft, backup_path: e.target.value })} placeholder="Default: GameFun app data" /><button type="button" className="btn btn-ghost" onClick={() => chooseGameFolder((value) => setGameDraft({ ...gameDraft, backup_path: value }), "Choose save backup folder")}>Browse</button></div></label>
                {(["cover_path", "wallpaper_path", "logo_path"] as const).map((field) => <label key={field}>{field === "cover_path" ? "Cover Image" : field === "wallpaper_path" ? "Wallpaper Image" : "Logo Image"}<div className="browse-row"><input value={gameDraft[field]} readOnly placeholder="Optional artwork" /><button type="button" className="btn btn-ghost" onClick={() => pickDraftFile(field)}>Select</button></div></label>)}
              </div>
            </div>
            <div className="confirmrow">
              <button type="button" className="btn btn-ghost" onClick={() => { setAddOpen(false); focusRef.current.popFocus(); }}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={!gameDraft.exe_path}>Add Game</button>
            </div>
          </form>
        </div>
      )}

      {/* History Stats Modal */}
      {detailHistGame && detailHistGameStats && (
        <div className="hist-modal-backdrop show" onClick={() => { setDetailHistGame(null); focusRef.current.popFocus(); }}>
          <div className="hist-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="hist-modal-header">
              <div
                className="hist-modal-thumb"
                style={{ backgroundImage: detailHistGame.cover_path ? `url(${coverUrl(detailHistGame.cover_path)})` : undefined }}
              />
              <div className="hist-modal-title-area">
                <span className="hist-modal-tag">GAME LIFETIME STATISTICS</span>
                <h3 className="hist-modal-gamename">{detailHistGame.name}</h3>
                <span className="hist-modal-meta">
                  {detailHistGameStats.sessionCount} total sessions recorded
                </span>
              </div>
              <button
                className="hist-modal-close"
                onClick={() => { setDetailHistGame(null); focusRef.current.popFocus(); }}
                tabIndex={0}
                title="Close (B / Esc)"
              >
                ✕
              </button>
            </div>

            <div className="hist-matrix-grid">
              <div className="hist-matrix-cell">
                <span className="hist-matrix-lbl">TOTAL PLAYTIME</span>
                <strong className="hist-matrix-val accent-text">{detailHistGameStats.totalPlaytime}</strong>
              </div>
              <div className="hist-matrix-cell">
                <span className="hist-matrix-lbl">TOTAL SESSIONS</span>
                <strong className="hist-matrix-val">{detailHistGameStats.sessionCount}</strong>
              </div>
              <div className="hist-matrix-cell">
                <span className="hist-matrix-lbl">AVERAGE SESSION</span>
                <strong className="hist-matrix-val">{detailHistGameStats.avgDuration}</strong>
              </div>
              <div className="hist-matrix-cell">
                <span className="hist-matrix-lbl">LONGEST SESSION</span>
                <strong className="hist-matrix-val">{detailHistGameStats.longestDuration}</strong>
              </div>
              <div className="hist-matrix-cell">
                <span className="hist-matrix-lbl">TODAY</span>
                <strong className="hist-matrix-val">{detailHistGameStats.todayPlaytime}</strong>
              </div>
              <div className="hist-matrix-cell">
                <span className="hist-matrix-lbl">THIS WEEK</span>
                <strong className="hist-matrix-val">{detailHistGameStats.weekPlaytime}</strong>
              </div>
              <div className="hist-matrix-cell">
                <span className="hist-matrix-lbl">FIRST PLAYED</span>
                <strong className="hist-matrix-val-sm">{detailHistGameStats.firstPlayed}</strong>
              </div>
              <div className="hist-matrix-cell">
                <span className="hist-matrix-lbl">LAST PLAYED</span>
                <strong className="hist-matrix-val-sm">{detailHistGameStats.lastPlayed}</strong>
              </div>
            </div>

            <div className="hist-modal-history-section">
              <h4 className="hist-modal-subheading">All Sessions History</h4>
              <div className="hist-modal-sessions-scroll">
                {detailHistGameStats.sessions.length === 0 ? (
                  <div className="hist-empty-sub">No session history stored for this game.</div>
                ) : (
                  detailHistGameStats.sessions.map((sess) => (
                    <div key={sess.id} className="hist-modal-session-row" tabIndex={0}>
                      <div className="hist-modal-session-date">
                        <strong>
                          {sess.startDate.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
                        </strong>
                        <span>
                          {formatExactTime(sess.startDate)} → {formatExactTime(sess.endDate)}
                        </span>
                      </div>
                      <span className="hist-modal-session-dur">{sess.formattedDuration}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="hist-modal-footer">
              <button
                className="btn btn-ghost"
                onClick={() => { setDetailHistGame(null); focusRef.current.popFocus(); }}
                tabIndex={0}
              >
                Close
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  const target = detailHistGame;
                  setDetailHistGame(null);
                  focusRef.current.popFocus();
                  launchGame(target);
                }}
                tabIndex={0}
              >
                Launch Game
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear History Confirmation */}
      {showClearHistConfirm && (
        <div className="hist-modal-backdrop show" onClick={() => { setShowClearHistConfirm(false); focusRef.current.popFocus(); }}>
          <div className="hist-confirm-box" onClick={(e) => e.stopPropagation()}>
            <div className="hist-confirm-icon">⚠️</div>
            <h3>CLEAR GAMING HISTORY?</h3>
            <p>This will permanently remove all recorded play sessions and history logs. Your library games and overall game saves will not be affected.</p>
            <div className="hist-confirm-actions">
              <button
                className="btn btn-ghost"
                onClick={() => { setShowClearHistConfirm(false); focusRef.current.popFocus(); }}
                tabIndex={0}
              >
                Cancel
              </button>
              <button
                className="btn btn-danger"
                onClick={handleClearHistory}
                tabIndex={0}
              >
                Confirm Clear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Virtual Keyboard */}
      {vkTarget && (
        <VirtualKeyboard
          title={vkTarget.title}
          value={vkTarget.value}
          onChange={vkTarget.onChange}
          onClose={() => { setVkTarget(null); focusRef.current.popFocus(); }}
          promptStyle={controllerSettings.promptStyle}
          placeholder={vkTarget.placeholder || "Type text..."}
        />
      )}

      {/* Tags Modal */}
      {showMoreTagsModal && (
        <div id="tags-modal" className="show" onClick={() => { setShowMoreTagsModal(false); focusRef.current.popFocus(); }}>
          <div className="tags-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="tags-modal-head">
              <h3>All Library Tags ({allLibraryTags.length})</h3>
              <button type="button" className="btn btn-ghost" style={{ padding: "6px 12px", fontSize: 12 }} onClick={() => { setShowMoreTagsModal(false); focusRef.current.popFocus(); }}>✕ Close</button>
            </div>
            <div className="tags-modal-grid">
              <button
                type="button"
                className={`tag-pill ${selectedTag === null ? "active" : ""}`}
                tabIndex={0}
                onClick={() => { setSelectedTag(null); setShowMoreTagsModal(false); focusRef.current.popFocus(); playSound("nav"); }}
              >
                All Tags
              </button>
              {allLibraryTags.map((tag) => {
                const count = games.filter((g) => parseTags(g.tags).includes(tag)).length;
                const isActive = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    className={`tag-pill ${isActive ? "active" : ""}`}
                    tabIndex={0}
                    onClick={() => {
                      setSelectedTag(isActive ? null : tag);
                      setShowMoreTagsModal(false);
                      focusRef.current.popFocus();
                      playSound("nav");
                    }}
                  >
                    {tag} <span className="tag-pill-count">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Artwork Viewer */}
      {artworkGame && (
        <ArtworkViewer
          imageSrc={coverUrl(artworkGame.wallpaper_path || artworkGame.cover_path) || ""}
          title={artworkGame.name}
          onClose={() => { setArtworkGame(null); focusRef.current.popFocus(); }}
          promptStyle={controllerSettings.promptStyle}
          controllerManager={controllerRef.current}
        />
      )}

      {/* Startup Screen */}
      {startup && (
        <div id="startup" className="show">
          <div className="startup-mark">G</div>
          <div className="startup-name">GAMEFUN</div>
          <div className="startup-line" />
        </div>
      )}

      {/* Notification Toast */}
      {notif && (
        <div id="notif" className="show">
          <div className="t">{notif.t}</div>
          <div className="d">{notif.d}</div>
        </div>
      )}

      {/* Game Launching Fullscreen Overlay */}
      {launching && (
        <div id="launchov" className="show">
          <div className="lv-bg" style={{ backgroundImage: launching.cover_path ? `url(${coverUrl(launching.cover_path)})` : undefined }} />
          {launching.logo_path && <img className="lv-logo" src={coverUrl(launching.logo_path)} alt="" />}
          <div className="lv-title">{launching.name}</div>
          <div className="lv-sub">LAUNCHING…</div>
          <div className="lv-bar"><i /></div>
        </div>
      )}
    </div>
  );
}
