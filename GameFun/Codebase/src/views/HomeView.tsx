import React from "react";
import { Game, Settings, StoreProviderInfo } from "../types";

export interface HomeViewProps {
  active: boolean;
  settings: Settings | null;
  recentGames: Game[];
  games: Game[];
  detectedInstalledStores: StoreProviderInfo[];
  storeGamesCountMap: Record<string, number>;
  homeGreeting: { greeting: string; sub: string };
  selRail: number;
  setSelRail: (idx: number) => void;
  selectGame: (g: Game) => void;
  previewBackground: (g: Game) => void;
  coverUrl: (path: string | null | undefined) => string | undefined;
  fmtTime: (minutes: number) => string;
  formatRelativeTime: (date: Date) => string;
  onSelectStore: (store: StoreProviderInfo) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  active,
  settings,
  recentGames,
  games,
  detectedInstalledStores,
  storeGamesCountMap,
  homeGreeting,
  selRail,
  setSelRail,
  selectGame,
  previewBackground,
  coverUrl,
  fmtTime,
  formatRelativeTime,
  onSelectStore,
}) => {
  const showHomeRecent = (settings?.home_show_recent ?? true) && recentGames.length > 0;
  const showHomeLaunchers = (settings?.home_show_launchers ?? true) && detectedInstalledStores.length > 0;
  const showHomeGames = settings?.home_show_games ?? true;
  const activeHomeSectionsCount = (showHomeRecent ? 1 : 0) + (showHomeLaunchers ? 1 : 0) + (showHomeGames ? 1 : 0);
  const isHomeBottomAligned = activeHomeSectionsCount <= 2;

  return (
    <div className={`view ${active ? "active" : ""}`}>
      <div id="home-dashboard" className={isHomeBottomAligned ? "home-bottom-aligned" : ""}>
        {/* Minimal & Elegant Personalized Greeting */}
        <div className="home-greeting-area">
          <h1 className="home-greeting-title">{homeGreeting.greeting}</h1>
          <div className="home-greeting-sub">{homeGreeting.sub}</div>
        </div>

        {/* Section 1: JUMP BACK IN (Recently Played) */}
        {showHomeRecent && (
          <div className="home-section">
            <div className="home-section-header">
              <span className="home-section-title">⚡ Jump Back In</span>
              <span style={{ fontSize: 11, color: "var(--text-dim)" }}>Recently Played</span>
            </div>
            <div className="home-recent-rail">
              {recentGames.map((g) => (
                <div
                  key={g.id}
                  data-game-id={g.id}
                  className="home-recent-card"
                  tabIndex={0}
                  onClick={() => {
                    const idx = games.findIndex((item) => item.id === g.id);
                    if (idx >= 0) setSelRail(idx);
                    selectGame(g);
                  }}
                  onFocus={() => {
                    const idx = games.findIndex((item) => item.id === g.id);
                    if (idx >= 0) setSelRail(idx);
                    previewBackground(g);
                  }}
                  onMouseEnter={() => {
                    const idx = games.findIndex((item) => item.id === g.id);
                    if (idx >= 0) setSelRail(idx);
                    previewBackground(g);
                  }}
                >
                  <div
                    className="home-recent-thumb"
                    style={{ backgroundImage: g.cover_path ? `url(${coverUrl(g.cover_path)})` : undefined }}
                  />
                  <div className="home-recent-info">
                    <div>
                      <div className="home-recent-name">{g.name}</div>
                      <div className="home-recent-sub">{g.last_played ? formatRelativeTime(new Date(g.last_played)) : "Recent"}</div>
                    </div>
                    <div className="home-recent-play-badge">
                      <span>▶ {fmtTime(g.total_playtime)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Section 2: INSTALLED LAUNCHERS HUB */}
        {showHomeLaunchers && (
          <div className="home-section">
            <div className="home-section-header">
              <span className="home-section-title">🎮 Connected Launchers</span>
              <span style={{ fontSize: 11, color: "var(--text-dim)" }}>Gaming Hub</span>
            </div>
            <div className="home-launcher-hub">
              {detectedInstalledStores.map((store) => (
                <div
                  key={store.id}
                  className="store-card"
                  tabIndex={0}
                  onClick={() => onSelectStore(store)}
                >
                  <div className="store-card-top">
                    <div className={`store-card-icon ${store.id}`}>
                      {store.id === "steam" ? "♨" : store.id === "epic" ? "E" : store.id === "gog" ? "G" : store.id === "xbox" ? "X" : "🎮"}
                    </div>
                    <div>
                      <div className="store-card-title">{store.display_name}</div>
                      <span className="store-card-badge">{storeGamesCountMap[store.id.toLowerCase()] || 0} Games</span>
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

        {/* Section 3: ALL TITLES RAIL */}
        {showHomeGames && (
          <div className="home-section">
            <div className="home-section-header">
              <span className="home-section-title">📂 Your Library</span>
              <span style={{ fontSize: 11, color: "var(--text-dim)" }}>{games.length} Titles</span>
            </div>
            <div className="rail">
              {games.map((g, i) => (
                <div
                  key={g.id}
                  data-game-id={g.id}
                  className={`card ${i === selRail ? "selected" : ""}`}
                  tabIndex={0}
                  style={{ backgroundImage: g.cover_path ? `url(${coverUrl(g.cover_path)})` : undefined }}
                  onClick={() => { setSelRail(i); selectGame(g); }}
                  onMouseEnter={() => { setSelRail(i); previewBackground(g); }}
                  onFocus={() => { setSelRail(i); previewBackground(g); }}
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
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
