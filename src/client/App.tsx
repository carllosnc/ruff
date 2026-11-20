import { useCallback, useEffect, useState } from "react";
import { AnimatePresence } from "motion/react";
import type { FriendsResponse, Room, User } from "../shared/types";
import { api } from "./lib/api";
import { LoginView } from "./components/LoginView";
import { OnboardingView } from "./components/OnboardingView";
import { Sidebar } from "./components/Sidebar";
import { FriendsView } from "./components/FriendsView";
import { RoomChatView } from "./components/RoomChatView";
import { CreateRoomModal } from "./components/Modals";

export default function App() {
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
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400 text-sm">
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
    <div id="ruff-app" className="h-screen w-full flex bg-slate-950 text-slate-100 overflow-hidden">
      <Sidebar
        user={user}
        rooms={rooms}
        activeView={activeView}
        pendingRequestsCount={friends?.incoming?.length ?? 0}
        onSelectFriends={() => {
          setActiveView({ type: "friends" });
          loadDashboardData();
        }}
        onSelectRoom={(roomId) => setActiveView({ type: "room", roomId })}
        onOpenCreateRoom={() => setShowCreateRoom(true)}
        onJoinByCode={async (code) => {
          const { room } = await api.joinRoomByCode(code);
          await loadDashboardData();
          setActiveView({ type: "room", roomId: room.id });
        }}
        onLogout={async () => {
          await api.logout();
          setUser(null);
          setRooms([]);
        }}
      />

      <main className="flex-1 flex min-w-0 h-full overflow-hidden">
        {activeView.type === "friends" || !activeRoom ? (
          <FriendsView
            friends={friends}
            rooms={rooms}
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
        ) : (
          <RoomChatView
            room={activeRoom}
            rooms={rooms}
            currentUser={user}
            friends={friends.accepted}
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
