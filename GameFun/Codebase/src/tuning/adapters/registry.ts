import { GameConfigAdapter, DetectedGameInfo } from "./types";
import { GameTuningCapability } from "../types";
import { UnrealEngineAdapter } from "./unrealAdapter";
import { Cyberpunk2077Adapter } from "./cyberpunkAdapter";
import { Rdr2Adapter } from "./rdr2Adapter";
import { Gta5Adapter } from "./gta5Adapter";
import { Witcher3Adapter } from "./witcher3Adapter";
import { SpidermanAdapter } from "./spidermanAdapter";
import { GodOfWarAdapter } from "./godOfWarAdapter";
import { EldenRingAdapter } from "./eldenRingAdapter";
import { UnityAdapter } from "./unityAdapter";
import { SourceEngineAdapter } from "./sourceAdapter";

class AdapterRegistry {
  private adapters: GameConfigAdapter[] = [];

  constructor() {
    this.register(new Cyberpunk2077Adapter());
    this.register(new Rdr2Adapter());
    this.register(new Gta5Adapter());
    this.register(new Witcher3Adapter());
    this.register(new SpidermanAdapter());
    this.register(new GodOfWarAdapter());
    this.register(new EldenRingAdapter());
    this.register(new UnrealEngineAdapter());
    this.register(new UnityAdapter());
    this.register(new SourceEngineAdapter());
  }

  public register(adapter: GameConfigAdapter) {
    this.adapters.push(adapter);
  }

  public getAll(): GameConfigAdapter[] {
    return this.adapters;
  }

  public findForGame(game: DetectedGameInfo): GameConfigAdapter | null {
    for (const adapter of this.adapters) {
      if (adapter.matches(game)) {
        return adapter;
      }
    }
    return null;
  }

  public getCapabilities(game: DetectedGameInfo): GameTuningCapability {
    const adapter = this.findForGame(game);

    if (adapter) {
      return {
        universalSupported: true,
        gameConfigSupported: true,
        optimizationSupported: true,
        driverProfileSupported: true,
        adapterName: adapter.name,
        adapterDescription: adapter.description,
        configLocation: adapter.getConfigPaths(game)[0] || null,
        configFound: true,
      };
    }

    // Generic / Unknown game capability: Universal Tuning & basic driver optimizations always work!
    return {
      universalSupported: true,
      gameConfigSupported: false,
      optimizationSupported: true,
      driverProfileSupported: true,
      adapterName: undefined,
      adapterDescription: "Universal tuning and driver-level optimization are fully available for this title.",
      configLocation: null,
      configFound: false,
    };
  }
}

export const adapterRegistry = new AdapterRegistry();
