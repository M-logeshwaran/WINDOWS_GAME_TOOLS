import { GameConfigAdapter, DetectedGameInfo } from "./types";
import { GameSettingField, SettingOptionValue, OptimizationProfileType, HardwareInfo } from "../types";

export class Cyberpunk2077Adapter implements GameConfigAdapter {
  id = "cyberpunk2077";
  name = "Cyberpunk 2077 Dedicated Adapter";
  description = "Detailed graphics, Ray Tracing, Path Tracing, and DLSS/FSR configuration for Cyberpunk 2077";

  matches(game: DetectedGameInfo): boolean {
    const name = game.name.toLowerCase();
    const exe = (game.exe_path || "").toLowerCase();
    return (
      name.includes("cyberpunk") ||
      name.includes("cp2077") ||
      exe.includes("cyberpunk2077") ||
      game.store_game_id === "1091500"
    );
  }

  getConfigPaths(game: DetectedGameInfo): string[] {
    const exeFolder = game.exe_path.split(/[\\/]/).slice(0, -1).join("\\");
    return [
      "%LOCALAPPDATA%\\CD Projekt Red\\Cyberpunk 2077\\UserSettings.json",
      `${exeFolder}\\..\\..\\r6\\config\\settings.json`,
      "C:\\Users\\%USERNAME%\\AppData\\Local\\CD Projekt Red\\Cyberpunk 2077\\UserSettings.json",
    ];
  }

