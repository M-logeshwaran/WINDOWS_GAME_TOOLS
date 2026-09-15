import { GameConfigAdapter, DetectedGameInfo } from "./types";
import { GameSettingField, SettingOptionValue, OptimizationProfileType, HardwareInfo } from "../types";

export class Gta5Adapter implements GameConfigAdapter {
  id = "gta5";
  name = "Grand Theft Auto V Adapter";
  description = "Graphics and performance tuning for Grand Theft Auto V";

  matches(game: DetectedGameInfo): boolean {
    const name = game.name.toLowerCase();
    const exe = (game.exe_path || "").toLowerCase();
    return name.includes("grand theft auto v") || name.includes("gta v") || name.includes("gta 5") || exe.includes("gta5");
  }

  getConfigPaths(game: DetectedGameInfo): string[] {
    return [
      "%USERPROFILE%\\Documents\\Rockstar Games\\GTA V\\settings.xml",
      "C:\\Users\\%USERNAME%\\Documents\\Rockstar Games\\GTA V\\settings.xml",
    ];
  }

  getSettingFields(): GameSettingField[] {
    return [
      {
        id: "TextureQuality",
        name: "Texture Quality",
        category: "graphics",
        description: "World and vehicle texture details (0=Normal, 1=High, 2=Very High)",
        defaultValue: 2,
        currentValue: 2,
        options: [
          { label: "Normal", value: 0 },
          { label: "High", value: 1 },
          { label: "Very High", value: 2 },
        ],
      },
      {
        id: "ShadowQuality",
        name: "Shadow Quality",
        category: "graphics",
        description: "Shadow resolution and sharpness",
        defaultValue: 2,
        currentValue: 2,
        options: [
          { label: "Normal", value: 0 },
          { label: "High", value: 1 },
          { label: "Very High", value: 2 },
        ],
      },
      {
        id: "WaterQuality",
        name: "Water Quality",
        category: "graphics",
        description: "Ocean, wave physics, and pool water rendering",
        defaultValue: 1,
        currentValue: 1,
        options: [
          { label: "Normal", value: 0 },
          { label: "High", value: 1 },
          { label: "Very High", value: 2 },
        ],
      },
      {
        id: "GrassQuality",
        name: "Grass Quality",
        category: "graphics",
        description: "Countryside grass density (Very heavy performance impact)",
        defaultValue: 1,
        currentValue: 1,
        options: [
          { label: "Normal", value: 0, performanceImpact: "low" },
          { label: "High", value: 1, performanceImpact: "medium" },
          { label: "Very High", value: 2, performanceImpact: "high" },
          { label: "Ultra", value: 3, performanceImpact: "very_high" },
        ],
      },
      {
        id: "PostFX",
        name: "Post FX Quality",
        category: "effects",
        description: "Bloom, HDR, motion blur, and depth of field",
        defaultValue: 2,
        currentValue: 2,
        options: [
          { label: "Normal", value: 0 },
          { label: "High", value: 1 },
          { label: "Very High", value: 2 },
          { label: "Ultra", value: 3 },
        ],
      },
      {
        id: "MSAA",
        name: "MSAA (Multisample Anti-Aliasing)",
        category: "upscaling",
        description: "Hardware geometric antialiasing",
        defaultValue: 0,
        currentValue: 0,
        options: [
          { label: "Off", value: 0 },
          { label: "2x", value: 2 },
          { label: "4x", value: 4 },
          { label: "8x", value: 8 },
        ],
      },
      {
        id: "FXAA",
        name: "FXAA (Fast Approximate Anti-Aliasing)",
        category: "upscaling",
        description: "Lightweight post-process antialiasing",
        defaultValue: true,
        currentValue: true,
        options: [
          { label: "Off", value: false },
          { label: "On", value: true },
        ],
      },
    ];
  }

  parse(rawContent: string): Record<string, SettingOptionValue> {
    const result: Record<string, SettingOptionValue> = {};
    const tagRegex = /<([a-zA-Z0-9_]+)\s+value="([^"]+)"\s*\/>/g;
    let match: RegExpExecArray | null;

    while ((match = tagRegex.exec(rawContent)) !== null) {
      const key = match[1];
      const valStr = match[2];
      if (valStr === "true") result[key] = true;
      else if (valStr === "false") result[key] = false;
      else if (/^-?\d+$/.test(valStr)) result[key] = parseInt(valStr, 10);
      else result[key] = valStr;
    }

    return result;
  }

  serialize(originalContent: string, currentValues: Record<string, SettingOptionValue>): string {
    let output = originalContent;
    for (const [key, val] of Object.entries(currentValues)) {
      const formatted = typeof val === "boolean" ? (val ? "true" : "false") : String(val);
      const tagPattern = new RegExp(`<(${key})\\s+value="[^"]*"\\s*\\/>`, "g");
      if (tagPattern.test(output)) {
        output = output.replace(tagPattern, `<${key} value="${formatted}" />`);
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
    const vramGb = hardware.primary_gpu.vram_mb / 1024;
    const texVal = vramGb >= 4 ? 2 : 1;

    switch (profile) {
      case "quality":
        return {
          TextureQuality: texVal,
          ShadowQuality: 2,
          WaterQuality: 2,
          GrassQuality: 2,
          PostFX: 2,
          MSAA: 2,
          FXAA: true,
        };
      case "balanced":
        return {
          TextureQuality: texVal,
          ShadowQuality: 1,
          WaterQuality: 1,
          GrassQuality: 1,
          PostFX: 1,
          MSAA: 0,
          FXAA: true,
        };
      case "performance":
        return {
          TextureQuality: texVal,
          ShadowQuality: 0,
          WaterQuality: 0,
          GrassQuality: 0,
          PostFX: 0,
          MSAA: 0,
          FXAA: true,
        };
      case "custom":
      default:
        return {};
    }
  }
}
