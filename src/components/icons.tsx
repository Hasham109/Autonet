// Minimal local icon set (lucide-style 24x24 stroke icons) with a lucide-compatible API.
type P = { size?: number; className?: string };

const make = (d: string[]) =>
  function Icon({ size = 16, className }: P) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        {d.map((p, i) => (
          <path key={i} d={p} />
        ))}
      </svg>
    );
  };

export const Download = make(["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M7 10l5 5 5-5", "M12 15V3"]);
export const FileSpreadsheet = make(["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "M14 2v6h6", "M8 13h8", "M8 17h8", "M12 11v8"]);
export const Network = make(["M9 2h6v6H9z", "M2 16h6v6H2z", "M16 16h6v6h-6z", "M12 8v4", "M5 16v-4h14v4"]);
export const Play = make(["M6 4l14 8-14 8z"]);
export const Shield = make(["M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"]);
export const Terminal = make(["M4 17l6-6-6-6", "M12 19h8"]);
export const Workflow = make(["M3 3h6v6H3z", "M15 15h6v6h-6z", "M6 9v6a3 3 0 0 0 3 3h6"]);
export const AlertTriangle = make(["M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z", "M12 9v4", "M12 17h.01"]);
export const Braces = make(["M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1", "M16 21h1a2 2 0 0 0 2-2v-5a2 2 0 0 1 2-2 2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"]);
export const Plus = make(["M12 5v14", "M5 12h14"]);
export const SlidersHorizontal = make(["M21 4h-7", "M10 4H3", "M21 12h-9", "M8 12H3", "M21 20h-5", "M12 20H3", "M14 2v4", "M8 10v4", "M16 18v4"]);
export const Trash2 = make(["M3 6h18", "M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6", "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2", "M10 11v6", "M14 11v6"]);
export const Wand2 = make(["M15 4V2", "M15 16v-2", "M8 9h2", "M20 9h2", "M17.8 11.8L19 13", "M15 9h.01", "M17.8 6.2L19 5", "M3 21l9-9", "M12.2 6.2L11 5"]);
export const Check = make(["M20 6L9 17l-5-5"]);
export const Copy = make(["M9 9h11v11H9z", "M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"]);
export const RotateCcw = make(["M3 12a9 9 0 1 0 3-6.7L3 8", "M3 3v5h5"]);
export const Upload = make(["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M17 8l-5-5-5 5", "M12 3v12"]);
export const Link2 = make(["M9 17H7A5 5 0 0 1 7 7h2", "M15 7h2a5 5 0 1 1 0 10h-2", "M8 12h8"]);
export const X = make(["M18 6L6 18", "M6 6l12 12"]);
