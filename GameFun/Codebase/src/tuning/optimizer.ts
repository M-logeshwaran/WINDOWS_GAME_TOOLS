import {
  HardwareInfo,
  OptimizationProfileType,
  OptimizationRecommendation,
  SettingOptionValue,
} from "./types";
import { DetectedGameInfo } from "./adapters/types";
import { adapterRegistry } from "./adapters/registry";

export class GameFunOptimizer {
  /**
   * Generates an intelligent optimization recommendation for the specified game, profile, and target FPS.
   */
  public generateRecommendation(
    game: DetectedGameInfo,
    profile: OptimizationProfileType,
    targetFps: number,
    hardware: HardwareInfo,
    currentConfigValues: Record<string, SettingOptionValue>
  ): OptimizationRecommendation {
    const adapter = adapterRegistry.findForGame(game);
    const tier = hardware.performance_tier;

    let confidence: "High" | "Medium" | "Low" = "Low";
    if (adapter) {
      confidence = adapter.id === "unreal_engine" || adapter.id === "unity_engine" ? "Medium" : "High";
    }

    const effectiveTargetFps = targetFps > 0 ? targetFps : tier === "enthusiast" ? 120 : 60;
    const targetDescription =
      profile === "quality"
        ? `Optimized for maximum visual fidelity (~${effectiveTargetFps} FPS)`
        : profile === "balanced"
        ? `Balanced for optimal clarity & frame-pacing (~${effectiveTargetFps} FPS)`
        : profile === "performance"
        ? `Low-latency competitive tuning (~${Math.max(120, effectiveTargetFps)} FPS)`
        : `Custom manual settings profile`;

    const hardwareSummary = {
      gpuName: hardware.primary_gpu.name,
      vram: hardware.primary_gpu.vram_formatted,
      cpuName: hardware.cpu_name,
      ram: `${hardware.ram_total_gb} GB RAM`,
      display: hardware.display.formatted,
    };

    if (!adapter) {
      return {
        gameId: game.id,
        gameName: game.name,
        profile,
        targetFps: effectiveTargetFps,
        confidence: "Low",
        targetDescription: "Universal tuning and process optimizations applied for this title.",
        hardwareSummary,
        changes: [],
      };
    }

    const fields = adapter.getSettingFields();
    const recommendedMap = adapter.getProfileRecommendations(profile, effectiveTargetFps, hardware);

    const changes = fields.map((field) => {
      const currentVal = currentConfigValues[field.id] !== undefined ? currentConfigValues[field.id] : field.defaultValue;
      const recVal = recommendedMap[field.id] !== undefined ? recommendedMap[field.id] : currentVal;

      const currentOpt = field.options.find((o) => o.value === currentVal);
      const recOpt = field.options.find((o) => o.value === recVal);

      const currentValueLabel = currentOpt ? currentOpt.label : String(currentVal);
      const recommendedValueLabel = recOpt ? recOpt.label : String(recVal);

      const changed = String(currentVal) !== String(recVal);

      return {
        settingId: field.id,
        settingName: field.name,
        category: field.category,
        currentValue: currentVal,
        currentValueLabel,
        recommendedValue: recVal,
        recommendedValueLabel,
        changed,
      };
    });

    return {
      gameId: game.id,
      gameName: game.name,
      profile,
      targetFps: effectiveTargetFps,
      confidence,
      targetDescription,
      hardwareSummary,
      changes,
    };
  }
}

export const gameFunOptimizer = new GameFunOptimizer();
