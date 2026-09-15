import { GameConfigAdapter, DetectedGameInfo } from "./types";
import { GameSettingField, SettingOptionValue, OptimizationProfileType, HardwareInfo } from "../types";

export class EldenRingAdapter implements GameConfigAdapter {
  id = "eldenring";
  name = "Elden Ring (FromSoftware) Adapter";
  description = "Graphics, Ray Tracing, and render fidelity configuration for Elden Ring";

  matches(game: DetectedGameInfo): boolean {
    const name = game.name.toLowerCase();
    const exe = (game.exe_path || "").toLowerCase();
    return name.includes("elden ring") || exe.includes("eldenring") || game.store_game_id === "1245620";
  }

  getConfigPaths(_game: DetectedGameInfo): string[] {
    return [
      "%APPDATA%\\EldenRing\\GraphicsConfig.xml",
      "C:\\Users\\%USERNAME%\\AppData\\Roaming\\EldenRing\\GraphicsConfig.xml",
    ];
  }

  getSettingFields(): GameSettingField[] {
    return [
      {
        id: "TextureQuality",
        name: "Texture Quality",
        category: "graphics",
        description: "Lands Between surface and armor textures",
        defaultValue: "HIGH",
        currentValue: "HIGH",
        options: [
          { label: "Low", value: "LOW" },
          { label: "Medium", value: "MEDIUM" },
          { label: "High", value: "HIGH" },
          { label: "Maximum", value: "MAX" },
        ],
      },
      {
        id: "ShadowQuality",
        name: "Shadow Quality",
        category: "graphics",
        description: "Tree and Erdtree dynamic shadow mapping",
        defaultValue: "HIGH",
        currentValue: "HIGH",
        options: [
          { label: "Low", value: "LOW" },
          { label: "Medium", value: "MEDIUM" },
          { label: "High", value: "HIGH" },
          { label: "Maximum", value: "MAX" },
        ],
      },
      {
        id: "LightingQuality",
        name: "Lighting Quality",
        category: "graphics",
        description: "Grace light and golden order spell lighting",
        defaultValue: "HIGH",
        currentValue: "HIGH",
        options: [
          { label: "Low", value: "LOW" },
          { label: "Medium", value: "MEDIUM" },
          { label: "High", value: "HIGH" },
          { label: "Maximum", value: "MAX" },
        ],
      },
      {
        id: "EffectsQuality",
        name: "Effects Quality",
        category: "graphics",
        description: "Boss fight spells and particle densities",
        defaultValue: "HIGH",
        currentValue: "HIGH",
        options: [
          { label: "Low", value: "LOW" },
          { label: "Medium", value: "MEDIUM" },
          { label: "High", value: "HIGH" },
          { label: "Maximum", value: "MAX" },
        ],
      },
      {
        id: "RaytracingQuality",
        name: "Ray Tracing Quality",
        category: "ray_tracing",
        description: "Ray-traced ambient occlusion and shadows",
        defaultValue: "OFF",
        currentValue: "OFF",
        options: [
          { label: "Off", value: "OFF" },
          { label: "Low", value: "LOW" },
          { label: "Medium", value: "MEDIUM" },
          { label: "High", value: "HIGH" },
          { label: "Maximum", value: "MAX" },
        ],
      },
    ];
  }

  parse(rawContent: string): Record<string, SettingOptionValue> {
    const result: Record<string, SettingOptionValue> = {};
    const tagRegex = /<([a-zA-Z0-9_]+)>([^<]+)<\/\1>/g;
    let match: RegExpExecArray | null;
    while ((match = tagRegex.exec(rawContent)) !== null) {
      result[match[1]] = match[2].trim();
    }
    return result;
  }

  serialize(originalContent: string, currentValues: Record<string, SettingOptionValue>): string {
    let output = originalContent;
    for (const [key, val] of Object.entries(currentValues)) {
      const tagPattern = new RegExp(`<(${key})>[^<]*<\\/\\1>`, "g");
      if (tagPattern.test(output)) {
        output = output.replace(tagPattern, `<${key}>${val}</${key}>`);
      }
    }
    return output;
  }

  validate(): { valid: boolean; errors: string[] } {
    return { valid: true, errors: [] };
  }

  getProfileRecommendations(
    profile: OptimizationProfileType,
    _targetFps: number,
    hardware: HardwareInfo
  ): Record<string, SettingOptionValue> {
    const tier = hardware.performance_tier;

    switch (profile) {
      case "quality":
        return {
          TextureQuality: "MAX",
          ShadowQuality: "MAX",
          LightingQuality: "MAX",
          EffectsQuality: "MAX",
          RaytracingQuality: tier === "enthusiast" ? "MEDIUM" : "OFF",
        };
      case "balanced":
        return {
          TextureQuality: "HIGH",
          ShadowQuality: "HIGH",
          LightingQuality: "HIGH",
          EffectsQuality: "MEDIUM",
          RaytracingQuality: "OFF",
        };
      case "performance":
        return {
          TextureQuality: "MEDIUM",
          ShadowQuality: "MEDIUM",
          LightingQuality: "MEDIUM",
          EffectsQuality: "LOW",
          RaytracingQuality: "OFF",
        };
      case "custom":
      default:
        return {};
    }
  }
}
