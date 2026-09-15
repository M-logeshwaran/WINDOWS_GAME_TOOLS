import { GameSettingField, SettingOptionValue, OptimizationProfileType, HardwareInfo } from "../types";

export type DetectedGameInfo = {
  id: number;
  name: string;
  exe_path: string;
  working_directory?: string | null;
  store_id?: string | null;
  store_game_id?: string | null;
  canonical_game_id?: string | null;
};

export interface GameConfigAdapter {
  id: string;
  name: string;
  description: string;
  
  /**
   * Returns true if this adapter matches the given game (by name, exe, directory, or store id).
   */
  matches(game: DetectedGameInfo): boolean;
  
  /**
   * Discovers the candidate file paths for the game's configuration file on Windows.
   */
  getConfigPaths(game: DetectedGameInfo): string[];
  
  /**
   * Returns the list of configurable setting fields supported by this game adapter.
   */
  getSettingFields(): GameSettingField[];
  
  /**
   * Parses the raw configuration file content into a key-value map of setting IDs to values.
   */
  parse(rawContent: string): Record<string, SettingOptionValue>;
  
  /**
   * Serializes the modified key-value map back into the game's native configuration format,
   * preserving comments, structure, and unrelated settings.
   */
  serialize(originalContent: string, currentValues: Record<string, SettingOptionValue>): string;
  
  /**
   * Validates values against known valid ranges/options for this game.
   */
  validate(values: Record<string, SettingOptionValue>): { valid: boolean; errors: string[] };

  /**
   * Generates profile-specific setting recommendations based on hardware and target profile.
   */
  getProfileRecommendations(
    profile: OptimizationProfileType,
    targetFps: number,
    hardware: HardwareInfo
  ): Record<string, SettingOptionValue>;
}
