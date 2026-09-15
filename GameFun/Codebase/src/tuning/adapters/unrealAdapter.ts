import { GameConfigAdapter, DetectedGameInfo } from "./types";
import { GameSettingField, SettingOptionValue, OptimizationProfileType, HardwareInfo } from "../types";

export class UnrealEngineAdapter implements GameConfigAdapter {
  id = "unreal_engine";
  name = "Unreal Engine Universal Adapter";
  description = "Standard GameUserSettings.ini configuration for Unreal Engine 4 and Unreal Engine 5 titles";

  matches(game: DetectedGameInfo): boolean {
    const name = game.name.toLowerCase();
    const exe = (game.exe_path || "").toLowerCase();
    
    // Known UE games or generic heuristics
    const knownUeGames = [
      "hogwarts legacy", "palworld", "stalker 2", "satisfactory", "black myth",
      "wukong", "tekken 8", "valorant", "fortnite", "remnant", "robocop",
      "lies of p", "atomic heart", "ghostrunner", "stray", "returnal", "borderlands 3",
      "tiny tina", "hellblade", "dead island 2", "lord of the fallen", "jedi fallen order",
      "jedi survivor", "squad", "sea of thieves", "deep rock galactic", "ark", "manor lords"
    ];

    if (knownUeGames.some((k) => name.includes(k) || exe.includes(k.replace(/\s+/g, "")))) {
      return true;
    }

    if (exe.includes("win64-shipping") || exe.includes("win64_shipping") || exe.includes("unreal")) {
      return true;
    }

    return false;
  }

  getConfigPaths(game: DetectedGameInfo): string[] {
    const sanitizedName = game.name.replace(/[^a-zA-Z0-9]/g, "");
    const cleanName = game.name.replace(/[:™®]/g, "").trim();
    const exeFolder = game.exe_path.split(/[\\/]/).slice(0, -1).join("\\");

    const localAppData = (typeof window !== "undefined" && (window as any).__LOCALAPPDATA__) || "C:\\Users\\%USERNAME%\\AppData\\Local";
    
    return [
      `%LOCALAPPDATA%\\${sanitizedName}\\Saved\\Config\\WindowsNoEditor\\GameUserSettings.ini`,
      `%LOCALAPPDATA%\\${sanitizedName}\\Saved\\Config\\Windows\\GameUserSettings.ini`,
      `%LOCALAPPDATA%\\${cleanName}\\Saved\\Config\\WindowsNoEditor\\GameUserSettings.ini`,
      `%LOCALAPPDATA%\\${cleanName}\\Saved\\Config\\Windows\\GameUserSettings.ini`,
      `${exeFolder}\\..\\..\\Saved\\Config\\WindowsNoEditor\\GameUserSettings.ini`,
      `${exeFolder}\\..\\..\\Saved\\Config\\Windows\\GameUserSettings.ini`,
      `${localAppData}\\${sanitizedName}\\Saved\\Config\\WindowsNoEditor\\GameUserSettings.ini`,
    ];
  }

