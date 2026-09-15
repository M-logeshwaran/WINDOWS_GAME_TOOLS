#[cfg(windows)]
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, AtomicU8, Ordering};
#[cfg(windows)]
use std::sync::Mutex;
#[cfg(windows)]
use std::thread;
#[cfg(windows)]
use std::time::Duration;

#[cfg(windows)]
use serde::{Deserialize, Serialize};
#[cfg(windows)]
use windows::core::{w, GUID};
#[cfg(windows)]
use windows::Win32::Foundation::{COLORREF, HINSTANCE, HWND, LPARAM, LRESULT, RECT, WPARAM};
#[cfg(windows)]
use windows::Win32::Graphics::Gdi::{
    BeginPaint, BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, CreateFontW, CreatePen,
    CreateSolidBrush, DeleteDC, DeleteObject, EndPaint, FillRect, GetStockObject, InvalidateRect,
    RoundRect, SelectObject, SetBkMode, SetTextColor, TextOutW, BLACK_BRUSH, DEFAULT_CHARSET,
    FW_BOLD, HDC, OUT_DEFAULT_PRECIS, PAINTSTRUCT, PS_SOLID, SRCCOPY, TRANSPARENT,
};
#[cfg(windows)]
use windows::Win32::System::Diagnostics::Etw::{
    CloseTrace, ControlTraceW, EnableTraceEx2, OpenTraceW, ProcessTrace, StartTraceW,
    CONTROLTRACE_HANDLE, EVENT_CONTROL_CODE_ENABLE_PROVIDER, EVENT_RECORD,
    EVENT_TRACE_CONTROL_STOP, EVENT_TRACE_LOGFILEW, EVENT_TRACE_PROPERTIES,
    EVENT_TRACE_REAL_TIME_MODE, PROCESS_TRACE_MODE_EVENT_RECORD, PROCESS_TRACE_MODE_REAL_TIME,
    TRACE_LEVEL_INFORMATION, WNODE_FLAG_TRACED_GUID,
};
#[cfg(windows)]
use windows::Win32::System::Performance::{QueryPerformanceCounter, QueryPerformanceFrequency};
#[cfg(windows)]
use windows::Win32::System::Threading::GetCurrentProcessId;
#[cfg(windows)]
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, EnumWindows,
    GetForegroundWindow, GetSystemMetrics, GetWindowRect, GetWindowThreadProcessId,
    IsIconic, IsWindow, IsWindowVisible, PeekMessageW, PostQuitMessage,
    RegisterClassW, SetLayeredWindowAttributes, SetWindowPos, ShowWindow, HWND_TOPMOST,
    LWA_COLORKEY, MSG, PM_REMOVE, SM_CXSCREEN,
    SM_CYSCREEN, SWP_NOACTIVATE, SWP_SHOWWINDOW, SW_HIDE, SW_SHOWNOACTIVATE,
    WINDOW_EX_STYLE, WINDOW_STYLE, WM_DESTROY, WM_PAINT, WNDCLASSW, WS_EX_LAYERED,
    WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_TRANSPARENT, WS_POPUP,
};

// ============================================================================
// 1. DATA MODELS & DIAGNOSTICS
// ============================================================================

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct FpsTrackerDiagnostics {
    pub is_active: bool,
    pub state: String,
    pub provider: String,
    pub target_pids: Vec<u32>,
    pub target_window_found: bool,
    pub sample_count: u64,
    pub last_present_ms_ago: f32,
    pub measured_fps: u32,
    pub frame_time_ms: f32,
    pub avg_fps: f32,
    pub low_1_fps: f32,
    pub low_01_fps: f32,
    pub error_code: Option<u32>,
    pub error_message: Option<String>,
}

#[allow(dead_code)]
#[repr(u8)]
#[derive(Copy, Clone, PartialEq, Eq, Debug)]
pub enum FpsTrackingState {
    Initializing = 0,
    WaitingForGame = 1,
    WaitingForPresentEvents = 2,
    Tracking = 3,
    Paused = 4,
    NoPresentEvents = 5,
    EtwAccessDenied = 6,
    EtwProviderFailed = 7,
    ProcessNotFound = 8,
    Stopped = 9,
    Error = 10,
}

impl FpsTrackingState {
    #[allow(dead_code)]
    pub fn as_str(&self) -> &'static str {
        match self {
            FpsTrackingState::Initializing => "INITIALIZING",
            FpsTrackingState::WaitingForGame => "WAITING_FOR_GAME",
            FpsTrackingState::WaitingForPresentEvents => "WAITING_FOR_PRESENT_EVENTS",
            FpsTrackingState::Tracking => "TRACKING",
            FpsTrackingState::Paused => "PAUSED",
            FpsTrackingState::NoPresentEvents => "NO_PRESENT_EVENTS",
            FpsTrackingState::EtwAccessDenied => "ETW_ACCESS_DENIED",
            FpsTrackingState::EtwProviderFailed => "ETW_PROVIDER_FAILED",
            FpsTrackingState::ProcessNotFound => "PROCESS_NOT_FOUND",
            FpsTrackingState::Stopped => "TRACKER_STOPPED",
            FpsTrackingState::Error => "ERROR",
        }
    }
}

