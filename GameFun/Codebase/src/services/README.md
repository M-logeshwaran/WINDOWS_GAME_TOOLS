# 🔊 `src/services/` — UI Audio Engine

> **Navigation:** [← Repository Root](../../../../README.md) • [← `src/`](../README.md)

Contains GameFun's dedicated audio subsystem for crisp, console-style UI feedback sounds (navigation ticks, tab swooshes, game launch chimes, error alerts, notifications, and startup tones).

---

## 📁 File Purpose

| File | Lines | Key Exports |
| :--- | :---: | :--- |
| `audioEngine.ts` | ~508 | `SoundEventKey`, `SOUND_EVENTS`, `AudioEngineSettings`, `AudioEngine`, singleton `audioEngine` |

### Supported Sound Events (`SOUND_EVENTS`)

| Event Key | When It Plays |
| :--- | :--- |
| `nav` | Moving controller/keyboard focus between tiles or menu items |
| `switch` | Changing main tabs, filters, or sub-sections |
| `launch` | Starting a game or store launcher |
| `error` | Validation error or failed game launch |
| `notification` | Toast updates (backup finished, controller connected, etc.) |
| `startup` | Opening GameFun |

---

## 🎛️ Custom Sound Packs (How It Works)

Because browsers block direct `file://` audio loading inside Tauri webviews for security, `audioEngine.ts` invokes the Rust command **`read_audio_file_as_data_url`** to safely load a user-chosen local `.wav`, `.mp3`, or `.ogg` file as a data URL — falling back seamlessly to built-in synthesized **Web Audio API** tones when no custom clip is configured.
