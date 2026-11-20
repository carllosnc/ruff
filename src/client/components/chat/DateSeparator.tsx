interface DateSeparatorProps {
  label: string;
}

export function DateSeparator({ label }: DateSeparatorProps) {
  return (
    <div className="my-4 flex items-center justify-center select-none">
      <span className="rounded-full border border-slate-800/80 bg-slate-900/80 px-3 py-0.5 text-[11px] font-medium tracking-[0.01em] tabular-nums text-slate-400 shadow-xs">
        {label}
      </span>
    </div>
  );
}
