import { GameConfigAdapter, DetectedGameInfo } from "./types";
import { GameSettingField, SettingOptionValue, OptimizationProfileType, HardwareInfo } from "../types";

export class GodOfWarAdapter implements GameConfigAdapter {
  id = "godofwar";
  name = "God of War (2018) Adapter";
  description = "Original, Enhanced, and Ultra settings tuning for God of War";

  matches(game: DetectedGameInfo): boolean {
    const name = game.name.toLowerCase();
    const exe = (game.exe_path || "").toLowerCase();
    return name.includes("god of war") || exe.includes("gow") || game.store_game_id === "1593500";
  }

  getConfigPaths(_game: DetectedGameInfo): string[] {
    return [
      "%USERPROFILE%\\Saved Games\\God of War\\settings.ini",
      "%LOCALAPPDATA%\\God of War\\settings.ini",
      "C:\\Users\\%USERNAME%\\Saved Games\\God of War\\settings.ini",
    ];
  }

  getSettingFields(): GameSettingField[] {
    return [
      {
        id: "TextureQuality",
        name: "Texture Quality",
        category: "graphics",
        description: "Geometry and armor textures (Original = PS4 baseline, High/Ultra = PC enhanced)",
        defaultValue: "Original",
        currentValue: "Original",
        options: [
          { label: "Original (PS4)", value: "Original" },
          { label: "High", value: "High" },
          { label: "Ultra", value: "Ultra" },
        ],
      },
      {
        id: "Shadows",
        name: "Shadow Quality",
        category: "graphics",
        description: "Directional contact shadows and resolution",
        defaultValue: "Original",
        currentValue: "Original",
        options: [
          { label: "Original", value: "Original" },
          { label: "High", value: "High" },
          { label: "Ultra", value: "Ultra" },
        ],
      },
      {
        id: "Atmospherics",
        name: "Atmospherics Quality",
        category: "graphics",
        description: "Volumetric Realm lighting, snow particles, and dust",
        defaultValue: "Original",
        currentValue: "Original",
        options: [
          { label: "Original", value: "Original" },
          { label: "High", value: "High" },
          { label: "Ultra", value: "Ultra" },
        ],
      },
      {
        id: "Reflections",
        name: "Reflections Quality",
        category: "graphics",
        description: "Lake of Nine and ice surface reflection precision",
        defaultValue: "Original",
        currentValue: "Original",
        options: [
          { label: "Original", value: "Original" },
          { label: "High", value: "High" },
          { label: "Ultra", value: "Ultra" },
        ],
      },
      {
        id: "DLSS",
        name: "DLSS Super Resolution",
        category: "upscaling",
        description: "AI Temporal Upscaling",
        defaultValue: "Quality",
        currentValue: "Quality",
        vendorRequirement: "nvidia",
        options: [
          { label: "Off", value: "Off" },
          { label: "Quality", value: "Quality" },
          { label: "Balanced", value: "Balanced" },
          { label: "Performance", value: "Performance" },
        ],
      },
    ];
  }

  parse(rawContent: string): Record<string, SettingOptionValue> {
    const result: Record<string, SettingOptionValue> = {};
    const lines = rawContent.split(/\r?\n/);
    for (const line of lines) {
      const eqIdx = line.indexOf("=");
      if (eqIdx > 0 && !line.trim().startsWith("[")) {
        result[line.substring(0, eqIdx).trim()] = line.substring(eqIdx + 1).trim();
      }
    }
    return result;
  }

  serialize(originalContent: string, currentValues: Record<string, SettingOptionValue>): string {
    const lines = originalContent.split(/\r?\n/);
    const modified = lines.map((line) => {
      const eqIdx = line.indexOf("=");
      if (eqIdx > 0 && !line.trim().startsWith("[")) {
        const k = line.substring(0, eqIdx).trim();
        if (k in currentValues) return `${k}=${currentValues[k]}`;
      }
      return line;
    });
    return modified.join("\n");
  }

  validate(): { valid: boolean; errors: string[] } {
    return { valid: true, errors: [] };
  }

  getProfileRecommendations(
    profile: OptimizationProfileType,
    _targetFps: number,
    hardware: HardwareInfo
  ): Record<string, SettingOptionValue> {
    const isNvidia = hardware.primary_gpu.vendor === "nvidia";
    const tier = hardware.performance_tier;

    switch (profile) {
      case "quality":
        return {
          TextureQuality: tier === "enthusiast" || tier === "high" ? "Ultra" : "High",
          Shadows: "Ultra",
          Atmospherics: "Ultra",
          Reflections: "Ultra",
          DLSS: isNvidia ? "Quality" : "Off",
        };
      case "balanced":
        return {
          TextureQuality: "High",
          Shadows: "Original",
          Atmospherics: "Original",
          Reflections: "Original",
          DLSS: isNvidia ? "Quality" : "Off",
        };
      case "performance":
        return {
          TextureQuality: "Original",
          Shadows: "Original",
          Atmospherics: "Original",
          Reflections: "Original",
          DLSS: isNvidia ? "Performance" : "Off",
        };
      case "custom":
      default:
        return {};
    }
  }
}