  getSettingFields(): GameSettingField[] {
    return [
      {
        id: "sg.TextureQuality",
        name: "Texture Quality",
        category: "graphics",
        description: "Controls resolution and fidelity of 3D object textures in VRAM",
        defaultValue: 2,
        currentValue: 2,
        options: [
          { label: "Low", value: 0, performanceImpact: "low" },
          { label: "Medium", value: 1, performanceImpact: "low" },
          { label: "High", value: 2, performanceImpact: "medium" },
          { label: "Epic / Ultra", value: 3, performanceImpact: "high" },
        ],
      },
      {
        id: "sg.ShadowQuality",
        name: "Shadow Quality",
        category: "graphics",
        description: "Adjusts dynamic shadow map resolution and cascade distance",
        defaultValue: 2,
        currentValue: 2,
        options: [
          { label: "Low", value: 0, performanceImpact: "low" },
          { label: "Medium", value: 1, performanceImpact: "medium" },
          { label: "High", value: 2, performanceImpact: "high" },
          { label: "Epic", value: 3, performanceImpact: "very_high" },
        ],
      },
      {
        id: "sg.GlobalIlluminationQuality",
        name: "Global Illumination (Lumen)",
        category: "graphics",
        description: "Dynamic indirect lighting calculations (Unreal Lumen)",
        defaultValue: 2,
        currentValue: 2,
        options: [
          { label: "Off / Low", value: 0, performanceImpact: "low" },
          { label: "Medium", value: 1, performanceImpact: "medium" },
          { label: "High", value: 2, performanceImpact: "high" },
          { label: "Epic (Lumen)", value: 3, performanceImpact: "very_high" },
        ],
      },
      {
        id: "sg.ReflectionQuality",
        name: "Reflection Quality",
        category: "graphics",
        description: "Screen space and lumen surface reflections",
        defaultValue: 2,
        currentValue: 2,
        options: [
          { label: "Low", value: 0, performanceImpact: "low" },
          { label: "Medium", value: 1, performanceImpact: "low" },
          { label: "High", value: 2, performanceImpact: "medium" },
          { label: "Epic", value: 3, performanceImpact: "high" },
        ],
      },
      {
        id: "sg.EffectsQuality",
        name: "Effects Quality",
        category: "graphics",
        description: "Particle simulation density, VFX particles, and lighting decals",
        defaultValue: 2,
        currentValue: 2,
        options: [
          { label: "Low", value: 0, performanceImpact: "low" },
          { label: "Medium", value: 1, performanceImpact: "low" },
          { label: "High", value: 2, performanceImpact: "medium" },
          { label: "Epic", value: 3, performanceImpact: "high" },
        ],
      },
      {
        id: "sg.PostProcessQuality",
        name: "Post Processing Quality",
        category: "effects",
        description: "Bloom, tone mapping, ambient occlusion, depth of field",
        defaultValue: 2,
        currentValue: 2,
        options: [
          { label: "Low", value: 0, performanceImpact: "low" },
          { label: "Medium", value: 1, performanceImpact: "low" },
          { label: "High", value: 2, performanceImpact: "medium" },
          { label: "Epic", value: 3, performanceImpact: "high" },
        ],
      },
      {
        id: "sg.FoliageQuality",
        name: "Foliage Density & Distance",
        category: "graphics",
        description: "Grass, trees, and environmental foliage density & render distance",
        defaultValue: 2,
        currentValue: 2,
        options: [
          { label: "Low", value: 0, performanceImpact: "low" },
          { label: "Medium", value: 1, performanceImpact: "low" },
          { label: "High", value: 2, performanceImpact: "medium" },
          { label: "Epic", value: 3, performanceImpact: "high" },
        ],
      },
      {
        id: "sg.ViewDistanceQuality",
        name: "View Distance",
        category: "graphics",
        description: "Maximum distance at which high-polygon geometry LODs render",
        defaultValue: 2,
        currentValue: 2,
        options: [
          { label: "Near", value: 0, performanceImpact: "low" },
          { label: "Medium", value: 1, performanceImpact: "low" },
          { label: "Far", value: 2, performanceImpact: "medium" },
          { label: "Epic / Cinematic", value: 3, performanceImpact: "high" },
        ],
      },
      {
        id: "sg.AntiAliasingQuality",
        name: "Anti-Aliasing Quality (TSR / TAA)",
        category: "upscaling",
        description: "Temporal Super Resolution and geometric edge smoothing",
        defaultValue: 2,
        currentValue: 2,
        options: [
          { label: "Off / Low", value: 0, performanceImpact: "low" },
          { label: "Medium", value: 1, performanceImpact: "low" },
          { label: "High (TSR)", value: 2, performanceImpact: "medium" },
          { label: "Epic (TSR 100%)", value: 3, performanceImpact: "medium" },
        ],
      },
      {
        id: "FullscreenMode",
        name: "Display Mode",
        category: "display",
        description: "Exclusive Fullscreen, Borderless Windowed, or Windowed",
        defaultValue: 1,
        currentValue: 1,
        options: [
          { label: "Exclusive Fullscreen", value: 0 },
          { label: "Borderless Windowed", value: 1 },
          { label: "Windowed", value: 2 },
        ],
      },
      {
        id: "FrameRateLimit",
        name: "Engine In-Game FPS Limit",
        category: "display",
        description: "Internal frame limiter for smooth frame pacing",
        defaultValue: 0,
        currentValue: 0,
        options: [
          { label: "Unlimited (0.00)", value: 0 },
          { label: "30 FPS", value: 30 },
          { label: "60 FPS", value: 60 },
          { label: "90 FPS", value: 90 },
          { label: "120 FPS", value: 120 },
          { label: "144 FPS", value: 144 },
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
      
      const equalIdx = trimmed.indexOf("=");
      if (equalIdx > 0) {
        const key = trimmed.substring(0, equalIdx).trim();
        const rawVal = trimmed.substring(equalIdx + 1).trim();

        if (rawVal === "True" || rawVal === "true") {
          result[key] = true;
        } else if (rawVal === "False" || rawVal === "false") {
          result[key] = false;
        } else if (/^-?\d+(\.\d+)?$/.test(rawVal)) {
          result[key] = Number(rawVal);
        } else {
          result[key] = rawVal;
        }
      }
    }

    return result;
  }

  serialize(originalContent: string, currentValues: Record<string, SettingOptionValue>): string {
    const lines = originalContent.split(/\r?\n/);
    const updatedKeys = new Set<string>();

    const modifiedLines = lines.map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith(";") || trimmed.startsWith("[")) return line;

      const equalIdx = trimmed.indexOf("=");
      if (equalIdx > 0) {
        const key = trimmed.substring(0, equalIdx).trim();
        if (key in currentValues) {
          updatedKeys.add(key);
          const val = currentValues[key];
          let formattedVal = String(val);
          if (typeof val === "boolean") {
            formattedVal = val ? "True" : "False";
          } else if (key === "FrameRateLimit" && typeof val === "number") {
            formattedVal = val === 0 ? "0.000000" : `${val}.000000`;
          }
          return `${key}=${formattedVal}`;
        }
      }
      return line;
    });