// Well-known ETW Provider GUIDs
#[cfg(windows)]
const DXGI_PROVIDER: GUID = GUID::from_u128(0xCA11C036_0102_4A2D_A6AD_6668B8077D7D);
#[cfg(windows)]
const D3D11_PROVIDER: GUID = GUID::from_u128(0xDB6F6DD7_FF77_488A_9E97_3E070D300431);
#[cfg(windows)]
const D3D12_PROVIDER: GUID = GUID::from_u128(0x5D8087DD_3A9E_4F65_90CA_EE63586BA46B);
#[cfg(windows)]
const DXGKRNL_PROVIDER: GUID = GUID::from_u128(0x802EC450_0688_43DD_BAB2_8A2161FE1016);

// ============================================================================
// 2. ATOMIC SHARED STATE
// ============================================================================

#[cfg(windows)]
static OVERLAY_RUNNING: AtomicBool = AtomicBool::new(false);

#[cfg(windows)]
static OVERLAY_POSITION: Mutex<String> = Mutex::new(String::new());

#[cfg(windows)]
static TARGET_GAME_PIDS: Mutex<Vec<u32>> = Mutex::new(Vec::new());

#[cfg(windows)]
static CACHED_FOREGROUND_PID: AtomicU32 = AtomicU32::new(0);

const RING_BUFFER_CAPACITY: usize = 512;
#[cfg(windows)]
static PRESENT_TIMESTAMPS: Mutex<Vec<i64>> = Mutex::new(Vec::new());

#[cfg(windows)]
static TOTAL_SAMPLES_COLLECTED: AtomicU64 = AtomicU64::new(0);

#[cfg(windows)]
static LAST_PRESENT_QPC: AtomicU64 = AtomicU64::new(0);

#[cfg(windows)]
static SHARED_FPS: AtomicU32 = AtomicU32::new(0);
#[cfg(windows)]
static SHARED_AVG_FPS_TENTHS: AtomicU32 = AtomicU32::new(0);
#[cfg(windows)]
static SHARED_LOW_1_TENTHS: AtomicU32 = AtomicU32::new(0);
#[cfg(windows)]
static SHARED_LOW_01_TENTHS: AtomicU32 = AtomicU32::new(0);
#[cfg(windows)]
static SHARED_FRAMETIME_TENTHS: AtomicU32 = AtomicU32::new(0);
#[cfg(windows)]
static SHARED_STATE: AtomicU8 = AtomicU8::new(FpsTrackingState::Initializing as u8);
#[cfg(windows)]
static SHARED_WIN32_ERROR: AtomicU32 = AtomicU32::new(0);

// ETW Handles
#[cfg(windows)]
static ACTIVE_TRACE_HANDLE: AtomicU64 = AtomicU64::new(0);
#[cfg(windows)]
static ACTIVE_SESSION_HANDLE: AtomicU64 = AtomicU64::new(0);

#[cfg(windows)]
#[repr(C)]
struct TracePropertiesBuffer {
    props: EVENT_TRACE_PROPERTIES,
    session_name_buf: [u16; 128],
}

// ============================================================================
// 3. STRICT ETW PRESENTATION CAPTURE
// ============================================================================

#[cfg(windows)]
unsafe extern "system" fn etw_event_callback(record: *mut EVENT_RECORD) {
    if record.is_null() {
        return;
    }
    let rec = &*record;
    let pid = rec.EventHeader.ProcessId;

    if pid == 0 || pid == GetCurrentProcessId() {
        return;
    }

    // Fast lock-free PID filter using cached foreground or target PID list
    let is_match = {
        if let Ok(pids) = TARGET_GAME_PIDS.try_lock() {
            if pids.is_empty() {
                let fg = CACHED_FOREGROUND_PID.load(Ordering::Relaxed);
                fg != 0 && pid == fg
            } else {
                pids.contains(&pid)
            }
        } else {
            let fg = CACHED_FOREGROUND_PID.load(Ordering::Relaxed);
            fg != 0 && pid == fg
        }
    };

    if !is_match {
        return;
    }

    // Strict presentation event identification (PresentMon protocol)
    let provider_id = rec.EventHeader.ProviderId;
    let event_id = rec.EventHeader.EventDescriptor.Id;
    let opcode = rec.EventHeader.EventDescriptor.Opcode;

    let is_present_event = if provider_id == DXGI_PROVIDER {
        // Event 42: DXGIPresent_Start, Event 55: DXGIPresentMPO_Start
        event_id == 42 || event_id == 55 || (opcode == 1 && event_id != 0)
    } else if provider_id == D3D11_PROVIDER || provider_id == D3D12_PROVIDER {
        event_id == 1 || opcode == 1
    } else if provider_id == DXGKRNL_PROVIDER {
        // Event 184: Present_Info, Event 168: PresentHistory_Start
        event_id == 184 || event_id == 168
    } else {
        false
    };

    if is_present_event {
        let qpc = rec.EventHeader.TimeStamp;
        LAST_PRESENT_QPC.store(qpc as u64, Ordering::Relaxed);
        TOTAL_SAMPLES_COLLECTED.fetch_add(1, Ordering::Relaxed);

        if let Ok(mut ring) = PRESENT_TIMESTAMPS.try_lock() {
            if ring.len() >= RING_BUFFER_CAPACITY {
                ring.remove(0);
            }
            ring.push(qpc);
        }
    }
}