  getSettingFields(): GameSettingField[] {
    return [
      {
        id: "QualityPreset",
        name: "Quick Preset",
        category: "graphics",
        description: "Overall graphics fidelity baseline preset",
        defaultValue: "Custom",
        currentValue: "Custom",
        options: [
          { label: "Low", value: "Low" },
          { label: "Medium", value: "Medium" },
          { label: "High", value: "High" },
          { label: "Ultra", value: "Ultra" },
          { label: "Ray Tracing: Low", value: "RayTracingLow" },
          { label: "Ray Tracing: Medium", value: "RayTracingMedium" },
          { label: "Ray Tracing: Ultra", value: "RayTracingUltra" },
          { label: "Ray Tracing: Overdrive", value: "RayTracingOverdrive" },
          { label: "Custom", value: "Custom" },
        ],
      },
      {
        id: "TextureQuality",
        name: "Texture Quality",
        category: "graphics",
        description: "High-resolution texture assets detail",
        defaultValue: "High",
        currentValue: "High",
        options: [
          { label: "Low", value: "Low", performanceImpact: "low" },
          { label: "Medium", value: "Medium", performanceImpact: "low" },
          { label: "High", value: "High", performanceImpact: "medium" },
        ],
      },
      {
        id: "DLSS",
        name: "NVIDIA DLSS Super Resolution",
        category: "upscaling",
        description: "Deep Learning Super Sampling upscaling (RTX GPUs)",
        defaultValue: "Quality",
        currentValue: "Quality",
        vendorRequirement: "nvidia",
        options: [
          { label: "Off", value: "Off" },
          { label: "Auto", value: "Auto" },
          { label: "Quality", value: "Quality" },
          { label: "Balanced", value: "Balanced" },
          { label: "Performance", value: "Performance" },
          { label: "Ultra Performance", value: "UltraPerformance" },
        ],
      },
      {
        id: "FSR",
        name: "AMD FidelityFX Super Resolution (FSR)",
        category: "upscaling",
        description: "AMD temporal upscaling for all GPUs",
        defaultValue: "Quality",
        currentValue: "Quality",
        options: [
          { label: "Off", value: "Off" },
          { label: "Auto", value: "Auto" },
          { label: "Quality", value: "Quality" },
          { label: "Balanced", value: "Balanced" },
          { label: "Performance", value: "Performance" },
          { label: "Ultra Performance", value: "UltraPerformance" },
        ],
      },
      {
        id: "RayTracing",
        name: "Ray Tracing (DirectX Raytracing)",
        category: "ray_tracing",
        description: "Enables hardware-accelerated ray tracing lighting",
        defaultValue: false,
        currentValue: false,
        options: [
          { label: "Off", value: false, performanceImpact: "low" },
          { label: "On", value: true, performanceImpact: "very_high" },
        ],
      },
      {
        id: "RayTracedReflections",
        name: "Ray-Traced Reflections",
        category: "ray_tracing",
        description: "Photorealistic surface reflections on water and glass",
        defaultValue: false,
        currentValue: false,
        options: [
          { label: "Off", value: false },
          { label: "On", value: true, performanceImpact: "high" },
        ],
      },
      {
        id: "RayTracedLighting",
        name: "Ray-Traced Lighting (Diffuse)",
        category: "ray_tracing",
        description: "Sunlight and ambient bounce illumination",
        defaultValue: "Off",
        currentValue: "Off",
        options: [
          { label: "Off", value: "Off" },
          { label: "Medium", value: "Medium", performanceImpact: "high" },
          { label: "Ultra", value: "Ultra", performanceImpact: "very_high" },
          { label: "Psycho", value: "Psycho", performanceImpact: "very_high" },
        ],
      },
      {
        id: "VolumetricFogQuality",
        name: "Volumetric Fog Resolution",
        category: "graphics",
        description: "Atmospheric smoke, dust, and illuminated fog fidelity",
        defaultValue: "Medium",
        currentValue: "Medium",
        options: [
          { label: "Low", value: "Low", performanceImpact: "low" },
          { label: "Medium", value: "Medium", performanceImpact: "medium" },
          { label: "High", value: "High", performanceImpact: "high" },
          { label: "Ultra", value: "Ultra", performanceImpact: "very_high" },
        ],
      },
      {
        id: "CrowdDensity",
        name: "Crowd Density",
        category: "graphics",
        description: "Pedestrian density and traffic simulation in Night City (CPU heavy)",
        defaultValue: "Medium",
        currentValue: "Medium",
        options: [
          { label: "Low", value: "Low", performanceImpact: "low" },
          { label: "Medium", value: "Medium", performanceImpact: "medium" },
          { label: "High", value: "High", performanceImpact: "high" },
        ],
      },
      {
        id: "ScreenSpaceReflectionsQuality",
        name: "Screen Space Reflections Quality",
        category: "graphics",
        description: "Rasterized screen-space surface reflections",
        defaultValue: "Medium",
        currentValue: "Medium",
        options: [
          { label: "Off", value: "Off" },
          { label: "Low", value: "Low" },
          { label: "Medium", value: "Medium" },
          { label: "High", value: "High" },
          { label: "Ultra", value: "Ultra" },
          { label: "Psycho", value: "Psycho" },
        ],
      },
      {
        id: "MotionBlur",
        name: "Motion Blur",
        category: "effects",
        description: "Camera and object motion blurring",
        defaultValue: "Off",
        currentValue: "Off",
        options: [
          { label: "Off", value: "Off" },
          { label: "Low", value: "Low" },
          { label: "High", value: "High" },
        ],
      },
    ];
  }