    // If there is a [ScalabilityGroups] or [/Script/Engine.GameUserSettings] section, append any missing keys
    let output = modifiedLines.join("\n");
    for (const [key, val] of Object.entries(currentValues)) {
      if (!updatedKeys.has(key)) {
        let formattedVal = String(val);
        if (typeof val === "boolean") formattedVal = val ? "True" : "False";
        output += `\n${key}=${formattedVal}`;
      }
    }

    return output;
  }

  validate(values: Record<string, SettingOptionValue>): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    const fields = this.getSettingFields();

    for (const field of fields) {
      if (field.id in values) {
        const val = values[field.id];
        const validOption = field.options.some((o) => o.value === val);
        if (!validOption && typeof val !== "number") {
          errors.push(`Invalid value '${val}' for ${field.name}`);
        }
      }
    }

    return { valid: errors.length === 0, errors };
  }

  getProfileRecommendations(
    profile: OptimizationProfileType,
    targetFps: number,
    hardware: HardwareInfo
  ): Record<string, SettingOptionValue> {
    const tier = hardware.performance_tier;
    const vramGb = hardware.primary_gpu.vram_mb / 1024;

    const baseTextures = vramGb >= 12 ? 3 : vramGb >= 6 ? 2 : vramGb >= 4 ? 1 : 0;

    switch (profile) {
      case "quality":
        return {
          "sg.TextureQuality": Math.min(3, baseTextures + 1),
          "sg.ShadowQuality": tier === "enthusiast" ? 3 : 2,
          "sg.GlobalIlluminationQuality": tier === "enthusiast" ? 3 : tier === "high" ? 2 : 1,
          "sg.ReflectionQuality": tier === "enthusiast" || tier === "high" ? 3 : 2,
          "sg.EffectsQuality": 3,
          "sg.PostProcessQuality": 3,
          "sg.FoliageQuality": 3,
          "sg.ViewDistanceQuality": 3,
          "sg.AntiAliasingQuality": 3,
          "FullscreenMode": 1,
          "FrameRateLimit": targetFps > 0 ? targetFps : 0,
        };
      case "balanced":
        return {
          "sg.TextureQuality": baseTextures,
          "sg.ShadowQuality": tier === "enthusiast" ? 2 : 1,
          "sg.GlobalIlluminationQuality": tier === "enthusiast" ? 2 : 1,
          "sg.ReflectionQuality": 2,
          "sg.EffectsQuality": 2,
          "sg.PostProcessQuality": 2,
          "sg.FoliageQuality": 2,
          "sg.ViewDistanceQuality": 2,
          "sg.AntiAliasingQuality": 2,
          "FullscreenMode": 1,
          "FrameRateLimit": targetFps > 0 ? targetFps : 60,
        };
      case "performance":
        return {
          "sg.TextureQuality": Math.max(1, baseTextures - 1),
          "sg.ShadowQuality": 1,
          "sg.GlobalIlluminationQuality": 0,
          "sg.ReflectionQuality": 1,
          "sg.EffectsQuality": 1,
          "sg.PostProcessQuality": 1,
          "sg.FoliageQuality": 1,
          "sg.ViewDistanceQuality": 1,
          "sg.AntiAliasingQuality": 2,
          "FullscreenMode": 1,
          "FrameRateLimit": targetFps > 0 ? targetFps : 120,
        };
      case "custom":
      default:
        return {};
    }
  }
}
