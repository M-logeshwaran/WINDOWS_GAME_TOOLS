import { GameConfigAdapter, DetectedGameInfo } from "./types";
import { GameSettingField, SettingOptionValue, OptimizationProfileType, HardwareInfo } from "../types";

export class Rdr2Adapter implements GameConfigAdapter {
  id = "rdr2";
  name = "Red Dead Redemption 2 Adapter";
  description = "Vulkan / DirectX 12 graphical fidelity and upscaling configuration for Red Dead Redemption 2";

  matches(game: DetectedGameInfo): boolean {
    const name = game.name.toLowerCase();
    const exe = (game.exe_path || "").toLowerCase();
    return (
      name.includes("red dead") ||
      name.includes("rdr2") ||
      exe.includes("rdr2") ||
      game.store_game_id === "1174180"
    );
  }

  getConfigPaths(game: DetectedGameInfo): string[] {
    return [
      "%USERPROFILE%\\Documents\\Rockstar Games\\Red Dead Redemption 2\\Settings\\system.xml",
      "C:\\Users\\%USERNAME%\\Documents\\Rockstar Games\\Red Dead Redemption 2\\Settings\\system.xml",
    ];
  }

  getSettingFields(): GameSettingField[] {
    return [
      {
        id: "textureQuality",
        name: "Texture Quality",
        category: "graphics",
        description: "Terrain, character, weapon, and world texture resolution (Crucial for visual quality)",
        defaultValue: "kSettingLevel_Ultra",
        currentValue: "kSettingLevel_Ultra",
        options: [
          { label: "Low", value: "kSettingLevel_Low", performanceImpact: "low" },
          { label: "Medium", value: "kSettingLevel_Medium", performanceImpact: "low" },
          { label: "High", value: "kSettingLevel_High", performanceImpact: "medium" },
          { label: "Ultra", value: "kSettingLevel_Ultra", performanceImpact: "medium" },
        ],
      },
      {
        id: "shadowQuality",
        name: "Shadow Quality",
        category: "graphics",
        description: "Resolution and soft edges of dynamic shadows",
        defaultValue: "kSettingLevel_High",
        currentValue: "kSettingLevel_High",
        options: [
          { label: "Low", value: "kSettingLevel_Low", performanceImpact: "low" },
          { label: "Medium", value: "kSettingLevel_Medium", performanceImpact: "medium" },
          { label: "High", value: "kSettingLevel_High", performanceImpact: "high" },
          { label: "Ultra", value: "kSettingLevel_Ultra", performanceImpact: "very_high" },
        ],
      },
      {
        id: "volumetricsQuality",
        name: "Volumetrics Quality (Fog & Clouds)",
        category: "graphics",
        description: "Sun rays, atmospheric haze, fog, and volumetric clouds (Heavy performance impact)",
        defaultValue: "kSettingLevel_Medium",
        currentValue: "kSettingLevel_Medium",
        options: [
          { label: "Low", value: "kSettingLevel_Low", performanceImpact: "low" },
          { label: "Medium", value: "kSettingLevel_Medium", performanceImpact: "medium" },
          { label: "High", value: "kSettingLevel_High", performanceImpact: "high" },
          { label: "Ultra", value: "kSettingLevel_Ultra", performanceImpact: "very_high" },
        ],
      },
      {
        id: "waterQuality",
        name: "Water Quality (Refraction & Physics)",
        category: "graphics",
        description: "River flow simulation, caustics, and water surface physics",
        defaultValue: "kSettingLevel_Medium",
        currentValue: "kSettingLevel_Medium",
        options: [
          { label: "Low", value: "kSettingLevel_Low", performanceImpact: "low" },
          { label: "Medium", value: "kSettingLevel_Medium", performanceImpact: "medium" },
          { label: "High", value: "kSettingLevel_High", performanceImpact: "high" },
          { label: "Ultra", value: "kSettingLevel_Ultra", performanceImpact: "very_high" },
        ],
      },
      {
        id: "reflectionQuality",
        name: "Reflection Quality",
        category: "graphics",
        description: "Mirror, glass, and wet ground reflection resolution",
        defaultValue: "kSettingLevel_Medium",
        currentValue: "kSettingLevel_Medium",
        options: [
          { label: "Low", value: "kSettingLevel_Low", performanceImpact: "low" },
          { label: "Medium", value: "kSettingLevel_Medium", performanceImpact: "low" },
          { label: "High", value: "kSettingLevel_High", performanceImpact: "medium" },
          { label: "Ultra", value: "kSettingLevel_Ultra", performanceImpact: "high" },
        ],
      },
      {
        id: "lightingQuality",
        name: "Lighting Quality",
        category: "graphics",
        description: "Direct light source calculations and nighttime lanterns",
        defaultValue: "kSettingLevel_High",
        currentValue: "kSettingLevel_High",
        options: [
          { label: "Low", value: "kSettingLevel_Low", performanceImpact: "low" },
          { label: "Medium", value: "kSettingLevel_Medium", performanceImpact: "low" },
          { label: "High", value: "kSettingLevel_High", performanceImpact: "medium" },
          { label: "Ultra", value: "kSettingLevel_Ultra", performanceImpact: "high" },
        ],
      },
      {
        id: "dlssQuality",
        name: "DLSS Super Resolution Mode",
        category: "upscaling",
        description: "NVIDIA DLSS upscaling",
        defaultValue: 1, // 0 = off, 1 = quality, 2 = balanced, 3 = performance
        currentValue: 1,
        vendorRequirement: "nvidia",
        options: [
          { label: "Off", value: 0 },
          { label: "Quality", value: 1 },
          { label: "Balanced", value: 2 },
          { label: "Performance", value: 3 },
          { label: "Ultra Performance", value: 4 },
        ],
      },
      {
        id: "taa",
        name: "TAA (Temporal Anti-Aliasing)",
        category: "upscaling",
        description: "Edge smoothing technique",
        defaultValue: "kSettingLevel_High",
        currentValue: "kSettingLevel_High",
        options: [
          { label: "Off", value: "kSettingLevel_Off" },
          { label: "Medium", value: "kSettingLevel_Medium" },
          { label: "High", value: "kSettingLevel_High" },
        ],
      },
      {
        id: "motionBlur",
        name: "Motion Blur",
        category: "effects",
        description: "Camera rotation blurring",
        defaultValue: false,
        currentValue: false,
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
      else if (/^-?\d+\.\d+$/.test(valStr)) result[key] = parseFloat(valStr);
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

  validate(values: Record<string, SettingOptionValue>): { valid: boolean; errors: string[] } {
    return { valid: true, errors: [] };
  }

  getProfileRecommendations(
    profile: OptimizationProfileType,
    targetFps: number,
    hardware: HardwareInfo
  ): Record<string, SettingOptionValue> {
    const isNvidia = hardware.primary_gpu.vendor === "nvidia";
    const tier = hardware.performance_tier;
    const vramGb = hardware.primary_gpu.vram_mb / 1024;

    // RDR2: Texture Quality should always be Ultra if VRAM >= 4GB
    const textureVal = vramGb >= 4 ? "kSettingLevel_Ultra" : "kSettingLevel_High";

    switch (profile) {
      case "quality":
        return {
          textureQuality: textureVal,
          shadowQuality: tier === "enthusiast" ? "kSettingLevel_Ultra" : "kSettingLevel_High",
          volumetricsQuality: tier === "enthusiast" ? "kSettingLevel_High" : "kSettingLevel_Medium",
          waterQuality: "kSettingLevel_High",
          reflectionQuality: "kSettingLevel_High",
          lightingQuality: "kSettingLevel_High",
          dlssQuality: isNvidia ? 1 : 0,
          taa: "kSettingLevel_High",
          motionBlur: false,
        };
      case "balanced":
        return {
          textureQuality: textureVal,
          shadowQuality: "kSettingLevel_High",
          volumetricsQuality: "kSettingLevel_Medium",
          waterQuality: "kSettingLevel_Medium",
          reflectionQuality: "kSettingLevel_Medium",
          lightingQuality: "kSettingLevel_Medium",
          dlssQuality: isNvidia ? 1 : 0,
          taa: "kSettingLevel_High",
          motionBlur: false,
        };
      case "performance":
        return {
          textureQuality: textureVal,
          shadowQuality: "kSettingLevel_Medium",
          volumetricsQuality: "kSettingLevel_Low",
          waterQuality: "kSettingLevel_Low",
          reflectionQuality: "kSettingLevel_Low",
          lightingQuality: "kSettingLevel_Medium",
          dlssQuality: isNvidia ? 3 : 0,
          taa: "kSettingLevel_Medium",
          motionBlur: false,
        };
      case "custom":
      default:
        return {};
    }
  }
}