#[cfg(windows)]
fn start_etw_trace_session() {
    thread::spawn(|| {
        unsafe {
            let session_name = w!("GameFunEtwFpsSession");

            let mut trace_buf = std::mem::zeroed::<TracePropertiesBuffer>();
            trace_buf.props.Wnode.BufferSize = std::mem::size_of::<TracePropertiesBuffer>() as u32;
            trace_buf.props.Wnode.Flags = WNODE_FLAG_TRACED_GUID;
            trace_buf.props.Wnode.ClientContext = 1; // Monotonic QPC clock
            trace_buf.props.LogFileMode = PROCESS_TRACE_MODE_REAL_TIME | EVENT_TRACE_REAL_TIME_MODE;
            trace_buf.props.LoggerNameOffset = std::mem::size_of::<EVENT_TRACE_PROPERTIES>() as u32;
            trace_buf.props.MinimumBuffers = 2;
            trace_buf.props.MaximumBuffers = 8;
            trace_buf.props.BufferSize = 64;
            trace_buf.props.FlushTimer = 1;

            // Stop any leftover kernel trace session
            let _ = ControlTraceW(
                CONTROLTRACE_HANDLE { Value: 0 },
                session_name,
                &mut trace_buf.props,
                EVENT_TRACE_CONTROL_STOP,
            );

            // Re-initialize buffer for start
            let mut trace_buf = std::mem::zeroed::<TracePropertiesBuffer>();
            trace_buf.props.Wnode.BufferSize = std::mem::size_of::<TracePropertiesBuffer>() as u32;
            trace_buf.props.Wnode.Flags = WNODE_FLAG_TRACED_GUID;
            trace_buf.props.Wnode.ClientContext = 1;
            trace_buf.props.LogFileMode = PROCESS_TRACE_MODE_REAL_TIME | EVENT_TRACE_REAL_TIME_MODE;
            trace_buf.props.LoggerNameOffset = std::mem::size_of::<EVENT_TRACE_PROPERTIES>() as u32;
            trace_buf.props.MinimumBuffers = 2;
            trace_buf.props.MaximumBuffers = 8;
            trace_buf.props.BufferSize = 64;
            trace_buf.props.FlushTimer = 1;

            let mut session_handle = CONTROLTRACE_HANDLE { Value: 0 };
            let start_res = StartTraceW(&mut session_handle, session_name, &mut trace_buf.props);

            let err_code = start_res.0;
            if err_code != 0 {
                SHARED_WIN32_ERROR.store(err_code, Ordering::Relaxed);
                if err_code == 5 {
                    SHARED_STATE.store(FpsTrackingState::EtwAccessDenied as u8, Ordering::Relaxed);
                } else {
                    SHARED_STATE.store(FpsTrackingState::EtwProviderFailed as u8, Ordering::Relaxed);
                }
                return;
            }

            ACTIVE_SESSION_HANDLE.store(session_handle.Value, Ordering::SeqCst);
            SHARED_WIN32_ERROR.store(0, Ordering::Relaxed);

            // Enable DXGI Present Provider strictly
            let _ = EnableTraceEx2(
                session_handle,
                &DXGI_PROVIDER,
                EVENT_CONTROL_CODE_ENABLE_PROVIDER.0,
                TRACE_LEVEL_INFORMATION as u8,
                0x1, // DXGI Present keyword
                0,
                0,
                None,
            );
            let _ = EnableTraceEx2(
                session_handle,
                &D3D11_PROVIDER,
                EVENT_CONTROL_CODE_ENABLE_PROVIDER.0,
                TRACE_LEVEL_INFORMATION as u8,
                0,
                0,
                0,
                None,
            );
            let _ = EnableTraceEx2(
                session_handle,
                &D3D12_PROVIDER,
                EVENT_CONTROL_CODE_ENABLE_PROVIDER.0,
                TRACE_LEVEL_INFORMATION as u8,
                0,
                0,
                0,
                None,
            );
            let _ = EnableTraceEx2(
                session_handle,
                &DXGKRNL_PROVIDER,
                EVENT_CONTROL_CODE_ENABLE_PROVIDER.0,
                TRACE_LEVEL_INFORMATION as u8,
                0,
                0,
                0,
                None,
            );

            let mut logfile = std::mem::zeroed::<EVENT_TRACE_LOGFILEW>();
            logfile.LoggerName = windows::core::PWSTR(session_name.as_ptr() as *mut _);
            logfile.Anonymous1.ProcessTraceMode =
                PROCESS_TRACE_MODE_REAL_TIME | PROCESS_TRACE_MODE_EVENT_RECORD;
            logfile.Anonymous2.EventRecordCallback = Some(etw_event_callback);

            let trace_handle = OpenTraceW(&mut logfile);
            if trace_handle.Value != 0 && trace_handle.Value != !0 {
                ACTIVE_TRACE_HANDLE.store(trace_handle.Value, Ordering::SeqCst);
                let mut handles = [trace_handle];
                let _ = ProcessTrace(&mut handles, None, None);
                let _ = CloseTrace(trace_handle);
                ACTIVE_TRACE_HANDLE.store(0, Ordering::SeqCst);
            }

            // Cleanup session
            let _ = ControlTraceW(
                session_handle,
                session_name,
                &mut trace_buf.props,
                EVENT_TRACE_CONTROL_STOP,
            );
            ACTIVE_SESSION_HANDLE.store(0, Ordering::SeqCst);
        }
    });
}

