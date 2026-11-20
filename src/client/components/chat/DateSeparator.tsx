interface DateSeparatorProps {
  label: string;
}

export function DateSeparator({ label }: DateSeparatorProps) {
  return (
    <div className="my-5 flex items-center gap-3 select-none">
      <div className="h-px flex-1 bg-sapphire-700/70" />
      <span className="rounded-full bg-sapphire-800 px-3 py-0.5 text-xs font-mono font-medium tracking-[0.02em] tabular-nums text-sapphire-100 shrink-0">
        {label}
      </span>
      <div className="h-px flex-1 bg-sapphire-700/70" />
    </div>
  );
}
