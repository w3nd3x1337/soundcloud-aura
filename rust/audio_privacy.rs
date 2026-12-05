use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

#[derive(Debug, Clone)]
struct EndpointInfo {
    id: String,
    name: String,
    is_default: bool,
    is_virtual: bool,
    is_silent_carrier: bool,
    is_physical_headset: bool,
}

#[derive(Debug, Clone)]
struct ActiveBridgeInfo {
    carrier_id: String,
    carrier_name: String,
    target_id: String,
    target_name: String,
    original_default_id: String,
    sample_rate: u32,
    channels: u16,
}

struct BridgeRuntime {
    running: Arc<AtomicBool>,
    handle: Option<JoinHandle<()>>,
    info: ActiveBridgeInfo,
}

pub struct AudioPrivacyManager {
    active: Mutex<Option<BridgeRuntime>>,
}

impl AudioPrivacyManager {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            active: Mutex::new(None),
        })
    }

    pub fn get_status(&self) -> Value {
        let (bridge_running, active_info) = {
            let mut guard = self.active.lock().unwrap_or_else(|e| e.into_inner());
            let still_alive = guard
                .as_ref()
                .map(|r| r.running.load(Ordering::SeqCst))
                .unwrap_or(false);
            if !still_alive {
                if let Some(mut rt) = guard.take() {
                    if let Some(h) = rt.handle.take() {
                        let _ = h.join();
                    }
                }
            }
            match guard.as_ref() {
                Some(rt) => (true, Some(rt.info.clone())),
                None => (false, None),
            }
        };

        let (endpoints, default_id) = list_audio_endpoints();
        let target = pick_best_target(&endpoints, "");
        let carrier = target.as_ref().and_then(|t| pick_best_carrier(&endpoints, &t.id));

        let mut default_name = String::new();
        let mut default_is_virtual = false;
        for ep in &endpoints {
            if ep.is_default {
                default_name = ep.name.clone();
                default_is_virtual = ep.is_virtual;
                break;
            }
        }
        let _ = default_id;

        let external_mixer_running = if default_is_virtual {
            check_external_mixer_running()
        } else {
            false
        };

        let isolation_active = bridge_running || (default_is_virtual && external_mixer_running);

        let capture_channel_name = if let Some(ref info) = active_info {
            info.carrier_name.clone()
        } else if isolation_active {
            default_name.clone()
        } else {
            String::new()
        };

        let recommended_physical = if let Some(ref info) = active_info {
            info.target_name.clone()
        } else {
            target.as_ref().map(|t| t.name.clone()).unwrap_or_default()
        };

        let carrier_device = if let Some(ref info) = active_info {
            info.carrier_name.clone()
        } else {
            carrier.as_ref().map(|c| c.name.clone()).unwrap_or_default()
        };

        let can_build_bridge = cfg!(windows) && target.is_some() && carrier.is_some();
        let playback_endpoints: Vec<String> = endpoints.into_iter().map(|e| e.name).collect();

        json!({
            "defaultDevice": default_name,
            "bridgeRunning": bridge_running,
            "isolationActive": isolation_active,
            "virtualMixerActive": isolation_active,
            "virtualMixerName": capture_channel_name,
            "canBuildBridge": can_build_bridge,
            "carrierDevice": carrier_device,
            "recommendedPhysicalDevice": recommended_physical,
            "playbackEndpoints": playback_endpoints
        })
    }

    pub fn start_builtin_isolation(&self, preferred_target: &str) -> Value {
        {
            let guard = self.active.lock().unwrap_or_else(|e| e.into_inner());
            if let Some(rt) = guard.as_ref() {
                if rt.running.load(Ordering::SeqCst) {
                    drop(guard);
                    return json!({
                        "ok": true,
                        "mode": "builtin-bridge",
                        "status": self.get_status()
                    });
                }
            }
        }

        let before = self.get_status();
        let before_iso = before
            .get("isolationActive")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let before_bridge = before
            .get("bridgeRunning")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        if before_iso && !before_bridge {
            return json!({
                "ok": true,
                "mode": "existing-virtual",
                "status": before
            });
        }

        #[cfg(not(windows))]
        {
            let _ = preferred_target;
            return json!({
                "ok": false,
                "error": "Встроенный аудиомост поддерживается только на Windows",
                "status": before
            });
        }

        #[cfg(windows)]
        {
            let (endpoints, default_id) = list_audio_endpoints();
            let Some(target) = pick_best_target(&endpoints, preferred_target) else {
                return json!({
                    "ok": false,
                    "error": "Не найдено физическое аудиоустройство для вывода музыки",
                    "status": self.get_status()
                });
            };
            let Some(carrier) = pick_best_carrier(&endpoints, &target.id) else {
                return json!({
                    "ok": false,
                    "error": "Не найдено второго аудиоканала для создания виртуального моста",
                    "status": self.get_status()
                });
            };
            if target.id.eq_ignore_ascii_case(&carrier.id) {
                return json!({
                    "ok": false,
                    "error": "Не найдено второго аудиоканала для создания виртуального моста",
                    "status": self.get_status()
                });
            }

            let original_default_id = if !default_id.is_empty()
                && !default_id.eq_ignore_ascii_case(&carrier.id)
            {
                default_id
            } else {
                target.id.clone()
            };

            let running = Arc::new(AtomicBool::new(true));
            let running_clone = Arc::clone(&running);
            let (tx, rx) = std::sync::mpsc::channel::<Result<ActiveBridgeInfo, String>>();

            let carrier_clone = carrier.clone();
            let target_clone = target.clone();
            let orig_clone = original_default_id.clone();

            let handle = thread::spawn(move || {
                run_wasapi_bridge_thread(
                    running_clone,
                    carrier_clone,
                    target_clone,
                    orig_clone,
                    tx,
                );
            });

            match rx.recv_timeout(Duration::from_secs(4)) {
                Ok(Ok(info)) => {
                    let bridge_json = json!({
                        "ok": true,
                        "carrierId": info.carrier_id,
                        "carrierName": info.carrier_name,
                        "targetId": info.target_id,
                        "targetName": info.target_name,
                        "originalDefaultId": info.original_default_id,
                        "sampleRate": info.sample_rate,
                        "channels": info.channels
                    });
                    {
                        let mut guard = self.active.lock().unwrap_or_else(|e| e.into_inner());
                        *guard = Some(BridgeRuntime {
                            running,
                            handle: Some(handle),
                            info,
                        });
                    }
                    json!({
                        "ok": true,
                        "mode": "builtin-bridge",
                        "bridge": bridge_json,
                        "status": self.get_status()
                    })
                }
                Ok(Err(err)) => {
                    running.store(false, Ordering::SeqCst);
                    let _ = handle.join();
                    json!({
                        "ok": false,
                        "error": err,
                        "status": self.get_status()
                    })
                }
                Err(_) => {
                    running.store(false, Ordering::SeqCst);
                    json!({
                        "ok": false,
                        "error": "Таймаут запуска аудиоканала AuraCloud",
                        "status": self.get_status()
                    })
                }
            }
        }
    }

    pub fn stop_builtin_isolation(&self) -> Value {
        let runtime = {
            let mut guard = self.active.lock().unwrap_or_else(|e| e.into_inner());
            guard.take()
        };
        if let Some(mut rt) = runtime {
            rt.running.store(false, Ordering::SeqCst);
            if let Some(h) = rt.handle.take() {
                let _ = h.join();
            }
            #[cfg(windows)]
            {
                let _ = set_default_playback(&rt.info.original_default_id);
            }
        }
        json!({
            "ok": true,
            "status": self.get_status()
        })
    }
}