// ============================================================================
// 4. WINDOW & PROCESS DETECTION
// ============================================================================

#[cfg(windows)]
unsafe extern "system" fn enum_game_window_callback(
    hwnd: HWND,
    lparam: LPARAM,
) -> windows::Win32::Foundation::BOOL {
    let target = &mut *(lparam.0 as *mut (Vec<u32>, Option<HWND>));
    let mut pid = 0;
    GetWindowThreadProcessId(hwnd, Some(&mut pid));

    if pid != GetCurrentProcessId() && IsWindowVisible(hwnd).as_bool() && !IsIconic(hwnd).as_bool() {
        if target.0.is_empty() || target.0.contains(&pid) {
            let mut rect = RECT::default();
            if GetWindowRect(hwnd, &mut rect).is_ok() {
                let width = rect.right - rect.left;
                let height = rect.bottom - rect.top;
                if width > 300 && height > 200 {
                    target.1 = Some(hwnd);
                    return windows::Win32::Foundation::BOOL(0);
                }
            }
        }
    }
    windows::Win32::Foundation::BOOL(1)
}

#[cfg(windows)]
fn find_active_game_window(pids: &[u32]) -> Option<HWND> {
    unsafe {
        let fg = GetForegroundWindow();
        if !fg.is_invalid() && IsWindow(fg).as_bool() && IsWindowVisible(fg).as_bool() && !IsIconic(fg).as_bool() {
            let mut pid = 0;
            GetWindowThreadProcessId(fg, Some(&mut pid));
            if pid != GetCurrentProcessId() {
                CACHED_FOREGROUND_PID.store(pid, Ordering::Relaxed);
                if pids.is_empty() || pids.contains(&pid) {
                    let mut rect = RECT::default();
                    if GetWindowRect(fg, &mut rect).is_ok() {
                        let w = rect.right - rect.left;
                        let h = rect.bottom - rect.top;
                        if w > 300 && h > 200 {
                            return Some(fg);
                        }
                    }
                }
            }
        }
    }

    let mut target = (pids.to_vec(), None);
    unsafe {
        let lparam = LPARAM(&mut target as *mut _ as isize);
        let _ = EnumWindows(Some(enum_game_window_callback), lparam);
    }
    target.1
}

// ============================================================================
// 5. HIGH-PRECISION TELEMETRY & METRICS SAMPLER
// ============================================================================