  parse(rawContent: string): Record<string, SettingOptionValue> {
    const result: Record<string, SettingOptionValue> = {};
    try {
      const data = JSON.parse(rawContent);
      if (data && typeof data === "object") {
        // CP2077 UserSettings.json format contains groups
        if (Array.isArray(data.data?.groups)) {
          for (const group of data.data.groups) {
            if (Array.isArray(group.options)) {
              for (const opt of group.options) {
                if (opt.name && opt.value !== undefined) {
                  result[opt.name] = opt.value;
                }
              }
            }
          }
        } else {
          // Direct flat JSON or simplified format
          for (const [k, v] of Object.entries(data)) {
            result[k] = v as SettingOptionValue;
          }
        }
      }
    } catch {
      // Fallback key-value parser
      const lines = rawContent.split(/\r?\n/);
      for (const line of lines) {
        const parts = line.split(":");
        if (parts.length === 2) {
          const k = parts[0].trim().replace(/["']/g, "");
          const v = parts[1].trim().replace(/["',]/g, "");
          if (v === "true") result[k] = true;
          else if (v === "false") result[k] = false;
          else if (!isNaN(Number(v))) result[k] = Number(v);
          else result[k] = v;
        }
      }
    }
    return result;
  }

  serialize(originalContent: string, currentValues: Record<string, SettingOptionValue>): string {
    try {
      const data = JSON.parse(originalContent);
      if (data && typeof data === "object" && Array.isArray(data.data?.groups)) {
        for (const group of data.data.groups) {
          if (Array.isArray(group.options)) {
            for (const opt of group.options) {
              if (opt.name && opt.name in currentValues) {
                opt.value = currentValues[opt.name];
              }
            }
          }
        }
        return JSON.stringify(data, null, 2);
      }
    } catch {}

    // Fallback: merge and serialize as pretty JSON
    let baseObj: Record<string, any> = {};
    try {
      baseObj = JSON.parse(originalContent);
    } catch {}
    const merged = { ...baseObj, ...currentValues };
    return JSON.stringify(merged, null, 2);
  }

  validate(values: Record<string, SettingOptionValue>): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    return { valid: errors.length === 0, errors };
  }

  getProfileRecommendations(
    profile: OptimizationProfileType,
    targetFps: number,
    hardware: HardwareInfo
  ): Record<string, SettingOptionValue> {
    const isNvidia = hardware.primary_gpu.vendor === "nvidia";
    const tier = hardware.performance_tier;
    const vramGb = hardware.primary_gpu.vram_mb / 1024;

    const textureVal = vramGb >= 8 ? "High" : vramGb >= 6 ? "Medium" : "Low";
    const dlssVal = isNvidia ? (targetFps >= 100 ? "Performance" : "Quality") : "Off";
    const fsrVal = !isNvidia ? (targetFps >= 100 ? "Performance" : "Quality") : "Off";

    switch (profile) {
      case "quality":
        return {
          QualityPreset: tier === "enthusiast" ? "RayTracingUltra" : "Ultra",
          TextureQuality: textureVal,
          DLSS: dlssVal,
          FSR: fsrVal,
          RayTracing: tier === "enthusiast",
          RayTracedReflections: tier === "enthusiast",
          RayTracedLighting: tier === "enthusiast" ? "Ultra" : "Off",
          VolumetricFogQuality: tier === "enthusiast" || tier === "high" ? "High" : "Medium",
          CrowdDensity: "High",
          ScreenSpaceReflectionsQuality: "High",
          MotionBlur: "Off",
        };
      case "balanced":
        return {
          QualityPreset: "High",
          TextureQuality: textureVal,
          DLSS: isNvidia ? "Quality" : "Off",
          FSR: !isNvidia ? "Quality" : "Off",
          RayTracing: false,
          RayTracedReflections: false,
          RayTracedLighting: "Off",
          VolumetricFogQuality: "Medium",
          CrowdDensity: "Medium",
          ScreenSpaceReflectionsQuality: "Medium",
          MotionBlur: "Off",
        };
      case "performance":
        return {
          QualityPreset: "Medium",
          TextureQuality: textureVal === "High" ? "Medium" : "Low",
          DLSS: isNvidia ? "Performance" : "Off",
          FSR: !isNvidia ? "Performance" : "Off",
          RayTracing: false,
          RayTracedReflections: false,
          RayTracedLighting: "Off",
          VolumetricFogQuality: "Low",
          CrowdDensity: "Low",
          ScreenSpaceReflectionsQuality: "Low",
          MotionBlur: "Off",
        };
      case "custom":
      default:
        return {};
    }
  }
}
