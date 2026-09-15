import { GameConfigAdapter, DetectedGameInfo } from "./types";
import { GameSettingField, SettingOptionValue, OptimizationProfileType, HardwareInfo } from "../types";

export class UnityAdapter implements GameConfigAdapter {
  id = "unity_engine";
  name = "Unity Engine Universal Adapter";
  description = "Standard boot.config and graphics tier configuration for Unity engine games";

  matches(game: DetectedGameInfo): boolean {
    const exe = (game.exe_path || "").toLowerCase();
    const name = game.name.toLowerCase();
    const knownUnity = ["subnautica", "hollow knight", "cuphead", "valheim", "cities skylines", "tunic", "outer wilds", "genshin"];
    return knownUnity.some((k) => name.includes(k)) || exe.includes("unitycrashhandler");
  }

  getConfigPaths(game: DetectedGameInfo): string[] {
    const exeFolder = game.exe_path.split(/[\\/]/).slice(0, -1).join("\\");
    const exeName = game.exe_path.split(/[\\/]/).pop()?.replace(/\.exe$/i, "") || "";
    return [
      `${exeFolder}\\${exeName}_Data\\boot.config`,
      `${exeFolder}\\boot.config`,
    ];
  }

  getSettingFields(): GameSettingField[] {
    return [
      {
        id: "gfx-enable-gfx-jobs",
        name: "Multi-Threaded Graphics Jobs",
        category: "graphics",
        description: "Enables multi-threaded rendering command queue",
        defaultValue: 1,
        currentValue: 1,
        options: [
          { label: "Disabled", value: 0 },
          { label: "Enabled (Faster CPU)", value: 1 },
        ],
      },
      {
        id: "wait-for-native-debugger",
        name: "Native Debugger Hook",
        category: "display",
        description: "Bypasses debugger stalls on startup",
        defaultValue: 0,
        currentValue: 0,
        options: [
          { label: "Disabled (Recommended)", value: 0 },
          { label: "Enabled", value: 1 },
        ],
      },
    ];
  }

  parse(rawContent: string): Record<string, SettingOptionValue> {
    const result: Record<string, SettingOptionValue> = {};
    for (const line of rawContent.split(/\r?\n/)) {
      const parts = line.split("=");
      if (parts.length === 2) {
        const k = parts[0].trim();
        const v = parts[1].trim();
        result[k] = !isNaN(Number(v)) ? Number(v) : v;
      }
    }
    return result;
  }

  serialize(originalContent: string, currentValues: Record<string, SettingOptionValue>): string {
    const lines = originalContent.split(/\r?\n/);
    const updated = new Set<string>();
    const modified = lines.map((line) => {
      const parts = line.split("=");
      if (parts.length === 2) {
        const k = parts[0].trim();
        if (k in currentValues) {
          updated.add(k);
          return `${k}=${currentValues[k]}`;
        }
      }
      return line;
    });
    for (const [k, v] of Object.entries(currentValues)) {
      if (!updated.has(k)) modified.push(`${k}=${v}`);
    }
    return modified.join("\n");
  }

  validate(): { valid: boolean; errors: string[] } {
    return { valid: true, errors: [] };
  }

  getProfileRecommendations(
    _profile: OptimizationProfileType,
    _targetFps: number,
    _hardware: HardwareInfo
  ): Record<string, SettingOptionValue> {
    return {
      "gfx-enable-gfx-jobs": 1,
      "wait-for-native-debugger": 0,
    };
  }
}