#[cfg(windows)]
fn start_fps_sampler_thread() {
    thread::spawn(|| {
        let mut qpc_freq: i64 = 0;
        unsafe {
            let _ = QueryPerformanceFrequency(&mut qpc_freq);
        }
        if qpc_freq <= 0 {
            qpc_freq = 10_000_000;
        }

        let mut smoothed_fps: f64 = 0.0;
        let mut warm_up_ticks = 0u32;

        while OVERLAY_RUNNING.load(Ordering::SeqCst) {
            thread::sleep(Duration::from_millis(250));

            let pids = TARGET_GAME_PIDS
                .lock()
                .map(|p| p.clone())
                .unwrap_or_default();

            // Refresh cached foreground PID periodically
            unsafe {
                let fg = GetForegroundWindow();
                if !fg.is_invalid() {
                    let mut fg_pid = 0;
                    GetWindowThreadProcessId(fg, Some(&mut fg_pid));
                    if fg_pid != GetCurrentProcessId() {
                        CACHED_FOREGROUND_PID.store(fg_pid, Ordering::Relaxed);
                    }
                }
            }

            let target_hwnd = find_active_game_window(&pids);

            // Check game state (minimized / paused)
            if let Some(gh) = target_hwnd {
                unsafe {
                    if IsIconic(gh).as_bool() || !IsWindowVisible(gh).as_bool() {
                        SHARED_STATE.store(FpsTrackingState::Paused as u8, Ordering::Relaxed);
                        continue;
                    }
                }
            } else if !pids.is_empty() {
                if warm_up_ticks < 8 {
                    warm_up_ticks += 1;
                    SHARED_STATE.store(FpsTrackingState::WaitingForGame as u8, Ordering::Relaxed);
                } else {
                    SHARED_STATE.store(FpsTrackingState::Paused as u8, Ordering::Relaxed);
                }
                continue;
            }

            let mut current_qpc: i64 = 0;
            unsafe {
                let _ = QueryPerformanceCounter(&mut current_qpc);
            }

            // Calculate Metrics from Present Samples
            let mut calculated = false;
            if let Ok(ring) = PRESENT_TIMESTAMPS.lock() {
                let window_qpc = current_qpc - qpc_freq; // Last 1.0 second window
                let samples: Vec<i64> = ring
                    .iter()
                    .copied()
                    .filter(|&t| t >= window_qpc)
                    .collect();

                if samples.len() >= 3 {
                    let mut frame_times_ms: Vec<f64> = Vec::with_capacity(samples.len() - 1);
                    for i in 1..samples.len() {
                        let dt = (samples[i] - samples[i - 1]) as f64 / qpc_freq as f64 * 1000.0;
                        if dt > 0.5 && dt < 1000.0 {
                            frame_times_ms.push(dt);
                        }
                    }

                    if !frame_times_ms.is_empty() {
                        let total_ms: f64 = frame_times_ms.iter().sum();
                        let avg_ms = total_ms / frame_times_ms.len() as f64;
                        let instant_fps = 1000.0 / avg_ms;

                        // Calculate 1% and 0.1% Lows
                        let mut sorted_ft = frame_times_ms.clone();
                        sorted_ft.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));

                        // 1% Low = 99th percentile slowest frame time
                        let p99_idx = ((sorted_ft.len() as f64 * 0.99).ceil() as usize).min(sorted_ft.len() - 1);
                        let p99_ms = sorted_ft[p99_idx];
                        let low_1_fps = 1000.0 / p99_ms.max(0.1);

                        // 0.1% Low = 99.9th percentile slowest frame time
                        let p999_idx = ((sorted_ft.len() as f64 * 0.999).ceil() as usize).min(sorted_ft.len() - 1);
                        let p999_ms = sorted_ft[p999_idx];
                        let low_01_fps = 1000.0 / p999_ms.max(0.1);

                        if instant_fps >= 5.0 && instant_fps <= 1000.0 {
                            if smoothed_fps <= 0.0 {
                                smoothed_fps = instant_fps;
                            } else {
                                smoothed_fps = (smoothed_fps * 0.2) + (instant_fps * 0.8);
                            }

                            let final_fps = (smoothed_fps.round() as u32).clamp(1, 999);
                            let avg_fps_tenths = (instant_fps * 10.0).round() as u32;
                            let low_1_tenths = (low_1_fps * 10.0).round() as u32;
                            let low_01_tenths = (low_01_fps * 10.0).round() as u32;
                            let ft_tenths = (avg_ms * 10.0).round() as u32;

                            SHARED_FPS.store(final_fps, Ordering::Relaxed);
                            SHARED_AVG_FPS_TENTHS.store(avg_fps_tenths, Ordering::Relaxed);
                            SHARED_LOW_1_TENTHS.store(low_1_tenths, Ordering::Relaxed);
                            SHARED_LOW_01_TENTHS.store(low_01_tenths, Ordering::Relaxed);
                            SHARED_FRAMETIME_TENTHS.store(ft_tenths, Ordering::Relaxed);
                            SHARED_STATE.store(FpsTrackingState::Tracking as u8, Ordering::Relaxed);
                            calculated = true;
                        }
                    }
                }
            }

            if !calculated {
                let last_q = LAST_PRESENT_QPC.load(Ordering::Relaxed);
                let ms_since_last = if last_q > 0 {
                    (current_qpc.saturating_sub(last_q as i64) as f64 / qpc_freq as f64) * 1000.0
                } else {
                    9999.0
                };

                let err = SHARED_WIN32_ERROR.load(Ordering::Relaxed);
                if err == 5 {
                    SHARED_STATE.store(FpsTrackingState::EtwAccessDenied as u8, Ordering::Relaxed);
                } else if ms_since_last > 2000.0 {
                    SHARED_STATE.store(FpsTrackingState::NoPresentEvents as u8, Ordering::Relaxed);
                } else if warm_up_ticks < 4 {
                    SHARED_STATE.store(FpsTrackingState::WaitingForPresentEvents as u8, Ordering::Relaxed);
                }
            }
        }

        SHARED_FPS.store(0, Ordering::Relaxed);
        SHARED_FRAMETIME_TENTHS.store(0, Ordering::Relaxed);
        SHARED_STATE.store(FpsTrackingState::Stopped as u8, Ordering::Relaxed);
    });
}

// ============================================================================
// 6. OVERLAY HUD RENDERER
// ============================================================================

