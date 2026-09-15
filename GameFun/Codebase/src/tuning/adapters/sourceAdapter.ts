import { GameConfigAdapter, DetectedGameInfo } from "./types";
import { GameSettingField, SettingOptionValue, OptimizationProfileType, HardwareInfo } from "../types";

export class SourceEngineAdapter implements GameConfigAdapter {
  id = "source_engine";
  name = "Source Engine Adapter (Valve)";
  description = "Autoexec and video config tuning for Counter-Strike, Portal, Half-Life 2, Left 4 Dead, and TF2";

  matches(game: DetectedGameInfo): boolean {
    const name = game.name.toLowerCase();
    const exe = (game.exe_path || "").toLowerCase();
    const known = ["counter-strike", "cs:go", "cs2", "portal", "half-life", "team fortress", "left 4 dead", "dota 2", "garry's mod", "gmod", "apex legends"];
    return known.some((k) => name.includes(k)) || exe.includes("hl2.exe") || exe.includes("csgo.exe") || exe.includes("r5apex.exe");
  }

  getConfigPaths(game: DetectedGameInfo): string[] {
    const exeFolder = game.exe_path.split(/[\\/]/).slice(0, -1).join("\\");
    return [
      `${exeFolder}\\cfg\\autoexec.cfg`,
      `${exeFolder}\\game\\csgo\\cfg\\autoexec.cfg`,
      `${exeFolder}\\r5apex\\cfg\\autoexec.cfg`,
    ];
  }

  getSettingFields(): GameSettingField[] {
    return [
      {
        id: "fps_max",
        name: "Max In-Game FPS Cap",
        category: "display",
        description: "Source engine internal FPS limiter (0 = uncapped)",
        defaultValue: 0,
        currentValue: 0,
        options: [
          { label: "Uncapped (0)", value: 0 },
          { label: "60 FPS", value: 60 },
          { label: "144 FPS", value: 144 },
          { label: "240 FPS", value: 240 },
          { label: "300 FPS", value: 300 },
        ],
      },
      {
        id: "mat_queue_mode",
        name: "Multi-Core Threading Mode",
        category: "graphics",
        description: "Directs engine thread dispatcher (-1=default, 2=multi-threaded queue)",
        defaultValue: 2,
        currentValue: 2,
        options: [
          { label: "Default (-1)", value: -1 },
          { label: "Multi-Threaded / Fast (2)", value: 2 },
        ],
      },
      {
        id: "r_dynamic",
        name: "Dynamic Lighting (Flashes & Explosions)",
        category: "graphics",
        description: "Real-time muzzle flashes and explosion illumination",
        defaultValue: 1,
        currentValue: 1,
        options: [
          { label: "Disabled (Max FPS)", value: 0 },
          { label: "Enabled", value: 1 },
        ],
      },
    ];
  }

  parse(rawContent: string): Record<string, SettingOptionValue> {
    const result: Record<string, SettingOptionValue> = {};
    for (const line of rawContent.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("//")) continue;
      const parts = trimmed.split(/\s+/);
      if (parts.length >= 2) {
        const k = parts[0].replace(/["']/g, "");
        const v = parts[1].replace(/["']/g, "");
        result[k] = !isNaN(Number(v)) ? Number(v) : v;
      }
    }
    return result;
  }

  serialize(originalContent: string, currentValues: Record<string, SettingOptionValue>): string {
    const lines = originalContent.split(/\r?\n/);
    const updated = new Set<string>();
    const modified = lines.map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("//")) return line;
      const parts = trimmed.split(/\s+/);
      if (parts.length >= 2) {
        const k = parts[0].replace(/["']/g, "");
        if (k in currentValues) {
          updated.add(k);
          return `${k} "${currentValues[k]}"`;
        }
      }
      return line;
    });
    for (const [k, v] of Object.entries(currentValues)) {
      if (!updated.has(k)) modified.push(`${k} "${v}"`);
    }
    return modified.join("\n");
  }

  validate(): { valid: boolean; errors: string[] } {
    return { valid: true, errors: [] };
  }

  getProfileRecommendations(
    profile: OptimizationProfileType,
    targetFps: number,
    _hardware: HardwareInfo
  ): Record<string, SettingOptionValue> {
    switch (profile) {
      case "quality":
        return {
          fps_max: targetFps > 0 ? targetFps : 0,
          mat_queue_mode: 2,
          r_dynamic: 1,
        };
      case "balanced":
      case "performance":
        return {
          fps_max: targetFps > 0 ? targetFps : 0,
          mat_queue_mode: 2,
          r_dynamic: 0,
        };
      case "custom":
      default:
        return {};
    }
  }
}