impl Drop for AudioPrivacyManager {
    fn drop(&mut self) {
        let _ = self.stop_builtin_isolation();
    }
}

fn contains_any(haystack: &str, needles: &[&str]) -> bool {
    let low = haystack.to_lowercase();
    needles.iter().any(|n| low.contains(n))
}

fn pick_best_target(endpoints: &[EndpointInfo], preferred: &str) -> Option<EndpointInfo> {
    if !preferred.is_empty() {
        let pref_low = preferred.to_lowercase();
        for ep in endpoints {
            if ep.id.eq_ignore_ascii_case(preferred) || ep.name.to_lowercase().contains(&pref_low) {
                return Some(ep.clone());
            }
        }
    }
    if let Some(ep) = endpoints.iter().find(|e| e.is_default && !e.is_virtual) {
        return Some(ep.clone());
    }
    if let Some(ep) = endpoints.iter().find(|e| e.is_physical_headset) {
        return Some(ep.clone());
    }
    if let Some(ep) = endpoints
        .iter()
        .find(|e| !e.is_virtual && !e.is_silent_carrier)
    {
        return Some(ep.clone());
    }
    if let Some(ep) = endpoints.iter().find(|e| !e.is_virtual) {
        return Some(ep.clone());
    }
    endpoints.first().cloned()
}