#[cfg(windows)]
unsafe extern "system" fn overlay_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_PAINT => {
            let mut ps = PAINTSTRUCT::default();
            let hdc: HDC = BeginPaint(hwnd, &mut ps);
            if !hdc.is_invalid() {
                let width = 210;
                let height = 42;

                let mem_dc = CreateCompatibleDC(hdc);
                let mem_bmp = CreateCompatibleBitmap(hdc, width, height);
                let old_bmp = SelectObject(mem_dc, mem_bmp);

                let key_color = COLORREF(0x00010101);
                let key_brush = CreateSolidBrush(key_color);
                let bg_rect = RECT {
                    left: 0,
                    top: 0,
                    right: width,
                    bottom: height,
                };
                FillRect(mem_dc, &bg_rect, key_brush);

                let dark_body_brush = CreateSolidBrush(COLORREF(0x001B1510));
                let state_raw = SHARED_STATE.load(Ordering::Relaxed);
                let is_tracking = state_raw == (FpsTrackingState::Tracking as u8);

                let border_color = if is_tracking {
                    COLORREF(0x0047FF76) // Neon Green
                } else if state_raw == (FpsTrackingState::Paused as u8) {
                    COLORREF(0x00E0A040) // Amber
                } else if state_raw == (FpsTrackingState::EtwAccessDenied as u8) {
                    COLORREF(0x003333FF) // Red
                } else {
                    COLORREF(0x00A0A0A0) // Muted Gray
                };
                let border_pen = CreatePen(PS_SOLID, 1, border_color);

                let old_brush = SelectObject(mem_dc, dark_body_brush);
                let old_pen = SelectObject(mem_dc, border_pen);

                let _ = RoundRect(mem_dc, 1, 1, width - 1, height - 1, 16, 16);

                let font = CreateFontW(
                    17,
                    0,
                    0,
                    0,
                    FW_BOLD.0 as i32,
                    0,
                    0,
                    0,
                    DEFAULT_CHARSET.0 as u32,
                    OUT_DEFAULT_PRECIS.0 as u32,
                    0,
                    5, // CLEARTYPE_QUALITY
                    0,
                    w!("Segoe UI"),
                );
                let old_font = SelectObject(mem_dc, font);
                SetBkMode(mem_dc, TRANSPARENT);

                let fps = SHARED_FPS.load(Ordering::Relaxed);
                let ft_tenths = SHARED_FRAMETIME_TENTHS.load(Ordering::Relaxed);
                let ft = ft_tenths as f32 / 10.0;
                let low1_tenths = SHARED_LOW_1_TENTHS.load(Ordering::Relaxed);
                let low1 = low1_tenths as f32 / 10.0;

                if is_tracking && fps > 0 {
                    SetTextColor(mem_dc, COLORREF(0x0047FF76));
                    let fps_text = format!("⚡ {} FPS", fps);
                    let wide_fps: Vec<u16> = fps_text.encode_utf16().collect();
                    let _ = TextOutW(mem_dc, 12, 11, &wide_fps);

                    SetTextColor(mem_dc, COLORREF(0x00E0E0E0));
                    let ms_text = if low1 > 0.0 {
                        format!("· {:.1}ms · 1%: {:.0}", ft, low1)
                    } else {
                        format!("· {:.1}ms", ft)
                    };
                    let wide_ms: Vec<u16> = ms_text.encode_utf16().collect();
                    let _ = TextOutW(mem_dc, 96, 11, &wide_ms);
                } else if state_raw == (FpsTrackingState::Paused as u8) {
                    SetTextColor(mem_dc, COLORREF(0x00E0A040));
                    let text = "⚡ PAUSED".to_string();
                    let wide_t: Vec<u16> = text.encode_utf16().collect();
                    let _ = TextOutW(mem_dc, 12, 11, &wide_t);
                } else if state_raw == (FpsTrackingState::EtwAccessDenied as u8) {
                    SetTextColor(mem_dc, COLORREF(0x004444FF));
                    let text = "⚡ ETW PRIVILEGE".to_string();
                    let wide_t: Vec<u16> = text.encode_utf16().collect();
                    let _ = TextOutW(mem_dc, 12, 11, &wide_t);
                } else {
                    SetTextColor(mem_dc, COLORREF(0x0047FF76));
                    let text = "⚡ -- FPS".to_string();
                    let wide_t: Vec<u16> = text.encode_utf16().collect();
                    let _ = TextOutW(mem_dc, 12, 11, &wide_t);

                    SetTextColor(mem_dc, COLORREF(0x00A0A0A0));
                    let sub = " · -- ms".to_string();
                    let wide_sub: Vec<u16> = sub.encode_utf16().collect();
                    let _ = TextOutW(mem_dc, 96, 11, &wide_sub);
                }

                let _ = BitBlt(hdc, 0, 0, width, height, mem_dc, 0, 0, SRCCOPY);

                SelectObject(mem_dc, old_font);
                SelectObject(mem_dc, old_brush);
                SelectObject(mem_dc, old_pen);
                SelectObject(mem_dc, old_bmp);

                let _ = DeleteObject(font);
                let _ = DeleteObject(mem_bmp);
                let _ = DeleteDC(mem_dc);
                let _ = DeleteObject(key_brush);
                let _ = DeleteObject(dark_body_brush);
                let _ = DeleteObject(border_pen);
            }
            let _ = EndPaint(hwnd, &ps);
            LRESULT(0)
        }
        WM_DESTROY => {
            PostQuitMessage(0);
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

// ============================================================================
// 7. PUBLIC API LIFECYCLE
// ============================================================================

#[cfg(windows)]
pub fn start_fps_overlay(pids: Vec<u32>, position: Option<String>) {
    if let Ok(mut pos) = OVERLAY_POSITION.lock() {
        *pos = position.unwrap_or_else(|| "top_left".to_string());
    }

    if let Ok(mut tpids) = TARGET_GAME_PIDS.lock() {
        *tpids = pids.clone();
    }

    if let Ok(mut ring) = PRESENT_TIMESTAMPS.lock() {
        ring.clear();
    }
    TOTAL_SAMPLES_COLLECTED.store(0, Ordering::Relaxed);
    LAST_PRESENT_QPC.store(0, Ordering::Relaxed);
    SHARED_WIN32_ERROR.store(0, Ordering::Relaxed);

    if OVERLAY_RUNNING.swap(true, Ordering::SeqCst) {
        return; // Already running
    }

    start_etw_trace_session();
    start_fps_sampler_thread();

    thread::spawn(move || {
        unsafe {
            let class_name = w!("GameFunFpsOverlayClassV8");

            let wnd_class = WNDCLASSW {
                lpfnWndProc: Some(overlay_wnd_proc),
                hInstance: HINSTANCE(std::ptr::null_mut()),
                lpszClassName: class_name,
                hbrBackground: windows::Win32::Graphics::Gdi::HBRUSH(GetStockObject(BLACK_BRUSH).0),
                ..Default::default()
            };
            let _ = RegisterClassW(&wnd_class);

            let overlay_width = 210;
            let overlay_height = 42;
            let color_key = COLORREF(0x00010101);

            let ex_style = WINDOW_EX_STYLE(
                WS_EX_TOPMOST.0
                    | WS_EX_TRANSPARENT.0
                    | WS_EX_LAYERED.0
                    | WS_EX_NOACTIVATE.0
                    | WS_EX_TOOLWINDOW.0,
            );
            let style = WINDOW_STYLE(WS_POPUP.0);

            let hwnd = CreateWindowExW(
                ex_style,
                class_name,
                w!("GameFun In-Game FPS Overlay"),
                style,
                24,
                24,
                overlay_width,
                overlay_height,
                HWND(std::ptr::null_mut()),
                None,
                HINSTANCE(std::ptr::null_mut()),
                None,
            );

            if hwnd.is_err() {
                OVERLAY_RUNNING.store(false, Ordering::SeqCst);
                return;
            }
            let hwnd = hwnd.unwrap();

            let _ = SetLayeredWindowAttributes(hwnd, color_key, 255, LWA_COLORKEY);
            let _ = SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                24,
                24,
                overlay_width,
                overlay_height,
                SWP_SHOWWINDOW | SWP_NOACTIVATE,
            );
            let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);

            let mut render_tick = 0u64;

            while OVERLAY_RUNNING.load(Ordering::SeqCst) {
                let mut msg = MSG::default();
                while PeekMessageW(&mut msg, HWND(std::ptr::null_mut()), 0, 0, PM_REMOVE).as_bool() {
                    let _ = DispatchMessageW(&msg);
                }

                render_tick += 1;
                let active_game_hwnd = find_active_game_window(&pids);

                if render_tick % 2 == 0 {
                    let screen_w = GetSystemMetrics(SM_CXSCREEN);
                    let screen_h = GetSystemMetrics(SM_CYSCREEN);
                    let margin = 24;

                    let pos_mode = OVERLAY_POSITION
                        .lock()
                        .map(|p| p.clone())
                        .unwrap_or_else(|_| "top_left".to_string());

                    let (mut base_x, mut base_y, mut base_w, mut base_h) = (0, 0, screen_w, screen_h);

                    if let Some(gh) = active_game_hwnd {
                        let mut game_rect = RECT::default();
                        if GetWindowRect(gh, &mut game_rect).is_ok() {
                            let gw = game_rect.right - game_rect.left;
                            let gh_h = game_rect.bottom - game_rect.top;
                            if gw > 300 && gh_h > 200 {
                                base_x = game_rect.left;
                                base_y = game_rect.top;
                                base_w = gw;
                                base_h = gh_h;
                            }
                        }
                    }

                    let (target_x, target_y) = match pos_mode.as_str() {
                        "top_right" => (
                            (base_x + base_w - overlay_width - margin).max(0),
                            (base_y + margin).max(0),
                        ),
                        "bottom_left" => (
                            (base_x + margin).max(0),
                            (base_y + base_h - overlay_height - margin).max(0),
                        ),
                        "bottom_right" => (
                            (base_x + base_w - overlay_width - margin).max(0),
                            (base_y + base_h - overlay_height - margin).max(0),
                        ),
                        "top_center" => (
                            (base_x + (base_w - overlay_width) / 2).max(0),
                            (base_y + margin).max(0),
                        ),
                        _ => (
                            (base_x + margin).max(0),
                            (base_y + margin).max(0),
                        ),
                    };

                    let _ = SetWindowPos(
                        hwnd,
                        HWND_TOPMOST,
                        target_x,
                        target_y,
                        overlay_width,
                        overlay_height,
                        SWP_NOACTIVATE | SWP_SHOWWINDOW,
                    );
                }

                let _ = InvalidateRect(hwnd, None, windows::Win32::Foundation::BOOL(0));
                thread::sleep(Duration::from_millis(125));
            }

            let _ = ShowWindow(hwnd, SW_HIDE);
            let _ = DestroyWindow(hwnd);
        }
    });
}

