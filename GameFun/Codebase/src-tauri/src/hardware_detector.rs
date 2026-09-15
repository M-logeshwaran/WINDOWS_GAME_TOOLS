use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use sysinfo::System;

#[cfg(windows)]
use windows::core::PCWSTR;
#[cfg(windows)]
use windows::Win32::System::Registry::{
    RegCloseKey, RegEnumKeyExW, RegOpenKeyExW, RegQueryValueExW, HKEY_LOCAL_MACHINE, KEY_READ,
    REG_DWORD, REG_QWORD, REG_SZ, REG_VALUE_TYPE,
};
#[cfg(windows)]
use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_CXSCREEN, SM_CYSCREEN};

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub enum GpuVendor {
    #[serde(rename = "nvidia")]
    Nvidia,
    #[serde(rename = "amd")]
    Amd,
    #[serde(rename = "intel")]
    Intel,
    #[serde(rename = "unknown")]
    Unknown,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct GpuInfo {
    pub name: String,
    pub vendor: GpuVendor,
    pub vendor_display: String,
    pub vram_mb: u64,
    pub vram_formatted: String,
    pub driver_version: Option<String>,
    pub is_primary: bool,
    pub control_panel_available: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct DisplayInfo {
    pub resolution_width: u32,
    pub resolution_height: u32,
    pub refresh_rate_hz: u32,
    pub formatted: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct HardwareInfo {
    pub primary_gpu: GpuInfo,
    pub secondary_gpu: Option<GpuInfo>,
    pub cpu_name: String,
    pub cpu_cores_physical: usize,
    pub cpu_cores_logical: usize,
    pub ram_total_gb: u64,
    pub ram_total_mb: u64,
    pub display: DisplayInfo,
    pub os_name: String,
    pub performance_tier: String, // "entry", "mid", "high", "enthusiast"
}

static CACHE: Mutex<Option<(HardwareInfo, Instant)>> = Mutex::new(None);

fn format_vram(mb: u64) -> String {
    if mb >= 1024 {
        let gb = (mb as f64) / 1024.0;
        if (gb.fract() - 0.0).abs() < 0.05 {
            format!("{:.0} GB VRAM", gb)
        } else {
            format!("{:.1} GB VRAM", gb)
        }
    } else if mb > 0 {
        format!("{} MB VRAM", mb)
    } else {
        "Shared System Memory".to_string()
    }
}

fn classify_vendor(name: &str, provider: &str) -> (GpuVendor, String) {
    let lower_name = name.to_lowercase();
    let lower_provider = provider.to_lowercase();

    if lower_name.contains("nvidia")
        || lower_name.contains("geforce")
        || lower_name.contains("rtx")
        || lower_name.contains("gtx")
        || lower_name.contains("quadro")
        || lower_provider.contains("nvidia")
    {
        (GpuVendor::Nvidia, "NVIDIA".to_string())
    } else if lower_name.contains("amd")
        || lower_name.contains("radeon")
        || lower_name.contains("rx ")
        || lower_provider.contains("advanced micro devices")
        || lower_provider.contains("amd")
    {
        (GpuVendor::Amd, "AMD Radeon".to_string())
    } else if lower_name.contains("intel")
        || lower_name.contains("arc")
        || lower_name.contains("iris")
        || lower_name.contains("uhd graphics")
        || lower_name.contains("hd graphics")
        || lower_provider.contains("intel")
    {
        (GpuVendor::Intel, "Intel".to_string())
    } else {
        (GpuVendor::Unknown, "Standard Display Adapter".to_string())
    }
}

#[cfg(windows)]
fn query_display_metrics() -> DisplayInfo {
    let w = unsafe { GetSystemMetrics(SM_CXSCREEN) } as u32;
    let h = unsafe { GetSystemMetrics(SM_CYSCREEN) } as u32;

    let width = if w > 0 { w } else { 1920 };
    let height = if h > 0 { h } else { 1080 };
    let hz = 60;

    DisplayInfo {
        resolution_width: width,
        resolution_height: height,
        refresh_rate_hz: hz,
        formatted: format!("{}x{} @ {}Hz", width, height, hz),
    }
}

#[cfg(not(windows))]
fn query_display_metrics() -> DisplayInfo {
    DisplayInfo {
        resolution_width: 1920,
        resolution_height: 1080,
        refresh_rate_hz: 60,
        formatted: "1920x1080 @ 60Hz".to_string(),
    }
}

#[cfg(windows)]
fn query_gpus_from_registry() -> Vec<GpuInfo> {
    let mut gpus: Vec<GpuInfo> = Vec::new();
    let subkey_class = windows::core::w!(
        "SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}"
    );

    unsafe {
        let mut class_key = Default::default();
        if RegOpenKeyExW(
            HKEY_LOCAL_MACHINE,
            subkey_class,
            0,
            KEY_READ,
            &mut class_key,
        )
        .is_ok()
        {
            let mut index = 0u32;
            let mut subkey_name = [0u16; 256];

            while RegEnumKeyExW(
                class_key,
                index,
                windows::core::PWSTR(subkey_name.as_mut_ptr()),
                &mut (subkey_name.len() as u32),
                None,
                windows::core::PWSTR::null(),
                None,
                None,
            )
            .is_ok()
            {
                index += 1;
                let subkey_str = String::from_utf16_lossy(&subkey_name)
                    .trim_matches('\0')
                    .trim()
                    .to_string();

                if subkey_str.starts_with("00") {
                    let wide_subkey: Vec<u16> = subkey_str.encode_utf16().chain(Some(0)).collect();
                    let mut adapter_key = Default::default();

                    if RegOpenKeyExW(
                        class_key,
                        PCWSTR(wide_subkey.as_ptr()),
                        0,
                        KEY_READ,
                        &mut adapter_key,
                    )
                    .is_ok()
                    {
                        let mut desc_buf = [0u16; 512];
                        let mut desc_size = (desc_buf.len() * 2) as u32;
                        let mut val_type = REG_VALUE_TYPE(0);

                        let mut name = String::new();
                        let mut provider = String::new();
                        let mut driver_version = None;
                        let mut vram_mb = 0u64;

                        // Query DriverDesc
                        if RegQueryValueExW(
                            adapter_key,
                            windows::core::w!("DriverDesc"),
                            None,
                            Some(&mut val_type),
                            Some(desc_buf.as_mut_ptr() as *mut u8),
                            Some(&mut desc_size),
                        )
                        .is_ok()
                            && val_type == REG_SZ
                        {
                            let len = (desc_size as usize / 2).saturating_sub(1);
                            name = String::from_utf16_lossy(&desc_buf[..len])
                                .trim()
                                .to_string();
                        }

                        // Query ProviderName
                        let mut prov_buf = [0u16; 256];
                        let mut prov_size = (prov_buf.len() * 2) as u32;
                        if RegQueryValueExW(
                            adapter_key,
                            windows::core::w!("ProviderName"),
                            None,
                            Some(&mut val_type),
                            Some(prov_buf.as_mut_ptr() as *mut u8),
                            Some(&mut prov_size),
                        )
                        .is_ok()
                            && val_type == REG_SZ
                        {
                            let len = (prov_size as usize / 2).saturating_sub(1);
                            provider = String::from_utf16_lossy(&prov_buf[..len])
                                .trim()
                                .to_string();
                        }

                        // Query DriverVersion
                        let mut ver_buf = [0u16; 256];
                        let mut ver_size = (ver_buf.len() * 2) as u32;
                        if RegQueryValueExW(
                            adapter_key,
                            windows::core::w!("DriverVersion"),
                            None,
                            Some(&mut val_type),
                            Some(ver_buf.as_mut_ptr() as *mut u8),
                            Some(&mut ver_size),
                        )
                        .is_ok()
                            && val_type == REG_SZ
                        {
                            let len = (ver_size as usize / 2).saturating_sub(1);
                            let ver_str = String::from_utf16_lossy(&ver_buf[..len])
                                .trim()
                                .to_string();
                            if !ver_str.is_empty() {
                                driver_version = Some(ver_str);
                            }
                        }

                        // Query VRAM size (HardwareInformation.qwMemorySize or HardwareInformation.MemorySize)
                        let mut qw_mem = 0u64;
                        let mut qw_size = std::mem::size_of::<u64>() as u32;
                        if RegQueryValueExW(
                            adapter_key,
                            windows::core::w!("HardwareInformation.qwMemorySize"),
                            None,
                            Some(&mut val_type),
                            Some(&mut qw_mem as *mut u64 as *mut u8),
                            Some(&mut qw_size),
                        )
                        .is_ok()
                            && (val_type == REG_QWORD || val_type == REG_DWORD)
                        {
                            vram_mb = qw_mem / (1024 * 1024);
                        } else {
                            let mut dword_mem = 0u32;
                            let mut dword_size = std::mem::size_of::<u32>() as u32;
                            if RegQueryValueExW(
                                adapter_key,
                                windows::core::w!("HardwareInformation.MemorySize"),
                                None,
                                Some(&mut val_type),
                                Some(&mut dword_mem as *mut u32 as *mut u8),
                                Some(&mut dword_size),
                            )
                            .is_ok()
                            {
                                vram_mb = (dword_mem as u64) / (1024 * 1024);
                            }
                        }

                        let _ = RegCloseKey(adapter_key);

                        if !name.is_empty()
                            && !name.to_lowercase().contains("basic render")
                            && !name.to_lowercase().contains("remote display")
                        {
                            let (vendor, vendor_display) = classify_vendor(&name, &provider);
                            let control_panel_available = vendor == GpuVendor::Nvidia
                                || vendor == GpuVendor::Amd
                                || vendor == GpuVendor::Intel;

                            gpus.push(GpuInfo {
                                name,
                                vendor,
                                vendor_display,
                                vram_mb,
                                vram_formatted: format_vram(vram_mb),
                                driver_version,
                                is_primary: false,
                                control_panel_available,
                            });
                        }
                    }
                }
            }
            let _ = RegCloseKey(class_key);
        }
    }

    gpus
}

fn calculate_performance_tier(gpu: &GpuInfo, ram_gb: u64, cpu_cores: usize) -> String {
    let lower_name = gpu.name.to_lowercase();
    let vram_gb = gpu.vram_mb / 1024;

    // Enthusiast tier
    if lower_name.contains("4090")
        || lower_name.contains("4080")
        || lower_name.contains("7900 xt")
        || lower_name.contains("7900 xtx")
        || (vram_gb >= 16 && ram_gb >= 32)
    {
        return "enthusiast".to_string();
    }

    // High tier
    if lower_name.contains("4070")
        || lower_name.contains("3080")
        || lower_name.contains("3070")
        || lower_name.contains("6800")
        || lower_name.contains("7800")
        || lower_name.contains("7700")
        || (vram_gb >= 8 && ram_gb >= 16 && cpu_cores >= 6)
    {
        return "high".to_string();
    }

    // Mid tier
    if lower_name.contains("3060")
        || lower_name.contains("3050")
        || lower_name.contains("2060")
        || lower_name.contains("2070")
        || lower_name.contains("6600")
        || lower_name.contains("6700")
        || lower_name.contains("arc a7")
        || lower_name.contains("arc a5")
        || (vram_gb >= 6 && ram_gb >= 12)
    {
        return "mid".to_string();
    }

    // Entry tier
    "entry".to_string()
}

pub fn detect_hardware(force_refresh: bool) -> HardwareInfo {
    if !force_refresh {
        if let Ok(guard) = CACHE.lock() {
            if let Some((ref cached, ref instant)) = *guard {
                if instant.elapsed() < Duration::from_secs(60) {
                    return cached.clone();
                }
            }
        }
    }

    let mut sys = System::new_all();
    sys.refresh_all();

    // CPU Info
    let cpu_name = sys
        .cpus()
        .first()
        .map(|c| c.brand().trim().to_string())
        .unwrap_or_else(|| "Modern Multi-Core Processor".to_string());

    let cpu_cores_physical = sys.physical_core_count().unwrap_or(4);
    let cpu_cores_logical = sys.cpus().len();

    // RAM Info
    let ram_total_bytes = sys.total_memory();
    let ram_total_mb = ram_total_bytes / (1024 * 1024);
    let ram_total_gb = ram_total_bytes / (1024 * 1024 * 1024);

    // Display Info
    let display = query_display_metrics();

    // GPUs
    #[cfg(windows)]
    let mut gpus = query_gpus_from_registry();
    #[cfg(not(windows))]
    let mut gpus: Vec<GpuInfo> = Vec::new();

    // Fallback if no GPU detected via registry
    if gpus.is_empty() {
        gpus.push(GpuInfo {
            name: "DirectX 12 Compatible Graphics Adapter".to_string(),
            vendor: GpuVendor::Unknown,
            vendor_display: "Universal GPU".to_string(),
            vram_mb: 4096,
            vram_formatted: "4 GB VRAM (Estimated)".to_string(),
            driver_version: None,
            is_primary: true,
            control_panel_available: false,
        });
    }

    // Prioritize discrete GPU over integrated (NVIDIA/AMD over Intel/Microsoft)
    gpus.sort_by(|a, b| {
        let score = |g: &GpuInfo| match g.vendor {
            GpuVendor::Nvidia => 4000 + g.vram_mb,
            GpuVendor::Amd => 3000 + g.vram_mb,
            GpuVendor::Intel if g.name.to_lowercase().contains("arc") => 2000 + g.vram_mb,
            GpuVendor::Intel => 1000 + g.vram_mb,
            GpuVendor::Unknown => g.vram_mb,
        };
        score(b).cmp(&score(a))
    });

    if let Some(first) = gpus.first_mut() {
        first.is_primary = true;
    }

    let primary_gpu = gpus.remove(0);
    let secondary_gpu = gpus.into_iter().next();

    let tier = calculate_performance_tier(&primary_gpu, ram_total_gb, cpu_cores_physical);

    let os_name = std::env::consts::OS.to_string();

    let info = HardwareInfo {
        primary_gpu,
        secondary_gpu,
        cpu_name,
        cpu_cores_physical,
        cpu_cores_logical,
        ram_total_gb,
        ram_total_mb,
        display,
        os_name,
        performance_tier: tier,
    };

    if let Ok(mut guard) = CACHE.lock() {
        *guard = Some((info.clone(), Instant::now()));
    }

    info
}