fn pick_best_carrier(endpoints: &[EndpointInfo], target_id: &str) -> Option<EndpointInfo> {
    // Priority 1: Native Windows silent digital endpoint (S/PDIF / Digital Output)
    if let Some(ep) = endpoints.iter().find(|e| {
        !e.id.eq_ignore_ascii_case(target_id) && e.is_silent_carrier && !e.is_virtual
    }) {
        return Some(ep.clone());
    }
    // Priority 2: Any existing virtual audio driver (FxSound / VB-Cable / Sonar / Steam)
    if let Some(ep) = endpoints
        .iter()
        .find(|e| !e.id.eq_ignore_ascii_case(target_id) && e.is_virtual)
    {
        return Some(ep.clone());
    }
    // Priority 3: Any other secondary playback endpoint (e.g. HDMI monitor audio)
    endpoints
        .iter()
        .find(|e| !e.id.eq_ignore_ascii_case(target_id))
        .cloned()
}

// =========================================================================
// Native Windows COM / WASAPI Loopback Bridge & PolicyConfig Implementation
// =========================================================================

#[cfg(windows)]
mod win_wasapi {
    use super::*;
    use std::ffi::c_void;
    use windows::Win32::Foundation::{CloseHandle, PROPERTYKEY};
    use windows::Win32::Media::Audio::{
        eConsole, eCommunications, eMultimedia, eRender, IAudioCaptureClient, IAudioClient,
        IAudioRenderClient, IMMDevice, IMMDeviceEnumerator, MMDeviceEnumerator,
        AUDCLNT_BUFFERFLAGS_SILENT, AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM,
        AUDCLNT_STREAMFLAGS_LOOPBACK, AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY, DEVICE_STATE_ACTIVE,
        WAVEFORMATEX,
    };
    use windows::Win32::System::Com::StructuredStorage::PropVariantClear;
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL,
        COINIT_MULTITHREADED, STGM_READ,
    };
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows_core::{GUID, HRESULT, IUnknown, IUnknown_Vtbl, PCWSTR};

    // Undocumented Windows IPolicyConfig interface for switching Default Playback Device
    const CLSID_POLICY_CONFIG_CLIENT: GUID =
        GUID::from_u128(0x870AF99C_171D_4F9E_AF0D_E63DF40C2BC9);

    #[windows_core::interface("F8679F50-850A-41CF-9C72-430F290290C8")]
    unsafe trait IPolicyConfig: IUnknown {
        fn get_mix_format(&self, device_name: PCWSTR, format: *mut *mut c_void) -> HRESULT;
        fn get_device_format(
            &self,
            device_name: PCWSTR,
            default: i32,
            format: *mut *mut c_void,
        ) -> HRESULT;
        fn reset_device_format(&self, device_name: PCWSTR) -> HRESULT;
        fn set_device_format(
            &self,
            device_name: PCWSTR,
            endpoint_format: *const c_void,
            mix_format: *const c_void,
        ) -> HRESULT;
        fn get_processing_period(
            &self,
            device_name: PCWSTR,
            default: i32,
            default_period: *mut i64,
            min_period: *mut i64,
        ) -> HRESULT;
        fn set_processing_period(&self, device_name: PCWSTR, period: *const i64) -> HRESULT;
        fn get_share_mode(&self, device_name: PCWSTR, mode: *mut c_void) -> HRESULT;
        fn set_share_mode(&self, device_name: PCWSTR, mode: *const c_void) -> HRESULT;
        fn get_property_value(
            &self,
            device_name: PCWSTR,
            fx_store: i32,
            key: *const PROPERTYKEY,
            val: *mut c_void,
        ) -> HRESULT;
        fn set_property_value(
            &self,
            device_name: PCWSTR,
            fx_store: i32,
            key: *const PROPERTYKEY,
            val: *const c_void,
        ) -> HRESULT;
        fn set_default_endpoint(&self, device_name: PCWSTR, role: i32) -> HRESULT;
        fn set_endpoint_visibility(&self, device_name: PCWSTR, visible: i32) -> HRESULT;
    }

    const PKEY_DEVICE_FRIENDLY_NAME: PROPERTYKEY = PROPERTYKEY {
        fmtid: GUID::from_u128(0xa45c254e_df1c_4efd_8020_67d146a850e0),
        pid: 14,
    };

    const VIRTUAL_KEYS: &[&str] = &[
        "fxsound",
        "voicemeeter",
        "vb-audio",
        "cable input",
        "steelseries sonar",
        "wave link",
        "elgato",
        "virtual audio",
        "steam streaming",
    ];
    const SILENT_CARRIER_KEYS: &[&str] = &[
        "fxsound",
        "voicemeeter",
        "vb-audio",
        "cable input",
        "steelseries sonar",
        "wave link",
        "virtual audio",
        "steam streaming",
        "s/pdif",
        "digital audio",
        "digital output",
    ];
    const HEADSET_KEYS: &[&str] = &[
        "headset",
        "headphone",
        "earphone",
        "g435",
        "arctis",
        "hyperx",
        "razer",
        "logitech",
        "airpods",
        "наушник",
        "гарнитур",
    ];

    fn get_friendly_name(dev: &IMMDevice) -> String {
        unsafe {
            let Ok(store) = dev.OpenPropertyStore(STGM_READ) else {
                return String::new();
            };
            let Ok(mut val) = store.GetValue(&PKEY_DEVICE_FRIENDLY_NAME) else {
                return String::new();
            };
            let s = val.to_string();
            let _ = PropVariantClear(&mut val);
            s
        }
    }

    pub fn list_audio_endpoints() -> (Vec<EndpointInfo>, String) {
        let mut list = Vec::new();
        let mut default_id = String::new();

        unsafe {
            let hr_init = CoInitializeEx(None, COINIT_MULTITHREADED);
            if let Ok(enumerator) =
                CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL)
            {
                if let Ok(def_dev) = enumerator.GetDefaultAudioEndpoint(eRender, eConsole) {
                    if let Ok(pwstr) = def_dev.GetId() {
                        if let Ok(s) = pwstr.to_string() {
                            default_id = s;
                        }
                        CoTaskMemFree(Some(pwstr.0 as *const c_void));
                    }
                }

                if let Ok(coll) = enumerator.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE) {
                    if let Ok(count) = coll.GetCount() {
                        for i in 0..count {
                            let Ok(dev) = coll.Item(i) else {
                                continue;
                            };
                            let Ok(pwstr) = dev.GetId() else {
                                continue;
                            };
                            let id = pwstr.to_string().unwrap_or_default();
                            CoTaskMemFree(Some(pwstr.0 as *const c_void));
                            let name = get_friendly_name(&dev);
                            if name.is_empty() {
                                continue;
                            }
                            let is_virtual = contains_any(&name, VIRTUAL_KEYS);
                            let is_silent_carrier = contains_any(&name, SILENT_CARRIER_KEYS);
                            let is_physical_headset =
                                !is_virtual && contains_any(&name, HEADSET_KEYS);
                            list.push(EndpointInfo {
                                is_default: id.eq_ignore_ascii_case(&default_id),
                                id,
                                name,
                                is_virtual,
                                is_silent_carrier,
                                is_physical_headset,
                            });
                        }
                    }
                }
            }
            if hr_init.is_ok() {
                CoUninitialize();
            }
        }
        (list, default_id)
    }

    pub fn set_default_playback(device_id: &str) -> bool {
        if device_id.is_empty() {
            return false;
        }
        let wide: Vec<u16> = device_id.encode_utf16().chain(std::iter::once(0)).collect();
        unsafe {
            let hr_init = CoInitializeEx(None, COINIT_MULTITHREADED);
            let ok = match CoCreateInstance::<_, IPolicyConfig>(
                &CLSID_POLICY_CONFIG_CLIENT,
                None,
                CLSCTX_ALL,
            ) {
                Ok(policy) => {
                    let hr0 = policy.set_default_endpoint(PCWSTR(wide.as_ptr()), eConsole.0);
                    let hr1 = policy.set_default_endpoint(PCWSTR(wide.as_ptr()), eMultimedia.0);
                    let hr2 =
                        policy.set_default_endpoint(PCWSTR(wide.as_ptr()), eCommunications.0);
                    hr0.is_ok() || hr1.is_ok() || hr2.is_ok()
                }
                Err(_) => false,
            };
            if hr_init.is_ok() {
                CoUninitialize();
            }
            ok
        }
    }

    pub fn check_external_mixer_running() -> bool {
        unsafe {
            let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
                return false;
            };
            let mut entry = PROCESSENTRY32W {
                dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
                ..Default::default()
            };
            let mut found = false;
            if Process32FirstW(snap, &mut entry).is_ok() {
                loop {
                    let len = entry
                        .szExeFile
                        .iter()
                        .position(|&c| c == 0)
                        .unwrap_or(entry.szExeFile.len());
                    let name = String::from_utf16_lossy(&entry.szExeFile[..len]).to_lowercase();
                    if name.contains("fxsound")
                        || name.contains("voicemeeter")
                        || name.contains("steelseriessonar")
                    {
                        found = true;
                        break;
                    }
                    if Process32NextW(snap, &mut entry).is_err() {
                        break;
                    }
                }
            }
            let _ = CloseHandle(snap);
            found
        }
    }

    struct RestoreGuard {
        original_default_id: String,
        active: bool,
    }

    impl Drop for RestoreGuard {
        fn drop(&mut self) {
            if self.active && !self.original_default_id.is_empty() {
                let _ = set_default_playback(&self.original_default_id);
            }
        }
    }

    pub fn run_wasapi_bridge_thread(
        running: Arc<AtomicBool>,
        carrier: EndpointInfo,
        target: EndpointInfo,
        original_default_id: String,
        tx: std::sync::mpsc::Sender<Result<ActiveBridgeInfo, String>>,
    ) {
        unsafe {
            let hr_init = CoInitializeEx(None, COINIT_MULTITHREADED);
            let mut restore_guard = RestoreGuard {
                original_default_id: original_default_id.clone(),
                active: false,
            };

            let res: Result<(), String> = (|| {
                let enumerator: IMMDeviceEnumerator =
                    CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                        .map_err(|e| format!("MMDeviceEnumerator failed: {e}"))?;

                let carrier_w: Vec<u16> = carrier
                    .id
                    .encode_utf16()
                    .chain(std::iter::once(0))
                    .collect();
                let target_w: Vec<u16> = target
                    .id
                    .encode_utf16()
                    .chain(std::iter::once(0))
                    .collect();

                let carrier_dev = enumerator
                    .GetDevice(PCWSTR(carrier_w.as_ptr()))
                    .map_err(|e| format!("Carrier GetDevice failed: {e}"))?;
                let target_dev = enumerator
                    .GetDevice(PCWSTR(target_w.as_ptr()))
                    .map_err(|e| format!("Target GetDevice failed: {e}"))?;

                // 1. Activate carrier loopback capture client & read mix format
                let capture_client: IAudioClient = carrier_dev
                    .Activate(CLSCTX_ALL, None)
                    .map_err(|e| format!("Carrier activate failed: {e}"))?;
                let p_mix_format = capture_client
                    .GetMixFormat()
                    .map_err(|e| format!("GetMixFormat failed: {e}"))?;
                if p_mix_format.is_null() {
                    return Err("GetMixFormat returned null".into());
                }
                let wf: WAVEFORMATEX = *p_mix_format;
                let block_align = wf.nBlockAlign as usize;

                // Ensure p_mix_format is always freed
                struct FormatGuard(*mut WAVEFORMATEX);
                impl Drop for FormatGuard {
                    fn drop(&mut self) {
                        unsafe {
                            if !self.0.is_null() {
                                CoTaskMemFree(Some(self.0 as *const c_void));
                            }
                        }
                    }
                }
                let _fmt_guard = FormatGuard(p_mix_format);

                // 2. Open silent keepalive render stream on carrier so loopback clock stays crisp
                let mut keepalive_client: Option<IAudioClient> = None;
                let mut keepalive_render: Option<IAudioRenderClient> = None;
                let mut keepalive_buf_size: u32 = 0;

                if let Ok(kc) = carrier_dev.Activate::<IAudioClient>(CLSCTX_ALL, None) {
                    if kc
                        .Initialize(
                            AUDCLNT_SHAREMODE_SHARED,
                            0,
                            1_000_000,
                            0,
                            p_mix_format,
                            None,
                        )
                        .is_ok()
                    {
                        if let Ok(kr) = kc.GetService::<IAudioRenderClient>() {
                            if let Ok(ka_frames) = kc.GetBufferSize() {
                                keepalive_buf_size = ka_frames;
                                if kr.GetBuffer(ka_frames).is_ok() {
                                    let _ = kr.ReleaseBuffer(
                                        ka_frames,
                                        AUDCLNT_BUFFERFLAGS_SILENT.0 as u32,
                                    );
                                }
                                let _ = kc.Start();
                                keepalive_client = Some(kc);
                                keepalive_render = Some(kr);
                            }
                        }
                    }
                }

                // 3. Initialize WASAPI Loopback capture on Carrier (40ms buffer)
                capture_client
                    .Initialize(
                        AUDCLNT_SHAREMODE_SHARED,
                        AUDCLNT_STREAMFLAGS_LOOPBACK,
                        400_000,
                        0,
                        p_mix_format,
                        None,
                    )
                    .map_err(|e| format!("Loopback Initialize failed: {e}"))?;
                let capture: IAudioCaptureClient = capture_client
                    .GetService()
                    .map_err(|e| format!("GetService IAudioCaptureClient failed: {e}"))?;

                // 4. Initialize shared-mode Render on physical Headset with AUTOCONVERTPCM
                let render_client: IAudioClient = target_dev
                    .Activate(CLSCTX_ALL, None)
                    .map_err(|e| format!("Target activate failed: {e}"))?;
                render_client
                    .Initialize(
                        AUDCLNT_SHAREMODE_SHARED,
                        AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM | AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY,
                        500_000,
                        0,
                        p_mix_format,
                        None,
                    )
                    .map_err(|e| format!("Target Render Initialize failed: {e}"))?;
                let render_buf_frames = render_client
                    .GetBufferSize()
                    .map_err(|e| format!("Render GetBufferSize failed: {e}"))?;
                let render: IAudioRenderClient = render_client
                    .GetService()
                    .map_err(|e| format!("GetService IAudioRenderClient failed: {e}"))?;

                render_client
                    .Start()
                    .map_err(|e| format!("Render Start failed: {e}"))?;
                capture_client
                    .Start()
                    .map_err(|e| format!("Capture Start failed: {e}"))?;

                // 5. Switch Windows Default Playback Device to Silent Carrier Channel
                if !set_default_playback(&carrier.id) {
                    let _ = capture_client.Stop();
                    let _ = render_client.Stop();
                    if let Some(ref kc) = keepalive_client {
                        let _ = kc.Stop();
                    }
                    return Err("SetDefaultEndpoint failed".into());
                }
                restore_guard.active = true;

                let info = ActiveBridgeInfo {
                    carrier_id: carrier.id.clone(),
                    carrier_name: carrier.name.clone(),
                    target_id: target.id.clone(),
                    target_name: target.name.clone(),
                    original_default_id: original_default_id.clone(),
                    sample_rate: wf.nSamplesPerSec,
                    channels: wf.nChannels,
                };
                let _ = tx.send(Ok(info));

                // Real-time low-latency PCM pass-through loop!
                while running.load(Ordering::SeqCst) {
                    if let (Some(ref kc), Some(ref kr)) = (&keepalive_client, &keepalive_render) {
                        if keepalive_buf_size > 0 {
                            if let Ok(ka_pad) = kc.GetCurrentPadding() {
                                if keepalive_buf_size > ka_pad {
                                    let ka_avail = keepalive_buf_size - ka_pad;
                                    if ka_avail > 0 && kr.GetBuffer(ka_avail).is_ok() {
                                        let _ = kr.ReleaseBuffer(
                                            ka_avail,
                                            AUDCLNT_BUFFERFLAGS_SILENT.0 as u32,
                                        );
                                    }
                                }
                            }
                        }
                    }

                    while running.load(Ordering::SeqCst) {
                        let Ok(pkt_len) = capture.GetNextPacketSize() else {
                            break;
                        };
                        if pkt_len == 0 {
                            break;
                        }
                        let mut cap_data: *mut u8 = std::ptr::null_mut();
                        let mut frames_read: u32 = 0;
                        let mut flags: u32 = 0;
                        if capture
                            .GetBuffer(&mut cap_data, &mut frames_read, &mut flags, None, None)
                            .is_err()
                        {
                            break;
                        }

                        if frames_read > 0 {
                            if let Ok(padding) = render_client.GetCurrentPadding() {
                                let avail = render_buf_frames.saturating_sub(padding);
                                let to_write = frames_read.min(avail);
                                if to_write > 0 {
                                    if let Ok(ren_data) = render.GetBuffer(to_write) {
                                        if (flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32) != 0 {
                                            let _ = render.ReleaseBuffer(
                                                to_write,
                                                AUDCLNT_BUFFERFLAGS_SILENT.0 as u32,
                                            );
                                        } else {
                                            std::ptr::copy_nonoverlapping(
                                                cap_data,
                                                ren_data,
                                                (to_write as usize) * block_align,
                                            );
                                            let _ = render.ReleaseBuffer(to_write, 0);
                                        }
                                    }
                                }
                            }
                        }
                        let _ = capture.ReleaseBuffer(frames_read);
                    }

                    thread::sleep(Duration::from_millis(4));
                }

                let _ = capture_client.Stop();
                let _ = render_client.Stop();
                if let Some(ref kc) = keepalive_client {
                    let _ = kc.Stop();
                }
                Ok(())
            })();

            if let Err(err) = res {
                let _ = tx.send(Err(err));
            }
            drop(restore_guard);
            running.store(false, Ordering::SeqCst);
            if hr_init.is_ok() {
                CoUninitialize();
            }
        }
    }
}

#[cfg(windows)]
use win_wasapi::{
    check_external_mixer_running, list_audio_endpoints, run_wasapi_bridge_thread,
    set_default_playback,
};

#[cfg(not(windows))]
fn list_audio_endpoints() -> (Vec<EndpointInfo>, String) {
    (Vec::new(), String::new())
}

#[cfg(not(windows))]
fn check_external_mixer_running() -> bool {
    false
}