#[cfg(windows)]
pub fn stop_fps_overlay() {
    OVERLAY_RUNNING.store(false, Ordering::SeqCst);

    // Unblock and close active ETW trace handle
    let trace_h = ACTIVE_TRACE_HANDLE.swap(0, Ordering::SeqCst);
    if trace_h != 0 && trace_h != !0 {
        unsafe {
            let _ = CloseTrace(windows::Win32::System::Diagnostics::Etw::PROCESSTRACE_HANDLE { Value: trace_h });
        }
    }

    // Stop active ETW session
    let sess_h = ACTIVE_SESSION_HANDLE.swap(0, Ordering::SeqCst);
    if sess_h != 0 {
        unsafe {
            let session_name = w!("GameFunEtwFpsSession");
            let mut trace_buf = std::mem::zeroed::<TracePropertiesBuffer>();
            trace_buf.props.Wnode.BufferSize = std::mem::size_of::<TracePropertiesBuffer>() as u32;
            let _ = ControlTraceW(
                CONTROLTRACE_HANDLE { Value: sess_h },
                session_name,
                &mut trace_buf.props,
                EVENT_TRACE_CONTROL_STOP,
            );
        }
    }

    SHARED_FPS.store(0, Ordering::Relaxed);
    SHARED_AVG_FPS_TENTHS.store(0, Ordering::Relaxed);
    SHARED_LOW_1_TENTHS.store(0, Ordering::Relaxed);
    SHARED_LOW_01_TENTHS.store(0, Ordering::Relaxed);
    SHARED_FRAMETIME_TENTHS.store(0, Ordering::Relaxed);
    SHARED_STATE.store(FpsTrackingState::Stopped as u8, Ordering::Relaxed);
}

