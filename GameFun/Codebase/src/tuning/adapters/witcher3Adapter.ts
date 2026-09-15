import { GameConfigAdapter, DetectedGameInfo } from "./types";
import { GameSettingField, SettingOptionValue, OptimizationProfileType, HardwareInfo } from "../types";

export class Witcher3Adapter implements GameConfigAdapter {
  id = "witcher3";
  name = "The Witcher 3: Wild Hunt Adapter";
  description = "Graphics, Ray Tracing, HairWorks, and DLSS/FSR configuration for The Witcher 3";

  matches(game: DetectedGameInfo): boolean {
    const name = game.name.toLowerCase();
    const exe = (game.exe_path || "").toLowerCase();
    return name.includes("witcher 3") || name.includes("witcher3") || exe.includes("witcher3") || game.store_game_id === "292030";
  }

  getConfigPaths(_game: DetectedGameInfo): string[] {
    return [
      "%USERPROFILE%\\Documents\\The Witcher 3\\dx12user.settings",
      "%USERPROFILE%\\Documents\\The Witcher 3\\user.settings",
      "C:\\Users\\%USERNAME%\\Documents\\The Witcher 3\\dx12user.settings",
      "C:\\Users\\%USERNAME%\\Documents\\The Witcher 3\\user.settings",
    ];
  }

  getSettingFields(): GameSettingField[] {
    return [
      {
        id: "TextureMemoryBudget",
        name: "Texture Quality Preset",
        category: "graphics",
        description: "Texture streaming memory budget (0=Low, 1=Med, 2=High, 3=Ultra, 4=Ultra+)",
        defaultValue: 3,
        currentValue: 3,
        options: [
          { label: "Low", value: 0 },
          { label: "Medium", value: 1 },
          { label: "High", value: 2 },
          { label: "Ultra", value: 3 },
          { label: "Ultra+", value: 4 },
        ],
      },
      {
        id: "ShadowQualityValue",
        name: "Shadow Quality",
        category: "graphics",
        description: "Cascade shadow map fidelity",
        defaultValue: 2,
        currentValue: 2,
        options: [
          { label: "Low", value: 0 },
          { label: "Medium", value: 1 },
          { label: "High", value: 2 },
          { label: "Ultra", value: 3 },
          { label: "Ultra+", value: 4 },
        ],
      },
      {
        id: "FoliageVisibilityRange",
        name: "Foliage Visibility Range",
        category: "graphics",
        description: "Draw distance for trees, plants, and bushes",
        defaultValue: 2,
        currentValue: 2,
        options: [
          { label: "Low", value: 0 },
          { label: "Medium", value: 1 },
          { label: "High", value: 2 },
          { label: "Ultra", value: 3 },
          { label: "Ultra+", value: 4 },
        ],
      },
      {
        id: "HairWorks",
        name: "NVIDIA HairWorks",
        category: "effects",
        description: "Dynamic strand simulation for monsters and Geralt's hair",
        defaultValue: 0,
        currentValue: 0,
        options: [
          { label: "Off", value: 0 },
          { label: "Geralt Only", value: 1 },
          { label: "All Characters & Monsters", value: 2 },
        ],
      },
      {
        id: "RayTracingEnabled",
        name: "Ray Tracing (DX12 Next-Gen)",
        category: "ray_tracing",
        description: "Global illumination and ambient occlusion ray tracing",
        defaultValue: false,
        currentValue: false,
        options: [
          { label: "Off", value: false },
          { label: "On", value: true },
        ],
      },
      {
        id: "DLSSMode",
        name: "NVIDIA DLSS",
        category: "upscaling",
        description: "DLSS Super Resolution",
        defaultValue: 1,
        currentValue: 1,
        vendorRequirement: "nvidia",
        options: [
          { label: "Off", value: 0 },
          { label: "Quality", value: 1 },
          { label: "Balanced", value: 2 },
          { label: "Performance", value: 3 },
        ],
      },
    ];
  }

  parse(rawContent: string): Record<string, SettingOptionValue> {
    const result: Record<string, SettingOptionValue> = {};
    const lines = rawContent.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith(";") || trimmed.startsWith("[")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx > 0) {
        const k = trimmed.substring(0, eqIdx).trim();
        const v = trimmed.substring(eqIdx + 1).trim();
        if (v === "true") result[k] = true;
        else if (v === "false") result[k] = false;
        else if (!isNaN(Number(v))) result[k] = Number(v);
        else result[k] = v;
      }
    }
    return result;
  }

  serialize(originalContent: string, currentValues: Record<string, SettingOptionValue>): string {
    const lines = originalContent.split(/\r?\n/);
    const updated = new Set<string>();
    const modified = lines.map((line) => {
      const eqIdx = line.indexOf("=");
      if (eqIdx > 0 && !line.trim().startsWith("[")) {
        const k = line.substring(0, eqIdx).trim();
        if (k in currentValues) {
          updated.add(k);
          const v = currentValues[k];
          return `${k}=${v}`;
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
    const tier = hardware.performance_tier;
    const isNvidia = hardware.primary_gpu.vendor === "nvidia";

    switch (profile) {
      case "quality":
        return {
          TextureMemoryBudget: tier === "enthusiast" ? 4 : 3,
          ShadowQualityValue: 3,
          FoliageVisibilityRange: 3,
          HairWorks: tier === "enthusiast" ? 2 : 0,
          RayTracingEnabled: tier === "enthusiast",
          DLSSMode: isNvidia ? 1 : 0,
        };
      case "balanced":
        return {
          TextureMemoryBudget: 3,
          ShadowQualityValue: 2,
          FoliageVisibilityRange: 2,
          HairWorks: 0,
          RayTracingEnabled: false,
          DLSSMode: isNvidia ? 1 : 0,
        };
      case "performance":
        return {
          TextureMemoryBudget: 2,
          ShadowQualityValue: 1,
          FoliageVisibilityRange: 1,
          HairWorks: 0,
          RayTracingEnabled: false,
          DLSSMode: isNvidia ? 3 : 0,
        };
      case "custom":
      default:
        return {};
    }
  }
}
