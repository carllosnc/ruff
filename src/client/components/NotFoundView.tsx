import { ArrowLeft, ChatSlash, Compass } from "@phosphor-icons/react";
import { RuffLogo } from "./ui/RuffLogo";

interface NotFoundViewProps {
  mode?: "page" | "room";
  roomCode?: string;
  message?: string | null;
  onBackToHome: () => void;
}

export function NotFoundView({
  mode = "page",
  roomCode,
  message,
  onBackToHome,
}: NotFoundViewProps) {
  const isRoom = mode === "room";

  return (
    <div className="min-h-screen flex items-center justify-center bg-sapphire-925 px-4">
      <div className="w-full max-w-md rounded-2xl border border-sapphire-700/80 bg-slate-50 dark:bg-sapphire-900 p-8 shadow-2xl text-center">
        <div className="flex items-center justify-between mb-6 text-left">
          <RuffLogo className="h-6 w-auto" />
          <span className="px-2.5 py-0.5 rounded-full bg-rose-500/15 text-[11px] font-mono font-semibold text-rose-700 dark:text-rose-200">
            404
          </span>
        </div>

        <div className="mx-auto mb-3 flex justify-center text-rose-600 dark:text-rose-300">
          {isRoom ? (
            <ChatSlash size={48} weight="duotone" />
          ) : (
            <Compass size={48} weight="duotone" />
          )}
        </div>

        <h1 className="text-xl font-bold tracking-tight text-sapphire-50">
          {isRoom ? "This room doesn't exist" : "Page not found"}
        </h1>

        <p className="mt-2 text-sm text-sapphire-200 leading-relaxed">
          {isRoom ? (
            <>
              {message && message !== "Room not found or has expired"
                ? message
                : `The room ${roomCode ? `#${roomCode}` : "you're looking for"} doesn't exist or has already expired.`}
            </>
          ) : (
            <>
              The address you opened doesn&apos;t exist. Rooms are served under{" "}
              <span className="font-semibold text-cobalt-600 dark:text-cobalt-300">
                /r/:code
              </span>
              .
            </>
          )}
        </p>

        <button
          type="button"
          onClick={onBackToHome}
          className="mt-6 w-full rounded-xl bg-cobalt-500 hover:bg-cobalt-400 px-4 py-3 text-sm font-semibold text-white flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <ArrowLeft size={16} weight="bold" />
          Back to Home
        </button>
      </div>
    </div>
  );
}
