import { useCallback, useEffect, useState } from "react";
import { AnimatePresence } from "motion/react";
import { SidebarSimple } from "@phosphor-icons/react";
import type { FriendsResponse, Room, User } from "../shared/types";
import { api } from "./lib/api";
import { useTheme } from "./lib/theme";
import { LoginView } from "./components/LoginView";
import { OnboardingView } from "./components/OnboardingView";
import { Sidebar } from "./components/Sidebar";
import { FriendsView } from "./components/FriendsView";
import { RoomChatView } from "./components/RoomChatView";
import { CreateRoomModal } from "./components/Modals";

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [friends, setFriends] = useState<FriendsResponse>({
    accepted: [],
    incoming: [],
    outgoing: [],
  });
  const [activeView, setActiveView] = useState<
    { type: "friends" } | { type: "room"; roomId: string }
  >({ type: "friends" });
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(max-width: 767px)").matches : false
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) {
      return true;
    }
    try {
      return localStorage.getItem("ruff:sidebarCollapsed") === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = (e: MediaQueryListEvent) => {
      setIsMobile(e.matches);
      if (e.matches) {
        setSidebarCollapsed(true);
      } else {
        try {
          setSidebarCollapsed(localStorage.getItem("ruff:sidebarCollapsed") === "1");
        } catch {
          setSidebarCollapsed(false);
        }
      }
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (!window.matchMedia("(max-width: 767px)").matches) {
        try {
          localStorage.setItem("ruff:sidebarCollapsed", next ? "1" : "0");
        } catch {
          // ignore storage errors
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "\\") {
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleSidebar]);

  const loadDashboardData = useCallback(async () => {
    const [roomsRes, friendsRes] = await Promise.all([
      api.getRooms(),
      api.getFriends(),
    ]);
    setRooms(roomsRes.rooms);
    setFriends(friendsRes);
  }, []);

  useEffect(() => {
    api
      .me()
      .then(({ user }) => {
        setUser(user);
        if (user.is_onboarded === 1) {
          loadDashboardData();
        }
      })
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, [loadDashboardData]);

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-sapphire-925 text-sapphire-300 text-sm">
        Loading Ruff...
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView
        onSuccess={(u) => {
          setUser(u);
          if (u.is_onboarded === 1) loadDashboardData();
        }}
      />
    );
  }

  if (user.is_onboarded === 0) {
    return (
      <OnboardingView
        user={user}
        onComplete={(updated) => {
          setUser(updated);
          loadDashboardData();
        }}
      />
    );
  }

  const activeRoom =
    activeView.type === "room"
      ? rooms.find((r) => r.id === activeView.roomId) ?? null
      : null;

  return (
    <div id="ruff-app" className="h-dvh w-full flex bg-sapphire-925 text-sapphire-100 overflow-hidden">
      <Sidebar
        user={user}
        rooms={rooms}
        activeView={activeView}
        pendingRequestsCount={friends?.incoming?.length ?? 0}
        theme={theme}
        collapsed={sidebarCollapsed}
        isMobile={isMobile}
        onToggleCollapse={toggleSidebar}
        onToggleTheme={toggleTheme}
        onSelectFriends={() => {
          setActiveView({ type: "friends" });
          if (isMobile) setSidebarCollapsed(true);
          loadDashboardData();
        }}
        onSelectRoom={(roomId) => {
          setActiveView({ type: "room", roomId });
          if (isMobile) setSidebarCollapsed(true);
        }}
        onOpenCreateRoom={() => {
          if (isMobile) setSidebarCollapsed(true);
          setShowCreateRoom(true);
        }}
        onJoinByCode={async (code) => {
          const { room } = await api.joinRoomByCode(code);
          await loadDashboardData();
          setActiveView({ type: "room", roomId: room.id });
          if (isMobile) setSidebarCollapsed(true);
        }}
        onLogout={async () => {
          await api.logout();
          setUser(null);
          setRooms([]);
        }}
      />

      <main className="relative flex-1 flex min-w-0 h-full overflow-hidden">
        {activeView.type === "friends" || !activeRoom ? (
          <>
            {sidebarCollapsed && (
              <button
                type="button"
                onClick={toggleSidebar}
                title="Expand sidebar (Ctrl+\)"
                aria-label="Expand sidebar"
                className="absolute top-3.5 left-3 sm:left-4 z-20 p-1.5 rounded-lg border border-sapphire-800/80 bg-sapphire-900/90 text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800/80 transition-colors cursor-pointer"
              >
                <SidebarSimple size={19} />
              </button>
            )}
            <FriendsView
            friends={friends}
            rooms={rooms}
            sidebarCollapsed={sidebarCollapsed}
            onSendRequest={async (identifier) => {
              await api.requestFriend(identifier);
              await loadDashboardData();
            }}
            onRespond={async (friendId, action) => {
              await api.respondFriend(friendId, action);
              await loadDashboardData();
            }}
            onInviteToRoom={async (roomId, friendId) => {
              await api.inviteFriendToRoom(roomId, friendId);
            }}
            onStartDm={async (friendId) => {
              const { room } = await api.openDirectMessage(friendId);
              await loadDashboardData();
              setActiveView({ type: "room", roomId: room.id });
            }}
          />
          </>
        ) : (
          <RoomChatView
            room={activeRoom}
            rooms={rooms}
            currentUser={user}
            friends={friends.accepted}
            sidebarCollapsed={sidebarCollapsed}
            onToggleSidebar={toggleSidebar}
          />
        )}
      </main>

      <AnimatePresence>
        {showCreateRoom && (
          <CreateRoomModal
            key="create-room-modal"
            onClose={() => setShowCreateRoom(false)}
            onCreate={async (name) => {
              const { room } = await api.createRoom(name);
              await loadDashboardData();
              setActiveView({ type: "room", roomId: room.id });
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
