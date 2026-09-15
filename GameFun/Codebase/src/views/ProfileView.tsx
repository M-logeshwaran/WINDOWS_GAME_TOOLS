import React from "react";
import { Game, Profile, SteamProfileData, StoreProviderInfo } from "../types";

export interface ProfileBadge {
  id: string;
  icon: string;
  title: string;
  desc: string;
  unlocked: boolean;
}

export interface ProfileViewProps {
  active: boolean;
  profile: Profile | null;
  games: Game[];
  overallHistStats: {
    totalPlaytime: string;
    totalSessions: number;
  };
  steamProfileData: SteamProfileData | null;
  storeProviders: StoreProviderInfo[];
  profileBadges: ProfileBadge[];
  chooseProfileImage: () => void;
  saveProfileField: (field: keyof Profile, val: string) => void | Promise<void>;
  openVirtualKeyboard: (title: string, value: string, onChange: (val: string) => void, placeholder?: string) => void;
  onOpenProfileSyncModal: () => void;
  selectGame: (g: Game) => void;
  previewBackground: (g: Game) => void;
  coverUrl: (path: string | null | undefined) => string | undefined;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  active,
  profile,
  games,
  overallHistStats,
  steamProfileData,
  storeProviders,
  profileBadges,
  chooseProfileImage,
  saveProfileField,
  openVirtualKeyboard,
  onOpenProfileSyncModal,
  selectGame,
  previewBackground,
  coverUrl,
}) => {
  return (
    <div className={`view ${active ? "active" : ""}`}>
      <div id="profile" style={{ paddingBottom: 60 }}>
        <div className="profhead">
          <button className="avatar" onClick={chooseProfileImage} title="Change profile image">
            {profile?.profile_image ? (
              <img src={coverUrl(profile.profile_image)} alt="Profile" />
            ) : (
              (profile?.display_name || "P")[0].toUpperCase()
            )}
          </button>
          <div>
            <input
              className="profField"
              style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}
              value={profile?.display_name || ""}
              onChange={(e) => saveProfileField("display_name", e.target.value)}
              onClick={() =>
                openVirtualKeyboard(
                  "Edit Display Name",
                  profile?.display_name || "",
                  (val) => saveProfileField("display_name", val),
                  "Display name..."
                )
              }
              tabIndex={0}
            />
            <div>
              <input
                className="profField"
                placeholder="Add a bio…"
                style={{ width: 320, marginTop: 8 }}
                value={profile?.bio || ""}
                onChange={(e) => saveProfileField("bio", e.target.value)}
                onClick={() =>
                  openVirtualKeyboard(
                    "Edit Bio",
                    profile?.bio || "",
                    (val) => saveProfileField("bio", val),
                    "Add a bio..."
                  )
                }
                tabIndex={0}
              />
            </div>
            <div className="stats">
              <div className="stat"><b>{games.length}</b><span>Games in Library</span></div>
              <div className="stat"><b>{overallHistStats.totalPlaytime}</b><span>GameFun Playtime</span></div>
              <div className="stat"><b>{overallHistStats.totalSessions}</b><span>Sessions</span></div>
              <div className="stat"><b>{games.find((g) => g.favorite)?.name || "—"}</b><span>Favorite Game</span></div>
            </div>
          </div>
        </div>

        {/* Connected Accounts */}
        <div className="profile-section-title">Connected Store Accounts</div>
        <div className="connected-accounts-grid">
          <div className={`account-card ${profile?.steam_connected ? "connected" : ""}`}>
            <div className="account-info">
              <div className="account-name">♨ Steam</div>
              <div className="account-status">
                {profile?.steam_connected
                  ? `Connected · ${steamProfileData?.persona_name || profile?.steam_id || "Linked"}`
                  : "Not connected"}
              </div>
              {profile?.steam_connected && (
                <span style={{ fontSize: 10, color: "var(--text-dim)", marginTop: 2 }}>
                  Steam Hours: {steamProfileData?.total_steam_playtime_minutes ? `${Math.floor(steamProfileData.total_steam_playtime_minutes / 60)}h` : "Synced"}
                </span>
              )}
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: "6px 12px", fontSize: 11 }}
              onClick={onOpenProfileSyncModal}
              tabIndex={0}
            >
              {profile?.steam_connected ? "Sync / Edit" : "Connect Steam"}
            </button>
          </div>

          <div className="account-card">
            <div className="account-info">
              <div className="account-name">E Epic Games</div>
              <div className="account-status">{storeProviders.find((p) => p.id === "epic")?.installed ? "Detected on PC" : "Not Detected"}</div>
            </div>
          </div>

          <div className="account-card">
            <div className="account-info">
              <div className="account-name">G GOG Galaxy</div>
              <div className="account-status">{storeProviders.find((p) => p.id === "gog")?.installed ? "Detected on PC" : "Not Detected"}</div>
            </div>
          </div>

          <div className="account-card">
            <div className="account-info">
              <div className="account-name">X Xbox & Game Pass</div>
              <div className="account-status">Windows Gaming</div>
            </div>
          </div>
        </div>

        {/* GAMEFUN Badges */}
        <div className="profile-section-title">GAMEFUN Achievements & Badges</div>
        <div className="badges-grid">
          {profileBadges.map((badge) => (
            <div key={badge.id} className={`badge-card ${badge.unlocked ? "unlocked" : ""}`}>
              <div className="badge-icon">{badge.icon}</div>
              <div className="badge-title">{badge.title}</div>
              <div className="badge-desc">{badge.desc}</div>
            </div>
          ))}
        </div>

        <div className="rail-label">Favorite Games</div>
        <div className="rail">
          {games
            .filter((g) => g.favorite)
            .concat(games.slice(0, 6))
            .slice(0, 6)
            .map((g) => (
              <div
                key={g.id}
                className="card"
                tabIndex={0}
                onClick={() => selectGame(g)}
                onMouseEnter={() => previewBackground(g)}
                style={{ backgroundImage: g.cover_path ? `url(${coverUrl(g.cover_path)})` : undefined }}
              >
                <div className="cardname">{g.name}</div>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};
