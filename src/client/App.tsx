import { Suspense, lazy, useEffect, useState } from "react";
import type { GuestSession, Room, User } from "../shared/types";
import { api } from "./lib/api";
import { getInviteCodeFromLocation, isNotFoundRoute } from "./lib/invite";
import { usePreferences } from "./lib/preferences";
import { applyTheme, useTheme } from "./lib/theme";
import { useToast } from "./hooks/useToast";
import { MeetHomeView } from "./components/MeetHomeView";
import { ToastPill } from "./components/ui/Toast";

const GuestJoinView = lazy(() =>
  import("./components/GuestJoinView").then((m) => ({ default: m.GuestJoinView }))
);
const NotFoundView = lazy(() =>
  import("./components/NotFoundView").then((m) => ({ default: m.NotFoundView }))
);
const RoomChatView = lazy(() =>
  import("./components/RoomChatView").then((m) => ({ default: m.RoomChatView }))
);
const FloatingSettings = lazy(() =>
  import("./components/FloatingSettings").then((m) => ({ default: m.FloatingSettings }))
);

export default function App() {
  const { theme, setTheme } = useTheme();
  const { preferences, updatePreferences } = usePreferences();
  const { toast, showToast } = useToast(4000);

  const [guestSession, setGuestSession] = useState<GuestSession | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [activeRoom, setActiveRoom] = useState<Room | null>(null);
  const [inviteCode, setInviteCode] = useState<string | null>(() =>
    getInviteCodeFromLocation()
  );
  const [isNotFound, setIsNotFound] = useState<boolean>(() => isNotFoundRoute());

  useEffect(() => {
    document.title = activeRoom
      ? `${activeRoom.name} · Ruff`
      : isNotFound
      ? "404 · Ruff"
      : "Ruff — Instant Ephemeral Rooms";
  }, [activeRoom, isNotFound]);

  useEffect(() => {
    const onPopState = () => {
      const code = getInviteCodeFromLocation();
      setInviteCode(code);
      setIsNotFound(isNotFoundRoute());
      if (!code) {
        setActiveRoom(null);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const initialInvite = getInviteCodeFromLocation();

    api
      .getGuestSession()
      .catch(() => ({ guest: null }))
      .then(async (guestRes) => {
        if (cancelled) return;
        const guest = guestRes?.guest ?? null;
        setGuestSession(guest);

        if (!initialInvite || !guest) return;

        try {
          const { room: publicRoom } = await api.getRoomByInvite(initialInvite);
          if (!cancelled && guest.roomIds.includes(publicRoom.id)) {
            setActiveRoom({
              id: publicRoom.id,
              name: publicRoom.name,
              type: publicRoom.type,
              workspace_id: null,
              owner_id: "",
              invite_code: publicRoom.invite_code,
              created_at: publicRoom.created_at,
              role: "member",
            });
          }
        } catch {
          // Let GuestJoinView display invalid invite error
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingSession(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveName = async (displayName: string) => {
    const { guest } = await api.updateGuestProfile(displayName);
    setGuestSession(guest);
  };

  if (checkingSession) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-sapphire-925 text-sapphire-300 text-sm">
        Loading Ruff...
      </div>
    );
  }

  const handleToggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    applyTheme(nextTheme, true);
  };

  const currentDisplayName = guestSession?.displayName ?? "Guest";

  let content: React.ReactNode;

  if (activeRoom) {
    const currentUser: User = {
      id: guestSession?.id ?? "guest",
      email: "",
      username: "guest",
      display_name: guestSession?.displayName ?? "Guest",
      avatar_url: null,
      bio: null,
      is_onboarded: 1,
      created_at: Date.now(),
    };

    content = (
      <div id="ruff-app" className="h-dvh w-full flex bg-sapphire-925 text-sapphire-100 overflow-hidden">
        <main className="relative flex-1 flex min-w-0 h-full overflow-hidden">
          <RoomChatView
            key={activeRoom.id}
            room={activeRoom}
            rooms={[activeRoom]}
            currentUser={currentUser}
            friends={[]}
            isGuest={true}
            preferences={preferences}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onOpenSettings={() => setSettingsOpen(true)}
            onLeaveGuestRoom={(reason) => {
              setActiveRoom(null);
              setInviteCode(null);
              window.history.pushState(null, "", "/");
              if (typeof reason === "string" && reason) showToast(reason);
            }}
          />
        </main>
      </div>
    );
  } else if (inviteCode) {
    content = (
      <GuestJoinView
        inviteCode={inviteCode}
        existingGuest={guestSession}
        onJoined={(room, guest) => {
          setGuestSession(guest);
          setActiveRoom(room);
          window.history.replaceState(null, "", `/r/${room.invite_code}`);
        }}
        onBackToLogin={() => {
          setInviteCode(null);
          setIsNotFound(false);
          window.history.pushState(null, "", "/");
        }}
      />
    );
  } else if (isNotFound) {
    content = (
      <NotFoundView
        mode="page"
        onBackToHome={() => {
          setInviteCode(null);
          setActiveRoom(null);
          setIsNotFound(false);
          window.history.pushState(null, "", "/");
        }}
      />
    );
  } else {
    content = (
      <MeetHomeView
        user={null}
        guestSession={guestSession}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenSettings={() => setSettingsOpen(true)}
        onRoomCreated={(room, guest) => {
          if (guest) setGuestSession(guest);
          setActiveRoom(room);
          setInviteCode(room.invite_code);
          setIsNotFound(false);
          window.history.pushState(null, "", `/r/${room.invite_code}`);
        }}
        onJoinWithCode={(code) => {
          setInviteCode(code);
          setIsNotFound(false);
          window.history.pushState(null, "", `/r/${code}`);
        }}
      />
    );
  }

  return (
    <>
      <Suspense
        fallback={
          <div className="min-h-dvh flex items-center justify-center bg-sapphire-925 text-sapphire-300 text-sm">
            Loading Ruff...
          </div>
        }
      >
        {content}
      </Suspense>
      {settingsOpen && (
        <Suspense fallback={null}>
          <FloatingSettings
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            displayName={currentDisplayName}
            preferences={preferences}
            onUpdatePreferences={updatePreferences}
            onSaveName={handleSaveName}
          />
        </Suspense>
      )}
      <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
        <ToastPill message={toast} />
      </div>
    </>
  );
}
