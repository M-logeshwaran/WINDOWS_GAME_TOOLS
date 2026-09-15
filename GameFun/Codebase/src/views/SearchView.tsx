import React from "react";
import { OnlineSearchResultItem } from "../types";

export interface SearchViewProps {
  active: boolean;
  searchOnlineQuery: string;
  setSearchOnlineQuery: (q: string) => void;
  searchOnlineFilter: string;
  setSearchOnlineFilter: (f: string) => void;
  searchSortMode: "relevance" | "name" | "price_low_high" | "price_high_low" | "discount";
  setSearchSortMode: (m: "relevance" | "name" | "price_low_high" | "price_high_low" | "discount") => void;
  searchResults: OnlineSearchResultItem[];
  setSearchResults: (r: OnlineSearchResultItem[]) => void;
  searchingOnline: boolean;
  executeOnlineSearch: (query: string, filter?: string) => void;
  controllerConnected: boolean;
  openVirtualKeyboard: (title: string, value: string, onChange: (val: string) => void, placeholder?: string, onSubmit?: (val?: string) => void) => void;
  searchMainGames: OnlineSearchResultItem[];
  searchDlcItems: OnlineSearchResultItem[];
  openOnlineGameDetails: (item: OnlineSearchResultItem) => void;
  setOnlineBackgroundUrl: (url: string | null) => void;
  playSound: (kind: "switch" | "nav") => void;
}

