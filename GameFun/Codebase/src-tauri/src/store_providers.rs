use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::Command;

#[cfg(windows)]
use std::os::windows::ffi::OsStrExt;
#[cfg(windows)]
use windows::core::{PCWSTR, HSTRING, w};
#[cfg(windows)]
use windows::Win32::UI::Shell::ShellExecuteW;
#[cfg(windows)]
use windows::Win32::UI::WindowsAndMessaging::SW_SHOW;
#[cfg(windows)]
use windows::Win32::System::Registry::{
    HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, RegOpenKeyExW, RegQueryValueExW, RegCloseKey, KEY_READ, REG_SZ, REG_VALUE_TYPE,
};

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct StoreProviderInfo {
    pub id: String,
    pub name: String,
    pub display_name: String,
    pub logo: String,
    pub installed: bool,
    pub enabled: bool,
    pub supports_library_scan: bool,
    pub supports_game_launch: bool,
    pub supports_game_details: bool,
    pub supports_online_search: bool,
    pub supports_price: bool,
    pub supports_profile: bool,
    pub supports_big_screen: bool,
    pub supports_deep_links: bool,
    #[serde(default)]
    pub supports_game_pass: bool,
    #[serde(default)]
    pub supports_user_library: bool,
    #[serde(default)]
    pub supports_ownership: bool,
    pub executable_path: Option<String>,
    pub launch_uri: Option<String>,
    pub big_screen_uri: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[allow(dead_code)]
pub struct ScannedGame {
    pub name: String,
    pub canonical_game_id: String,
    pub store_id: String,
    pub store_game_id: String,
    pub exe_path: String,
    pub working_directory: Option<String>,
    pub cover_path: Option<String>,
    pub wallpaper_path: Option<String>,
    pub install_status: String, // "installed", "owned", "available"
    pub category: String,
    pub tags: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct OnlineStorePrice {
    pub store_id: String,
    pub store_name: String,
    pub formatted_price: String,
    pub initial_price: Option<String>,
    pub discount_percent: i32,
    pub is_free: bool,
    pub store_url: String,
    pub direct_link: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct OnlineSearchResultItem {
    pub id: u32,
    pub store_game_id: String,
    pub name: String,
    pub canonical_game_id: String,
    pub store_id: String,
    pub store_name: String,
    pub cover_image: String,
    pub header_image: String,
    pub background_image: Option<String>,
    pub release_year: Option<String>,
    pub price: Option<OnlineStorePrice>,
    pub is_installed: bool,
    pub is_in_library: bool,
    pub local_game_id: Option<i64>,
    pub is_dlc: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct StoreScanResult {
    pub store_id: String,
    pub store_name: String,
    pub detected: bool,
    pub games_count: usize,
    pub new_games_count: usize,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ScanLaunchersReport {
    pub total_launchers_detected: usize,
    pub total_games_found: usize,
    pub total_new_games: usize,
    pub store_results: Vec<StoreScanResult>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct OnlineMovie {
    pub id: u32,
    pub name: String,
    pub thumbnail: String,
    pub mp4_url: Option<String>,
    pub webm_url: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct OnlineGameDetails {
    pub store_id: String,
    pub store_name: String,
    pub store_game_id: String,
    pub canonical_game_id: String,
    pub name: String,
    pub developer: String,
    pub publisher: String,
    pub release_date: String,
    pub description: String,
    pub short_description: String,
    pub genres: Vec<String>,
    pub categories: Vec<String>,
    pub header_image: String,
    pub background_image: String,
    pub screenshots: Vec<String>,
    pub movies: Vec<OnlineMovie>,
    pub prices: Vec<OnlineStorePrice>,
    pub is_installed: bool,
    pub is_in_library: bool,
    pub local_game_id: Option<i64>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct SteamProfileData {
    pub steam_id: String,
    pub persona_name: String,
    pub avatar_url: String,
    pub profile_url: String,
    pub real_name: Option<String>,
    pub state_message: Option<String>,
    pub total_games_count: Option<u32>,
    pub is_private: bool,
    pub total_steam_playtime_minutes: Option<i64>,
}

/// Normalizes any game title into a URL-friendly canonical ID for deduplication
pub fn to_canonical_game_id(name: &str) -> String {
    let mut clean = String::with_capacity(name.len());
    for c in name.chars() {
        if c.is_alphanumeric() {
            clean.push(c.to_ascii_lowercase());
        } else if c == ' ' || c == '-' || c == '_' || c == ':' || c == '.' {
            if !clean.ends_with('-') && !clean.is_empty() {
                clean.push('-');
            }
        }
    }
    let trimmed = clean.trim_matches('-').to_string();
    if trimmed.is_empty() {
        "unknown-game".to_string()
    } else {
        trimmed
    }
}

#[cfg(windows)]
fn query_registry_string(hkey_root: windows::Win32::System::Registry::HKEY, subkey: &str, value_name: &str) -> Option<String> {
    unsafe {
        let mut hkey = Default::default();
        let subkey_wide: Vec<u16> = std::ffi::OsStr::new(subkey).encode_wide().chain(std::iter::once(0)).collect();
        if RegOpenKeyExW(hkey_root, PCWSTR(subkey_wide.as_ptr()), 0, KEY_READ, &mut hkey).is_ok() {
            let val_wide: Vec<u16> = std::ffi::OsStr::new(value_name).encode_wide().chain(std::iter::once(0)).collect();
            let mut buf = [0u16; 512];
            let mut value_type = REG_VALUE_TYPE(0);
            let mut size = (buf.len() * 2) as u32;

            let res = RegQueryValueExW(
                hkey,
                PCWSTR(val_wide.as_ptr()),
                None,
                Some(&mut value_type),
                Some(buf.as_mut_ptr() as *mut u8),
                Some(&mut size),
            );
            let _ = RegCloseKey(hkey);

            if res.is_ok() && value_type == REG_SZ {
                let len = (size as usize / 2).saturating_sub(1);
                let path_str = String::from_utf16_lossy(&buf[..len]);
                let trimmed = path_str.trim();
                if !trimmed.is_empty() {
                    return Some(trimmed.to_string());
                }
            }
        }
    }
    None
}

// -------------------------------------------------------------
// 1. Steam Provider
// -------------------------------------------------------------
pub fn detect_steam() -> StoreProviderInfo {
    let mut installed = false;
    let mut exe_path = None;

    #[cfg(windows)]
    {
        if let Some(path_str) = query_registry_string(HKEY_CURRENT_USER, "Software\\Valve\\Steam", "SteamPath") {
            let p = PathBuf::from(&path_str).join("steam.exe");
            if p.exists() {
                installed = true;
                exe_path = Some(p.to_string_lossy().to_string());
            }
        }
        if !installed {
            if let Some(exe_str) = query_registry_string(HKEY_CURRENT_USER, "Software\\Valve\\Steam", "SteamExe") {
                let p = PathBuf::from(&exe_str);
                if p.exists() {
                    installed = true;
                    exe_path = Some(p.to_string_lossy().to_string());
                }
            }
        }
    }

    if !installed {
        for variable in ["PROGRAMFILES(X86)", "PROGRAMFILES"] {
            if let Ok(value) = std::env::var(variable) {
                let p = PathBuf::from(value).join("Steam").join("steam.exe");
                if p.exists() {
                    installed = true;
                    exe_path = Some(p.to_string_lossy().to_string());
                    break;
                }
            }
        }
    }

    StoreProviderInfo {
        id: "steam".to_string(),
        name: "Steam".to_string(),
        display_name: "Steam".to_string(),
        logo: "steam".to_string(),
        installed,
        enabled: true,
        supports_library_scan: true,
        supports_game_launch: true,
        supports_game_details: true,
        supports_online_search: true,
        supports_price: true,
        supports_profile: true,
        supports_big_screen: true,
        supports_deep_links: true,
        supports_game_pass: false,
        supports_user_library: true,
        supports_ownership: true,
        executable_path: exe_path,
        launch_uri: Some("steam://open/main".to_string()),
        big_screen_uri: Some("steam://open/bigpicture".to_string()),
    }
}

// -------------------------------------------------------------
// 2. Epic Games Provider
// -------------------------------------------------------------
pub fn detect_epic() -> StoreProviderInfo {
    let mut installed = false;
    let mut exe_path = None;

    let candidate_paths = [
        PathBuf::from("C:\\Program Files (x86)\\Epic Games\\Launcher\\Portal\\Binaries\\Win64\\EpicGamesLauncher.exe"),
        PathBuf::from("C:\\Program Files\\Epic Games\\Launcher\\Portal\\Binaries\\Win64\\EpicGamesLauncher.exe"),
    ];

    for p in &candidate_paths {
        if p.exists() {
            installed = true;
            exe_path = Some(p.to_string_lossy().to_string());
            break;
        }
    }

    #[cfg(windows)]
    if !installed {
        if let Some(path_str) = query_registry_string(HKEY_LOCAL_MACHINE, "SOFTWARE\\EpicGames\\Launcher", "AppDataPath") {
            let p = PathBuf::from(path_str);
            if p.exists() {
                installed = true;
            }
        }
        if !installed {
            if PathBuf::from("C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests").exists() {
                installed = true;
            }
        }
    }

    StoreProviderInfo {
        id: "epic".to_string(),
        name: "Epic Games".to_string(),
        display_name: "Epic Games".to_string(),
        logo: "epic".to_string(),
        installed,
        enabled: true,
        supports_library_scan: true,
        supports_game_launch: true,
        supports_game_details: true,
        supports_online_search: true,
        supports_price: true,
        supports_profile: false,
        supports_big_screen: false,
        supports_deep_links: true,
        supports_game_pass: false,
        supports_user_library: false,
        supports_ownership: false,
        executable_path: exe_path,
        launch_uri: Some("com.epicgames.launcher://".to_string()),
        big_screen_uri: None,
    }
}

// -------------------------------------------------------------
// 3. GOG Galaxy Provider
// -------------------------------------------------------------
pub fn detect_gog() -> StoreProviderInfo {
    let mut installed = false;
    let mut exe_path = None;

    let candidate_paths = [
        PathBuf::from("C:\\Program Files (x86)\\GOG Galaxy\\GalaxyClient.exe"),
        PathBuf::from("C:\\Program Files\\GOG Galaxy\\GalaxyClient.exe"),
    ];

    for p in &candidate_paths {
        if p.exists() {
            installed = true;
            exe_path = Some(p.to_string_lossy().to_string());
            break;
        }
    }

    #[cfg(windows)]
    if !installed {
        if let Some(path_str) = query_registry_string(HKEY_LOCAL_MACHINE, "SOFTWARE\\GOG.com\\GalaxyClient\\paths", "client") {
            let p = PathBuf::from(&path_str).join("GalaxyClient.exe");
            if p.exists() {
                installed = true;
                exe_path = Some(p.to_string_lossy().to_string());
            }
        }
    }

    StoreProviderInfo {
        id: "gog".to_string(),
        name: "GOG Galaxy".to_string(),
        display_name: "GOG Galaxy".to_string(),
        logo: "gog".to_string(),
        installed,
        enabled: true,
        supports_library_scan: true,
        supports_game_launch: true,
        supports_game_details: true,
        supports_online_search: true,
        supports_price: true,
        supports_profile: false,
        supports_big_screen: false,
        supports_deep_links: true,
        supports_game_pass: false,
        supports_user_library: false,
        supports_ownership: false,
        executable_path: exe_path,
        launch_uri: Some("goggalaxy://".to_string()),
        big_screen_uri: None,
    }
}

// -------------------------------------------------------------
// 4. EA App Provider
// -------------------------------------------------------------
pub fn detect_ea() -> StoreProviderInfo {
    let mut installed = false;
    let mut exe_path = None;

    let candidate_paths = [
        PathBuf::from("C:\\Program Files\\Electronic Arts\\EA Desktop\\EA Desktop\\EADesktop.exe"),
        PathBuf::from("C:\\Program Files (x86)\\Electronic Arts\\EA Desktop\\EA Desktop\\EADesktop.exe"),
        PathBuf::from("C:\\Program Files (x86)\\Origin\\Origin.exe"),
    ];

    for p in &candidate_paths {
        if p.exists() {
            installed = true;
            exe_path = Some(p.to_string_lossy().to_string());
            break;
        }
    }

    #[cfg(windows)]
    if !installed {
        if let Some(path_str) = query_registry_string(HKEY_LOCAL_MACHINE, "SOFTWARE\\Electronic Arts\\EA Desktop", "ClientPath") {
            let p = PathBuf::from(path_str);
            if p.exists() {
                installed = true;
                exe_path = Some(p.to_string_lossy().to_string());
            }
        }
    }

    StoreProviderInfo {
        id: "ea".to_string(),
        name: "EA App".to_string(),
        display_name: "EA App".to_string(),
        logo: "ea".to_string(),
        installed,
        enabled: true,
        supports_library_scan: false,
        supports_game_launch: true,
        supports_game_details: false,
        supports_online_search: false,
        supports_price: false,
        supports_profile: false,
        supports_big_screen: false,
        supports_deep_links: true,
        supports_game_pass: false,
        supports_user_library: false,
        supports_ownership: false,
        executable_path: exe_path,
        launch_uri: Some("origin2://".to_string()),
        big_screen_uri: None,
    }
}

// -------------------------------------------------------------
// 5. Ubisoft Connect Provider
// -------------------------------------------------------------
pub fn detect_ubisoft() -> StoreProviderInfo {
    let mut installed = false;
    let mut exe_path = None;

    let candidate_paths = [
        PathBuf::from("C:\\Program Files (x86)\\Ubisoft\\Ubisoft Game Launcher\\UbisoftConnect.exe"),
        PathBuf::from("C:\\Program Files\\Ubisoft\\Ubisoft Game Launcher\\UbisoftConnect.exe"),
    ];

    for p in &candidate_paths {
        if p.exists() {
            installed = true;
            exe_path = Some(p.to_string_lossy().to_string());
            break;
        }
    }

    #[cfg(windows)]
    if !installed {
        if let Some(path_str) = query_registry_string(HKEY_LOCAL_MACHINE, "SOFTWARE\\Ubisoft\\Launcher", "InstallDir") {
            let p = PathBuf::from(&path_str).join("UbisoftConnect.exe");
            if p.exists() {
                installed = true;
                exe_path = Some(p.to_string_lossy().to_string());
            }
        }
    }

    StoreProviderInfo {
        id: "ubisoft".to_string(),
        name: "Ubisoft Connect".to_string(),
        display_name: "Ubisoft Connect".to_string(),
        logo: "ubisoft".to_string(),
        installed,
        enabled: true,
        supports_library_scan: false,
        supports_game_launch: true,
        supports_game_details: false,
        supports_online_search: false,
        supports_price: false,
        supports_profile: false,
        supports_big_screen: false,
        supports_deep_links: true,
        supports_game_pass: false,
        supports_user_library: false,
        supports_ownership: false,
        executable_path: exe_path,
        launch_uri: Some("uplay://".to_string()),
        big_screen_uri: None,
    }
}

// -------------------------------------------------------------
// 6. Battle.net Provider
// -------------------------------------------------------------
pub fn detect_battlenet() -> StoreProviderInfo {
    let mut installed = false;
    let mut exe_path = None;

    let candidate_paths = [
        PathBuf::from("C:\\Program Files (x86)\\Battle.net\\Battle.net.exe"),
        PathBuf::from("C:\\Program Files\\Battle.net\\Battle.net.exe"),
    ];

    for p in &candidate_paths {
        if p.exists() {
            installed = true;
            exe_path = Some(p.to_string_lossy().to_string());
            break;
        }
    }

    #[cfg(windows)]
    if !installed {
        if let Some(path_str) = query_registry_string(HKEY_CURRENT_USER, "Software\\Blizzard Entertainment\\Battle.net\\Capabilities", "ApplicationIcon") {
            let p = PathBuf::from(path_str.trim_matches('"'));
            if p.exists() {
                installed = true;
                exe_path = Some(p.to_string_lossy().to_string());
            }
        }
    }

    StoreProviderInfo {
        id: "battlenet".to_string(),
        name: "Battle.net".to_string(),
        display_name: "Battle.net".to_string(),
        logo: "battlenet".to_string(),
        installed,
        enabled: true,
        supports_library_scan: false,
        supports_game_launch: true,
        supports_game_details: false,
        supports_online_search: false,
        supports_price: false,
        supports_profile: false,
        supports_big_screen: false,
        supports_deep_links: true,
        supports_game_pass: false,
        supports_user_library: false,
        supports_ownership: false,
        executable_path: exe_path,
        launch_uri: Some("battlenet://".to_string()),
        big_screen_uri: None,
    }
}

// -------------------------------------------------------------
// 7. Rockstar Games Launcher Provider
// -------------------------------------------------------------
pub fn detect_rockstar() -> StoreProviderInfo {
    let mut installed = false;
    let mut exe_path = None;

    let candidate_paths = [
        PathBuf::from("C:\\Program Files\\Rockstar Games\\Launcher\\Launcher.exe"),
        PathBuf::from("C:\\Program Files (x86)\\Rockstar Games\\Launcher\\Launcher.exe"),
    ];

    for p in &candidate_paths {
        if p.exists() {
            installed = true;
            exe_path = Some(p.to_string_lossy().to_string());
            break;
        }
    }

    #[cfg(windows)]
    if !installed {
        if let Some(path_str) = query_registry_string(HKEY_LOCAL_MACHINE, "SOFTWARE\\Rockstar Games\\Launcher", "InstallFolder") {
            let p = PathBuf::from(&path_str).join("Launcher.exe");
            if p.exists() {
                installed = true;
                exe_path = Some(p.to_string_lossy().to_string());
            }
        }
    }

    StoreProviderInfo {
        id: "rockstar".to_string(),
        name: "Rockstar Games".to_string(),
        display_name: "Rockstar Games".to_string(),
        logo: "rockstar".to_string(),
        installed,
        enabled: true,
        supports_library_scan: false,
        supports_game_launch: true,
        supports_game_details: false,
        supports_online_search: false,
        supports_price: false,
        supports_profile: false,
        supports_big_screen: false,
        supports_deep_links: false,
        supports_game_pass: false,
        supports_user_library: false,
        supports_ownership: false,
        executable_path: exe_path,
        launch_uri: None,
        big_screen_uri: None,
    }
}

// -------------------------------------------------------------
// 8. Xbox / Microsoft Gaming Ecosystem Provider
// -------------------------------------------------------------
pub fn detect_xbox() -> StoreProviderInfo {
    let installed = cfg!(windows); // Universal on Windows 10/11
    StoreProviderInfo {
        id: "xbox".to_string(),
        name: "Xbox".to_string(),
        display_name: "Xbox & PC Game Pass".to_string(),
        logo: "xbox".to_string(),
        installed,
        enabled: true,
        supports_library_scan: true,
        supports_game_launch: true,
        supports_game_details: true,
        supports_online_search: true,
        supports_price: true,
        supports_profile: false,
        supports_big_screen: false,
        supports_deep_links: true,
        supports_game_pass: true,
        supports_user_library: false,
        supports_ownership: false,
        executable_path: None,
        launch_uri: Some("xbox://".to_string()),
        big_screen_uri: None,
    }
}

/// Detects all supported PC game stores and launchers on the system
pub fn detect_all_store_providers() -> Vec<StoreProviderInfo> {
    vec![
        detect_steam(),
        detect_epic(),
        detect_gog(),
        detect_ea(),
        detect_ubisoft(),
        detect_battlenet(),
        detect_rockstar(),
        detect_xbox(),
    ]
}

/// Launches a store launcher application by ID
pub fn launch_store_by_id(store_id: &str, big_screen: bool) -> Result<(), String> {
    let providers = detect_all_store_providers();
    let provider = providers
        .into_iter()
        .find(|p| p.id.eq_ignore_ascii_case(store_id))
        .ok_or_else(|| format!("Store '{}' is not recognized.", store_id))?;

    if !provider.installed {
        return Err(format!("{} is not installed on this system.", provider.display_name));
    }

    if big_screen && provider.supports_big_screen {
        if let Some(ref uri) = provider.big_screen_uri {
            return launch_uri_or_path(uri, None);
        }
    }

    if let Some(ref exe) = provider.executable_path {
        if Path::new(exe).exists() {
            let mut cmd = Command::new(exe);
            if big_screen && store_id == "steam" {
                cmd.arg("-bigpicture");
            }
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
            }
            cmd.spawn().map_err(|e| e.to_string())?;
            return Ok(());
        }
    }

    if let Some(ref uri) = provider.launch_uri {
        return launch_uri_or_path(uri, None);
    }

    Err(format!("Could not launch {}", provider.display_name))
}

#[cfg(windows)]
fn launch_uri_or_path(target: &str, _args: Option<&str>) -> Result<(), String> {
    unsafe {
        let uri_hstring = HSTRING::from(target);
        let res = ShellExecuteW(
            None,
            w!("open"),
            &uri_hstring,
            None,
            None,
            SW_SHOW,
        );
        if (res.0 as usize) <= 32 {
            return Err(format!("Failed to open '{}' via Windows ShellExecute", target));
        }
    }
    Ok(())
}

#[cfg(not(windows))]
fn launch_uri_or_path(target: &str, _args: Option<&str>) -> Result<(), String> {
    Command::new("xdg-open").arg(target).spawn().map_err(|e| e.to_string())?;
    Ok(())
}
