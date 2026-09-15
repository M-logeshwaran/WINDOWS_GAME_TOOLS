import React from "react";
import { Game, StoreProviderInfo, SortMode, SortDirection, LibraryView as LibViewType } from "../types";

export interface LibraryViewProps {
  active: boolean;
  games: Game[];
  visibleGames: Game[];
  search: string;
  setSearch: (s: string) => void;
  openVirtualKeyboard: (title: string, value: string, onChange: (val: string) => void, placeholder?: string) => void;
  selectedTag: string | null;
  setSelectedTag: (tag: string | null) => void;
  libStoreFilter: string;
  setLibStoreFilter: (store: string) => void;
  sortMode: SortMode;
  setSortMode: (m: SortMode) => void;
  setSortDirection: (d: SortDirection) => void;
  libTypeFilter: "all" | "games" | "stores";
  setLibTypeFilter: (t: "all" | "games" | "stores") => void;
  libraryView: LibViewType;
  setLibraryView: (v: LibViewType) => void;
  saveLibrarySetting: (key: any, val: string) => void | Promise<void>;
  scanningPhase: "idle" | "scanning" | "done";
  scanAllLaunchersFlow: () => void;
  detectedInstalledStores: StoreProviderInfo[];
  storeGamesCountMap: Record<string, number>;
  onOpenFilterModal: () => void;
  onSelectStore: (store: StoreProviderInfo) => void;
  selectGame: (g: Game) => void;
  previewBackground: (g: Game) => void;
  deleteGame: (g: Game) => void;
  toggleFavorite: (g: Game) => void;
  startEditingGame: (g: Game) => void;
  handleAddGame: () => void;
  launchGame: (g: Game) => void;
  coverUrl: (path: string | null | undefined) => string | undefined;
  fmtTime: (minutes: number) => string;
  parseTags: (tagsStr?: string | null) => string[];
  playSound: (kind: "switch" | "nav") => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  active,
  games,
  visibleGames,
  search,
  setSearch,
  openVirtualKeyboard,
  selectedTag,
  setSelectedTag,
  libStoreFilter,
  setLibStoreFilter,
  sortMode,
  setSortMode,
  setSortDirection,
  libTypeFilter,
  setLibTypeFilter,
  libraryView,
  setLibraryView,
  saveLibrarySetting,
  scanningPhase,
  scanAllLaunchersFlow,
  detectedInstalledStores,
  storeGamesCountMap,
  onOpenFilterModal,
  onSelectStore,
  selectGame,
  previewBackground,
  deleteGame,
  toggleFavorite,
  startEditingGame,
  handleAddGame,
  launchGame,
  coverUrl,
  fmtTime,
  parseTags,
  playSound,
}) => {
  return (
    <div className={`view ${active ? "active" : ""}`}>
      <div id="library">
        <div className="libhead">
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", width: "100%", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", flex: "1 1 auto" }}>
              <h2 className="display" style={{ fontSize: 26, margin: 0 }}>Library</h2>

              <input
                className="library-search"
                style={{ minWidth: 200, maxWidth: 340, flex: "1 1 auto" }}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onClick={() => {
                  openVirtualKeyboard("Search Library", search, setSearch, "Search games & tags...");
                }}
                tabIndex={0}
                placeholder="Search games & tags..."
                aria-label="Search games"
              />

              {/* Unified Filter & Sort Pop-Up Button */}
              <button
                type="button"
                className={`btn ${selectedTag || libStoreFilter !== "all" || sortMode !== "date_added" ? "btn-primary" : "btn-ghost"}`}
                style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 16px" }}
                tabIndex={0}
                onClick={onOpenFilterModal}
              >
                <span>⚡ Filters & Sorting</span>
                {(selectedTag || libStoreFilter !== "all" || sortMode !== "date_added") && (
                  <span className="active-filter-dot" />
                )}
              </button>

              {/* Quick Category Tabs */}
              <div style={{ display: "flex", gap: 6 }}>
                {(["all", "games", "stores"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`tab ${libTypeFilter === t ? "active" : ""}`}
                    tabIndex={0}
                    onClick={() => { setLibTypeFilter(t); playSound("switch"); }}
                  >
                    {t === "all" ? `All (${games.length})` : t === "games" ? "Games" : "Stores"}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button
                type="button"
                className="btn btn-ghost steam-scan"
                onClick={scanAllLaunchersFlow}
                disabled={scanningPhase === "scanning"}
                tabIndex={0}
              >
                {scanningPhase === "scanning" ? "Scanning..." : "🔍 Scan"}
              </button>

              <div className="library-controls" style={{ margin: 0 }}>
                <button
                  type="button"
                  className={`tab ${libraryView === "grid" ? "active" : ""}`}
                  onClick={() => { setLibraryView("grid"); saveLibrarySetting("library_view", "grid"); playSound("switch"); }}
                  tabIndex={0}
                  title="Grid View"
                >
                  ▦
                </button>
                <button
                  type="button"
                  className={`tab ${libraryView === "list" ? "active" : ""}`}
                  onClick={() => { setLibraryView("list"); saveLibrarySetting("library_view", "list"); playSound("switch"); }}
                  tabIndex={0}
                  title="List View"
                >
                  ☰
                </button>
              </div>
            </div>
          </div>

          {/* Active Filter Chips Bar */}
          {(selectedTag || libStoreFilter !== "all" || sortMode !== "date_added") && (
            <div className="active-filter-chips-bar">
              <span style={{ fontSize: 11, color: "var(--text-dim)", textTransform: "uppercase", fontWeight: 700 }}>Active Filters:</span>
              {libStoreFilter !== "all" && (
                <span className="filter-chip" tabIndex={0} onClick={() => setLibStoreFilter("all")}>
                  Store: {libStoreFilter.toUpperCase()} ✕
                </span>
              )}
              {selectedTag && (
                <span className="filter-chip" tabIndex={0} onClick={() => setSelectedTag(null)}>
                  Tag: {selectedTag} ✕
                </span>
              )}
              {sortMode !== "date_added" && (
                <span className="filter-chip" tabIndex={0} onClick={() => setSortMode("date_added")}>
                  Sort: {sortMode} ✕
                </span>
              )}
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: "3px 8px", fontSize: 11 }}
                tabIndex={0}
                onClick={() => {
                  setLibStoreFilter("all");
                  setSelectedTag(null);
                  setSortMode("date_added");
                  setSortDirection("descending");
                }}
              >
                Clear All
              </button>
            </div>
          )}
        </div>

        {/* Stores Cards (When STORES or ALL filter is active) */}
        {(libTypeFilter === "stores" || (libTypeFilter === "all" && libStoreFilter === "all" && !search)) && detectedInstalledStores.length > 0 && (
          <div style={{ marginBottom: 20 }}>
            <div className="filter-rail-label" style={{ marginBottom: 8 }}>INSTALLED LAUNCHERS</div>
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
              {detectedInstalledStores.map((st) => (
                <div
                  key={st.id}
                  className="store-card"
                  tabIndex={0}
                  onClick={() => onSelectStore(st)}
                >
                  <div className="store-card-top">
                    <div className={`store-card-icon ${st.id}`}>
                      {st.id === "steam" ? "♨" : st.id === "epic" ? "E" : st.id === "gog" ? "G" : "🎮"}
                    </div>
                    <div>
                      <div className="store-card-title">{st.display_name}</div>
                      <span className="store-card-badge">{storeGamesCountMap[st.id.toLowerCase()] || 0} Games</span>
                    </div>
                  </div>
                  <div className="store-card-hint">
                    <span>Launcher Options</span>
                    <span>→</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Library Grid or List */}
        {libTypeFilter !== "stores" && (
          libraryView === "grid" ? (
            <div className="grid">
              {visibleGames.map((g) => (
                <div
                  key={g.id}
                  data-game-id={g.id}
                  className="card"
                  tabIndex={0}
                  style={{ backgroundImage: g.cover_path ? `url(${coverUrl(g.cover_path)})` : undefined }}
                  onClick={() => selectGame(g)}
                  onMouseEnter={() => previewBackground(g)}
                  onFocus={() => previewBackground(g)}
                  onContextMenu={(e) => { e.preventDefault(); deleteGame(g); }}
                >
                  {g.store_id && g.store_id !== "custom" && (
                    <div className={`card-store-badge ${g.store_id}`}>{g.store_id}</div>
                  )}
                  {g.favorite && <div className="fav">★</div>}
                  <div className="cardname">{g.name}</div>
                  <div className="card-hover-info">
                    <strong>{g.name}</strong>
                    <span>{fmtTime(g.total_playtime)} played · {g.launch_count} launches</span>
                    <span>{g.last_played ? `Last played ${new Date(g.last_played).toLocaleDateString()}` : "Never played"}</span>
                    {parseTags(g.tags).length > 0 && (
                      <div className="card-tags">
                        {parseTags(g.tags).slice(0, 4).map((t) => (
                          <span key={t} className="card-tag-badge">🏷 {t}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div
                    style={{ position: "absolute", top: 8, left: g.store_id && g.store_id !== "custom" ? 60 : 8, fontSize: 12, cursor: "pointer", zIndex: 2 }}
                    onClick={(e) => { e.stopPropagation(); toggleFavorite(g); }}
                  >
                    {g.favorite ? "★" : "☆"}
                  </div>
                  <button
                    className="card-edit"
                    tabIndex={-1}
                    title={`Edit ${g.name}`}
                    aria-label={`Edit ${g.name}`}
                    onClick={(e) => { e.stopPropagation(); startEditingGame(g); }}
                  >
                    ✎
                  </button>
                </div>
              ))}
              <div className="addcard" tabIndex={0} onClick={handleAddGame}>
                <div className="plus">+</div>
                <div>Add Game</div>
              </div>
            </div>
          ) : (
            <div className="game-list">
              {visibleGames.map((g) => (
                <div className="game-list-row" key={g.id} data-game-id={g.id} tabIndex={0} onClick={() => selectGame(g)} onMouseEnter={() => previewBackground(g)} onFocus={() => previewBackground(g)}>
                  <div className="histthumb" style={{ backgroundImage: g.cover_path ? `url(${coverUrl(g.cover_path)})` : undefined }} />
                  <div className="game-list-name">
                    <b>{g.name}</b>
                    <span>{g.last_played ? new Date(g.last_played).toLocaleDateString() : "Never played"}</span>
                    {g.store_id && g.store_id !== "custom" && (
                      <span style={{ fontSize: 10, color: "var(--accent-b)", textTransform: "uppercase", fontWeight: 700 }}>
                        • {g.store_id}
                      </span>
                    )}
                  </div>
                  <span>{fmtTime(g.total_playtime)}</span><span>{g.launch_count} launches</span>
                  <button className="btn btn-primary list-play" onClick={(e) => { e.stopPropagation(); launchGame(g); }}>Play</button>
                </div>
              ))}
              <div className="addcard list-add" tabIndex={0} onClick={handleAddGame}><div className="plus">+</div><div>Add Game</div></div>
            </div>
          )
        )}
        <div style={{ color: "var(--text-faint)", fontSize: 12 }}>Options (Circle / X) opens context actions. Right-click or Secondary removes a game.</div>
      </div>
    </div>
  );
};