export const SearchView: React.FC<SearchViewProps> = ({
  active,
  searchOnlineQuery,
  setSearchOnlineQuery,
  searchOnlineFilter,
  setSearchOnlineFilter,
  searchSortMode,
  setSearchSortMode,
  searchResults,
  setSearchResults,
  searchingOnline,
  executeOnlineSearch,
  controllerConnected,
  openVirtualKeyboard,
  searchMainGames,
  searchDlcItems,
  openOnlineGameDetails,
  setOnlineBackgroundUrl,
  playSound,
}) => {
  return (
    <div className={`view ${active ? "active" : ""}`}>
      <div id="search-view">
        <div className="search-header-bar">
          <h2 className="display" style={{ fontSize: 26 }}>Game Discovery</h2>
          <div className="search-input-box">
            <span>🔍</span>
            <input
              className="search-input-field"
              placeholder="Search PC games, Steam titles, DLC..."
              value={searchOnlineQuery}
              onChange={(e) => {
                const val = e.target.value;
                setSearchOnlineQuery(val);
                if (!val.trim()) {
                  setSearchResults([]);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  executeOnlineSearch(searchOnlineQuery, searchOnlineFilter);
                }
              }}
              onClick={() => {
                if (controllerConnected) {
                  openVirtualKeyboard(
                    "Search Games Online",
                    searchOnlineQuery,
                    (val) => {
                      setSearchOnlineQuery(val);
                      if (!val.trim()) {
                        setSearchResults([]);
                      }
                    },
                    "Type title name...",
                    (val) => {
                      if (val) executeOnlineSearch(val, searchOnlineFilter);
                    }
                  );
                }
              }}
              tabIndex={0}
            />
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: "6px 14px", fontSize: 12 }}
              disabled={searchingOnline || !searchOnlineQuery.trim()}
              onClick={() => executeOnlineSearch(searchOnlineQuery, searchOnlineFilter)}
              tabIndex={0}
            >
              {searchingOnline ? "Searching..." : "Search"}
            </button>
          </div>

          {/* Dynamic Store & Sort Filter Rails */}
          <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span className="filter-rail-label">STORE:</span>
              {["all", "steam", "epic", "xbox", "gog"].map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`tab ${searchOnlineFilter === st ? "active" : ""}`}
                  tabIndex={0}
                  onClick={() => {
                    setSearchOnlineFilter(st);
                    playSound("switch");
                    if (searchOnlineQuery.trim()) {
                      executeOnlineSearch(searchOnlineQuery, st);
                    }
                  }}
                >
                  {st === "all" ? "All Platforms" : st === "steam" ? "♨ Steam" : st === "epic" ? "E Epic Games" : st === "xbox" ? "X Xbox / MS" : "G GOG Galaxy"}
                </button>
              ))}
            </div>

            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span className="filter-rail-label">SORT:</span>
              {[
                { id: "relevance", label: "Relevance" },
                { id: "name", label: "A–Z" },
                { id: "price_low_high", label: "Price: Low to High" },
                { id: "price_high_low", label: "Price: High to Low" },
                { id: "discount", label: "Best Deals (% Off)" },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`tab ${searchSortMode === s.id ? "active" : ""}`}
                  tabIndex={0}
                  onClick={() => {
                    setSearchSortMode(s.id as any);
                    playSound("nav");
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Online Search Results */}
        {searchingOnline ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "60px 0" }}>
            <div style={{ fontSize: 16, color: "var(--text-dim)" }}>Searching games across digital stores...</div>
          </div>
        ) : searchResults.length === 0 ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "60px 20px", textAlign: "center" }}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>🌐</div>
            <h3 style={{ fontSize: 20, fontWeight: 700, marginBottom: 6 }}>Search & Discover Games</h3>
            <p style={{ color: "var(--text-dim)", maxWidth: 500, fontSize: 13 }}>
              Type a title in the search box above to browse store listings, compare prices, inspect artwork and descriptions, and add games directly to your GAMEFUN library representation.
            </p>
            <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
              {["Grand Theft Auto V", "Elden Ring", "Cyberpunk 2077", "Sekiro", "Skate"].map((sugg) => (
                <button
                  key={sugg}
                  type="button"
                  className="tab"
                  tabIndex={0}
                  onClick={() => {
                    setSearchOnlineQuery(sugg);
                    executeOnlineSearch(sugg, searchOnlineFilter);
                  }}
                >
                  {sugg}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            {/* 1. Main Games Grid */}
            {searchMainGames.length > 0 && (
              <div>
                <div className="filter-rail-label" style={{ marginBottom: 10, fontSize: 13 }}>
                  GAMES ({searchMainGames.length})
                </div>
                <div className="search-results-grid">
                  {searchMainGames.map((item) => (
                    <div
                      key={item.id}
                      className="search-card"
                      tabIndex={0}
                      style={{ backgroundImage: `url(${item.cover_image})` }}
                      onClick={() => openOnlineGameDetails(item)}
                      onFocus={() => {
                        const bg = item.background_image || item.header_image || item.cover_image;
                        if (bg) setOnlineBackgroundUrl(bg);
                      }}
                      onMouseEnter={() => {
                        const bg = item.background_image || item.header_image || item.cover_image;
                        if (bg) setOnlineBackgroundUrl(bg);
                      }}
                    >
                      <div className={`card-store-badge ${item.store_id}`}>{item.store_name}</div>
                      {item.is_installed && (
                        <div className="card-status-badge installed">✓ INSTALLED</div>
                      )}
                      {!item.is_installed && item.is_in_library && (
                        <div className="card-status-badge owned">IN LIBRARY</div>
                      )}
                      <div className="search-card-info">
                        <div className="search-card-title">{item.name}</div>
                        <div className="search-card-meta">
                          <span className="search-card-price">
                            {item.price?.formatted_price || "Check Store"}
                          </span>
                          {item.price && item.price.discount_percent > 0 && (
                            <span className="search-card-discount">-{item.price.discount_percent}%</span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 2. DLCs, Expansions & Add-ons Grid */}
            {searchDlcItems.length > 0 && (
              <div>
                <div className="filter-rail-label" style={{ marginBottom: 10, fontSize: 13, color: "var(--accent-b)" }}>
                  DLCS, EXPANSIONS & ADD-ONS ({searchDlcItems.length})
                </div>
                <div className="search-results-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))" }}>
                  {searchDlcItems.map((item) => (
                    <div
                      key={item.id}
                      className="search-card"
                      tabIndex={0}
                      style={{ backgroundImage: `url(${item.cover_image})`, minHeight: 220 }}
                      onClick={() => openOnlineGameDetails(item)}
                      onFocus={() => {
                        const bg = item.background_image || item.header_image || item.cover_image;
                        if (bg) setOnlineBackgroundUrl(bg);
                      }}
                      onMouseEnter={() => {
                        const bg = item.background_image || item.header_image || item.cover_image;
                        if (bg) setOnlineBackgroundUrl(bg);
                      }}
                    >
                      <div className="card-store-badge custom">DLC</div>
                      <div className="search-card-info">
                        <div className="search-card-title" style={{ fontSize: 12 }}>{item.name}</div>
                        <div className="search-card-meta">
                          <span className="search-card-price">
                            {item.price?.formatted_price || "Check Store"}
                          </span>
                          {item.price && item.price.discount_percent > 0 && (
                            <span className="search-card-discount">-{item.price.discount_percent}%</span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