#[cfg(windows)]
pub fn is_fps_overlay_active() -> bool {
    OVERLAY_RUNNING.load(Ordering::SeqCst)
}

#[cfg(windows)]
pub fn get_diagnostics() -> FpsTrackerDiagnostics {
    let state_u8 = SHARED_STATE.load(Ordering::Relaxed);
    let state_str = match state_u8 {
        0 => "INITIALIZING",
        1 => "WAITING_FOR_GAME",
        2 => "WAITING_FOR_PRESENT_EVENTS",
        3 => "TRACKING",
        4 => "PAUSED",
        5 => "NO_PRESENT_EVENTS",
        6 => "ETW_ACCESS_DENIED",
        7 => "ETW_PROVIDER_FAILED",
        8 => "PROCESS_NOT_FOUND",
        9 => "TRACKER_STOPPED",
        _ => "ERROR",
    };

    let pids = TARGET_GAME_PIDS
        .lock()
        .map(|p| p.clone())
        .unwrap_or_default();

    let window_found = find_active_game_window(&pids).is_some();
    let total_samples = TOTAL_SAMPLES_COLLECTED.load(Ordering::Relaxed);

    let mut qpc_freq: i64 = 0;
    unsafe {
        let _ = QueryPerformanceFrequency(&mut qpc_freq);
    }
    if qpc_freq <= 0 {
        qpc_freq = 10_000_000;
    }

    let mut current_qpc: i64 = 0;
    unsafe {
        let _ = QueryPerformanceCounter(&mut current_qpc);
    }

    let last_q = LAST_PRESENT_QPC.load(Ordering::Relaxed);
    let ms_ago = if last_q > 0 {
        ((current_qpc.saturating_sub(last_q as i64) as f64 / qpc_freq as f64) * 1000.0) as f32
    } else {
        -1.0
    };

    let fps = SHARED_FPS.load(Ordering::Relaxed);
    let avg_fps = SHARED_AVG_FPS_TENTHS.load(Ordering::Relaxed) as f32 / 10.0;
    let low1 = SHARED_LOW_1_TENTHS.load(Ordering::Relaxed) as f32 / 10.0;
    let low01 = SHARED_LOW_01_TENTHS.load(Ordering::Relaxed) as f32 / 10.0;
    let ft_tenths = SHARED_FRAMETIME_TENTHS.load(Ordering::Relaxed);
    let ft_ms = ft_tenths as f32 / 10.0;

    let err_raw = SHARED_WIN32_ERROR.load(Ordering::Relaxed);
    let (err_code, err_msg) = if err_raw != 0 {
        let msg = match err_raw {
            5 => "Administrator privileges or Performance Log Users group required to create real-time ETW trace session.".to_string(),
            183 => "Trace session name collision in Windows kernel.".to_string(),
            _ => format!("Windows Win32 error code: {}", err_raw),
        };
        (Some(err_raw), Some(msg))
    } else {
        (None, None)
    };

    FpsTrackerDiagnostics {
        is_active: OVERLAY_RUNNING.load(Ordering::SeqCst),
        state: state_str.to_string(),
        provider: "Microsoft-Windows-DXGI (ETW PresentMon Provider)".to_string(),
        target_pids: pids,
        target_window_found: window_found,
        sample_count: total_samples,
        last_present_ms_ago: ms_ago,
        measured_fps: fps,
        frame_time_ms: ft_ms,
        avg_fps,
        low_1_fps: low1,
        low_01_fps: low01,
        error_code: err_code,
        error_message: err_msg,
    }
}

#[cfg(not(windows))]
pub fn start_fps_overlay(_pids: Vec<u32>, _position: Option<String>) {}
#[cfg(not(windows))]
pub fn stop_fps_overlay() {}
#[cfg(not(windows))]
pub fn is_fps_overlay_active() -> bool { false }
#[cfg(not(windows))]
pub fn get_diagnostics() -> FpsTrackerDiagnostics {
    FpsTrackerDiagnostics {
        is_active: false,
        state: "UNAVAILABLE".to_string(),
        provider: "None".to_string(),
        target_pids: vec![],
        target_window_found: false,
        sample_count: 0,
        last_present_ms_ago: -1.0,
        measured_fps: 0,
        frame_time_ms: 0.0,
        avg_fps: 0.0,
        low_1_fps: 0.0,
        low_01_fps: 0.0,
        error_code: None,
        error_message: None,
    }
}
