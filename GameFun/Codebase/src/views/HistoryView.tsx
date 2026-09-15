import React from "react";
import {
  Game,
  HistoryRow,
  HistoryViewMode,
  HistoryDateFilter,
  HistorySortMode,
  ActiveSessionDto,
  DateGroup,
} from "../types";

export interface HistoryViewProps {
  active: boolean;
  overallHistStats: {
    totalPlaytime: string;
    uniqueGames: number;
    totalSessions: number;
    todayPlaytime: string;
    weekPlaytime: string;
  };
  activeSessions: ActiveSessionDto[];
  games: Game[];
  history: HistoryRow[];
  histDateGroups: DateGroup[];
  historyLayout: HistoryViewMode;
  handleSetHistoryLayout: (l: HistoryViewMode) => void;
  histSearch: string;
  setHistSearch: (s: string) => void;
  histDateFilter: HistoryDateFilter;
  setHistDateFilter: (f: HistoryDateFilter) => void;
  histStoreFilter: string;
  setHistStoreFilter: (s: string) => void;
  histGameFilter: number | "all";
  setHistGameFilter: (g: number | "all") => void;
  histSortMode: HistorySortMode;
  setHistSortMode: (m: HistorySortMode) => void;
  handleExportJson: () => void;
  handleExportCsv: () => void;
  onOpenClearConfirm: () => void;
  onClearFilters: () => void;
  selectGame: (g: Game) => void;
  openGameDetail: (g: Game) => void;
  launchGame: (g: Game) => void;
  previewBackground: (g: Game) => void;
  coverUrl: (path: string | null | undefined) => string | undefined;
  formatRelativeTime: (date: Date) => string;
  formatHistDuration: (sec: number, min?: number) => string;
  formatExactTime: (date: Date) => string;
  playSound: (kind: "nav" | "switch") => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  active,
  overallHistStats,
  activeSessions,
  games,
  history,
  histDateGroups,
  historyLayout,
  handleSetHistoryLayout,
  histSearch,
  setHistSearch,
  histDateFilter,
  setHistDateFilter,
  histStoreFilter,
  setHistStoreFilter,
  histGameFilter,
  setHistGameFilter,
  histSortMode,
  setHistSortMode,
  handleExportJson,
  handleExportCsv,
  onOpenClearConfirm,
  onClearFilters,
  selectGame,
  openGameDetail,
  launchGame,
  previewBackground,
  coverUrl,
  formatRelativeTime,
  formatHistDuration,
  formatExactTime,
  playSound,
}) => {
  return (
    <div className={`view ${active ? "active" : ""}`}>
      <div id="history-console" className="history-container">
        {/* Header with Compact Stats */}
        <div className="hist-header">
          <div className="hist-title-area">
            <h2 className="display hist-title">History</h2>
            <span className="hist-subtitle">Your gaming activity dashboard</span>
          </div>

          <div className="hist-stats-pills">
            <div className="hist-pill" title="Total Lifetime Playtime across all games">
              <span className="hist-pill-lbl">TOTAL PLAYTIME</span>
              <strong className="hist-pill-val">{overallHistStats.totalPlaytime}</strong>
            </div>
            <div className="hist-pill" title="Number of games you have played">
              <span className="hist-pill-lbl">GAMES PLAYED</span>
              <strong className="hist-pill-val">{overallHistStats.uniqueGames}</strong>
            </div>
            <div className="hist-pill" title="Total number of game sessions launched">
              <span className="hist-pill-lbl">SESSIONS</span>
              <strong className="hist-pill-val">{overallHistStats.totalSessions}</strong>
            </div>
            <div className="hist-pill" title="Playtime recorded today">
              <span className="hist-pill-lbl">TODAY</span>
              <strong className="hist-pill-val accent-text">{overallHistStats.todayPlaytime}</strong>
            </div>
            <div className="hist-pill" title="Playtime recorded in the last 7 days">
              <span className="hist-pill-lbl">THIS WEEK</span>
              <strong className="hist-pill-val">{overallHistStats.weekPlaytime}</strong>
            </div>
          </div>
        </div>

        {/* Live Active Sessions */}
        {activeSessions.map((activeSess) => {
          const liveGame = games.find((g) => g.id === activeSess.game_id);
          return (
            <div
              key={activeSess.game_id}
              className="hist-live-banner"
              tabIndex={0}
              onClick={() => liveGame && selectGame(liveGame)}
            >
              <div
                className="hist-live-thumb"
                style={{ backgroundImage: liveGame?.cover_path ? `url(${coverUrl(liveGame.cover_path)})` : undefined }}
              />
              <div className="hist-live-info">
                <div className="hist-live-badge">
                  <span className="hist-live-dot" />
                  <span>PLAYING NOW</span>
                </div>
                <strong className="hist-live-title">{activeSess.game_name}</strong>
                <span className="hist-live-meta">Session in progress · Started {formatRelativeTime(new Date(activeSess.start_time))}</span>
              </div>
              <div className="hist-live-time">
                <span className="hist-live-time-lbl">LIVE TIME</span>
                <strong className="hist-live-time-val">{formatHistDuration(activeSess.duration_seconds)}</strong>
              </div>
            </div>
          );
        })}

        {/* Filter & Control Bar */}
        <div className="hist-toolbar">
          <div className="hist-view-modes" role="tablist">
            <button
              className={`hist-view-btn ${historyLayout === "grid" ? "active" : ""}`}
              onClick={() => handleSetHistoryLayout("grid")}
              tabIndex={0}
              title="Grid View"
            >
              <span className="hist-icon">⊞</span> Grid
            </button>
            <button
              className={`hist-view-btn ${historyLayout === "compact" ? "active" : ""}`}
              onClick={() => handleSetHistoryLayout("compact")}
              tabIndex={0}
              title="Compact Grid"
            >
              <span className="hist-icon">▦</span> Compact
            </button>
            <button
              className={`hist-view-btn ${historyLayout === "list" ? "active" : ""}`}
              onClick={() => handleSetHistoryLayout("list")}
              tabIndex={0}
              title="List View"
            >
              <span className="hist-icon">☰</span> List
            </button>
            <button
              className={`hist-view-btn ${historyLayout === "timeline" ? "active" : ""}`}
              onClick={() => handleSetHistoryLayout("timeline")}
              tabIndex={0}
              title="Timeline Stream"
            >
              <span className="hist-icon">⏱</span> Timeline
            </button>
          </div>

          <div className="hist-filters-group">
            <input
              className="hist-search-input"
              type="text"
              placeholder="Search history..."
              value={histSearch}
              onChange={(e) => setHistSearch(e.target.value)}
              tabIndex={0}
            />

            <select
              className="hist-select"
              value={histDateFilter}
              onChange={(e) => {
                setHistDateFilter(e.target.value as HistoryDateFilter);
                playSound("nav");
              }}
              tabIndex={0}
              aria-label="Filter by Date"
            >
              <option value="all">📅 All Time</option>
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="7days">Last 7 Days</option>
              <option value="30days">Last 30 Days</option>
              <option value="this_month">This Month</option>
              <option value="last_month">Last Month</option>
              <option value="this_year">This Year</option>
            </select>

            <select
              className="hist-select"
              value={histStoreFilter}
              onChange={(e) => {
                setHistStoreFilter(e.target.value);
                playSound("nav");
              }}
              tabIndex={0}
              aria-label="Filter by Store"
            >
              <option value="all">🏪 All Stores</option>
              <option value="steam">Steam</option>
              <option value="epic">Epic Games</option>
              <option value="gog">GOG Galaxy</option>
              <option value="custom">Custom Games</option>
            </select>

            <select
              className="hist-select"
              value={histGameFilter}
              onChange={(e) => {
                setHistGameFilter(e.target.value === "all" ? "all" : Number(e.target.value));
                playSound("nav");
              }}
              tabIndex={0}
              aria-label="Filter by Game"
            >
              <option value="all">🎮 All Games</option>
              {games.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>

            <select
              className="hist-select"
              value={histSortMode}
              onChange={(e) => {
                setHistSortMode(e.target.value as HistorySortMode);
                playSound("nav");
              }}
              tabIndex={0}
              aria-label="Sort History"
            >
              <option value="recent">Recently Played</option>
              <option value="playtime">Most Played</option>
              <option value="sessions">Most Sessions</option>
              <option value="longest">Longest Session</option>
              <option value="name">Alphabetical</option>
            </select>

            <div className="hist-actions-dropdown">
              <button
                className="btn btn-ghost hist-export-btn"
                onClick={handleExportJson}
                title="Export as JSON"
                tabIndex={0}
              >
                📥 JSON
              </button>
              <button
                className="btn btn-ghost hist-export-btn"
                onClick={handleExportCsv}
                title="Export as CSV"
                tabIndex={0}
              >
                📄 CSV
              </button>
              <button
                className="btn btn-ghost hist-clear-btn"
                onClick={onOpenClearConfirm}
                title="Clear gaming history"
                tabIndex={0}
              >
                🗑 Clear
              </button>
            </div>
          </div>
        </div>

        {/* Date Groups */}
        <div className="hist-content-area">
          {history.length === 0 ? (
            <div className="hist-empty-state">
              <div className="hist-empty-icon">🎮</div>
              <h3>NO GAMING HISTORY YET</h3>
              <p>Launch a game from your Library and your play sessions and statistics will appear here.</p>
            </div>
          ) : histDateGroups.length === 0 ? (
            <div className="hist-empty-state">
              <div className="hist-empty-icon">🔍</div>
              <h3>NO SESSIONS FOUND</h3>
              <p>No activity matched your current filters.</p>
              <button
                className="btn btn-primary"
                style={{ marginTop: 12 }}
                onClick={onClearFilters}
                tabIndex={0}
              >
                Clear Filters
              </button>
            </div>
          ) : (
            histDateGroups.map((dateGrp) => (
              <div key={dateGrp.key} className="hist-date-section">
                <div className="hist-date-header">
                  <div className="hist-date-title-wrap">
                    <h3 className="hist-date-label">{dateGrp.label}</h3>
                    {dateGrp.subLabel && <span className="hist-date-sub">{dateGrp.subLabel}</span>}
                  </div>
                  <div className="hist-date-summary">
                    <span>{dateGrp.gameGroups.length} {dateGrp.gameGroups.length === 1 ? "game" : "games"}</span>
                    <span className="hist-dot">•</span>
                    <span>{dateGrp.sessionCount} {dateGrp.sessionCount === 1 ? "session" : "sessions"}</span>
                    <span className="hist-dot">•</span>
                    <strong className="accent-text">{formatHistDuration(dateGrp.totalDurationSeconds, dateGrp.totalDurationMinutes)}</strong>
                  </div>
                </div>

                {historyLayout === "timeline" ? (
                  <div className="hist-timeline-list">
                    {dateGrp.gameGroups.map((grp) =>
                      grp.sessions.map((sess) => (
                        <div
                          key={sess.id}
                          className="hist-timeline-item"
                          tabIndex={0}
                          onClick={() => grp.game && selectGame(grp.game)}
                          onMouseEnter={() => grp.game && previewBackground(grp.game)}
                        >
                          <div className="hist-timeline-marker"><span className="hist-timeline-dot" /></div>
                          <div className="hist-timeline-time">{formatExactTime(sess.startDate)}</div>
                          <div
                            className="hist-timeline-thumb"
                            style={{ backgroundImage: grp.game?.cover_path ? `url(${coverUrl(grp.game.cover_path)})` : undefined }}
                          />
                          <div className="hist-timeline-body">
                            <strong className="hist-timeline-title">{grp.gameName}</strong>
                            <span className="hist-timeline-range">
                              {formatExactTime(sess.startDate)} → {formatExactTime(sess.endDate)}
                            </span>
                          </div>
                          <div className="hist-timeline-dur">
                            <span className="hist-dur-badge">{sess.formattedDuration}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                ) : historyLayout === "list" ? (
                  <div className="hist-list-wrap">
                    {dateGrp.gameGroups.map((grp) => (
                      <div key={grp.gameId} className="hist-list-card">
                        <div
                          className="hist-list-row"
                          tabIndex={0}
                          onClick={() => grp.game && openGameDetail(grp.game)}
                          onMouseEnter={() => grp.game && previewBackground(grp.game)}
                        >
                          <div
                            className="hist-list-thumb"
                            style={{ backgroundImage: grp.game?.cover_path ? `url(${coverUrl(grp.game.cover_path)})` : undefined }}
                          />
                          <div className="hist-list-info">
                            <strong className="hist-list-title">{grp.gameName}</strong>
                            <span className="hist-list-meta">
                              {grp.sessionCount} {grp.sessionCount === 1 ? "session" : "sessions"} · Last played {grp.lastPlayedFormatted}
                            </span>
                          </div>
                          <div className="hist-list-duration">
                            <strong className="hist-list-dur-text">
                              {formatHistDuration(grp.totalDurationSeconds, grp.totalDurationMinutes)}
                            </strong>
                          </div>
                          <div className="hist-list-actions" onClick={(e) => e.stopPropagation()}>
                            {grp.game && (
                              <button
                                className="btn btn-ghost hist-btn-sm"
                                onClick={() => grp.game && openGameDetail(grp.game)}
                                title="View detailed statistics"
                                tabIndex={0}
                              >
                                Stats
                              </button>
                            )}
                            {grp.game && (
                              <button
                                className="btn btn-primary hist-btn-sm"
                                onClick={() => grp.game && launchGame(grp.game)}
                                title="Play now"
                                tabIndex={0}
                              >
                                Play
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className={`hist-cards-grid ${historyLayout === "compact" ? "compact-grid" : ""}`}>
                    {dateGrp.gameGroups.map((grp) => (
                      <div
                        key={grp.gameId}
                        className="hist-card"
                        tabIndex={0}
                        onClick={() => grp.game && openGameDetail(grp.game)}
                        onMouseEnter={() => grp.game && previewBackground(grp.game)}
                      >
                        <div className="hist-card-main">
                          <div
                            className="hist-card-cover"
                            style={{ backgroundImage: grp.game?.cover_path ? `url(${coverUrl(grp.game.cover_path)})` : undefined }}
                          >
                            {!grp.game?.cover_path && <span className="hist-cover-fallback">🎮</span>}
                            <div className="hist-card-badge">{grp.sessionCount} {grp.sessionCount === 1 ? "session" : "sessions"}</div>
                          </div>

                          <div className="hist-card-body">
                            <div className="hist-card-header-row">
                              <h4 className="hist-card-name" title={grp.gameName}>
                                {grp.gameName}
                              </h4>
                              <span className="hist-card-total-time">
                                {formatHistDuration(grp.totalDurationSeconds, grp.totalDurationMinutes)}
                              </span>
                            </div>

                            <div className="hist-card-meta-row">
                              <span className="hist-card-last-played">Last played {grp.lastPlayedFormatted}</span>
                            </div>

                            <div className="hist-card-session-bar">
                              {grp.sessions.slice(0, 5).map((s) => (
                                <span
                                  key={s.id}
                                  className="hist-card-session-chip"
                                  title={`${formatExactTime(s.startDate)} · ${s.formattedDuration}`}
                                >
                                  {s.formattedDuration}
                                </span>
                              ))}
                              {grp.sessions.length > 5 && (
                                <span className="hist-card-session-more">+{grp.sessions.length - 5}</span>
                              )}
                            </div>

                            <div className="hist-card-footer" onClick={(e) => e.stopPropagation()}>
                              <div style={{ fontSize: 11.5, color: "var(--text-dim)" }}>
                                {grp.sessionCount} {grp.sessionCount === 1 ? "session" : "sessions"} today
                              </div>

                              <div className="hist-card-actions">
                                {grp.game && (
                                  <button
                                    className="btn btn-ghost hist-btn-xs"
                                    onClick={() => grp.game && openGameDetail(grp.game)}
                                    title="View game statistics"
                                    tabIndex={0}
                                  >
                                    Stats
                                  </button>
                                )}
                                {grp.game && (
                                  <button
                                    className="btn btn-primary hist-btn-xs"
                                    onClick={() => grp.game && launchGame(grp.game)}
                                    title="Launch game"
                                    tabIndex={0}
                                  >
                                    Play
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
