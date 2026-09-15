import { GameConfigAdapter, DetectedGameInfo } from "./types";
import { GameSettingField, SettingOptionValue, OptimizationProfileType, HardwareInfo } from "../types";

export class SpidermanAdapter implements GameConfigAdapter {
  id = "spiderman";
  name = "Marvel's Spider-Man Remastered Adapter";
  description = "Display, Ray-Traced Reflections, Object Range, and DLSS/FSR settings for Marvel's Spider-Man";

  matches(game: DetectedGameInfo): boolean {
    const name = game.name.toLowerCase();
    const exe = (game.exe_path || "").toLowerCase();
    return (
      name.includes("spider-man") ||
      name.includes("spiderman") ||
      name.includes("miles morales") ||
      exe.includes("spider-man") ||
      game.store_game_id === "1817070" ||
      game.store_game_id === "1817190"
    );
  }

  getConfigPaths(_game: DetectedGameInfo): string[] {
    return [
      "%USERPROFILE%\\Documents\\Marvel's Spider-Man Remastered\\settings.ini",
      "%USERPROFILE%\\Documents\\Marvel's Spider-Man Miles Morales\\settings.ini",
      "C:\\Users\\%USERNAME%\\Documents\\Marvel's Spider-Man Remastered\\settings.ini",
    ];
  }

  getSettingFields(): GameSettingField[] {
    return [
      {
        id: "TextureQuality",
        name: "Texture Quality",
        category: "graphics",
        description: "Suit, character, and city building texture resolution",
        defaultValue: "High",
        currentValue: "High",
        options: [
          { label: "Very Low", value: "VeryLow" },
          { label: "Low", value: "Low" },
          { label: "Medium", value: "Medium" },
          { label: "High", value: "High" },
          { label: "Very High", value: "VeryHigh" },
        ],
      },
      {
        id: "ShadowQuality",
        name: "Shadow Quality",
        category: "graphics",
        description: "Sunlight and street level shadow map detail",
        defaultValue: "High",
        currentValue: "High",
        options: [
          { label: "Low", value: "Low" },
          { label: "Medium", value: "Medium" },
          { label: "High", value: "High" },
          { label: "Very High", value: "VeryHigh" },
        ],
      },
      {
        id: "RayTracing",
        name: "Ray-Traced Reflections",
        category: "ray_tracing",
        description: "High-fidelity skyscraper window and puddle reflections (CPU & GPU intensive)",
        defaultValue: "Off",
        currentValue: "Off",
        options: [
          { label: "Off", value: "Off" },
          { label: "Medium", value: "Medium" },
          { label: "High", value: "High" },
          { label: "Very High", value: "VeryHigh" },
        ],
      },
      {
        id: "CrowdDensity",
        name: "Crowd & Traffic Density",
        category: "graphics",
        description: "New York City street activity and vehicles",
        defaultValue: "High",
        currentValue: "High",
        options: [
          { label: "Low", value: "Low" },
          { label: "Medium", value: "Medium" },
          { label: "High", value: "High" },
        ],
      },
      {
        id: "UpscalingMethod",
        name: "Upscaling Technology",
        category: "upscaling",
        description: "DLSS, FSR 2.1, or XeSS dynamic resolution scaling",
        defaultValue: "DLSS",
        currentValue: "DLSS",
        options: [
          { label: "Off (Native TAA)", value: "Off" },
          { label: "NVIDIA DLSS", value: "DLSS", vendorRequirement: "nvidia" },
          { label: "AMD FSR 2.1", value: "FSR" },
          { label: "Intel XeSS", value: "XeSS" },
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
        const k = line.substring(0, eqIdx).trim();
        const v = line.substring(eqIdx + 1).trim();
        result[k] = v;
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
        if (k in currentValues) {
          return `${k}=${currentValues[k]}`;
        }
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
          TextureQuality: "VeryHigh",
          ShadowQuality: "High",
          RayTracing: tier === "enthusiast" ? "High" : "Off",
          CrowdDensity: "High",
          UpscalingMethod: isNvidia ? "DLSS" : "FSR",
        };
      case "balanced":
        return {
          TextureQuality: "High",
          ShadowQuality: "Medium",
          RayTracing: "Off",
          CrowdDensity: "Medium",
          UpscalingMethod: isNvidia ? "DLSS" : "FSR",
        };
      case "performance":
        return {
          TextureQuality: "Medium",
          ShadowQuality: "Low",
          RayTracing: "Off",
          CrowdDensity: "Low",
          UpscalingMethod: isNvidia ? "DLSS" : "FSR",
        };
      case "custom":
      default:
        return {};
    }
  }
}
