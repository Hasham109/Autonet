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
export const FileText = make(["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "M14 2v6h6", "M16 13H8", "M16 17H8", "M10 9H8"]);
export const Network = make(["M9 2h6v6H9z", "M2 16h6v6H2z", "M16 16h6v6h-6z", "M12 8v4", "M5 16v-4h14v4"]);
export const Play = make(["M6 4l14 8-14 8z"]);
export const Shield = make(["M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"]);
export const ShieldLock = make(["M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z", "M9 11h6v5H9z", "M10 11V9a2 2 0 1 1 4 0v2"]);
export const Terminal = make(["M4 17l6-6-6-6", "M12 19h8"]);
export const Code2 = make(["M18 16l4-4-4-4", "M6 8l-4 4 4 4", "M14.5 4l-5 16"]);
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
export const UploadCloud = make(["M16 16l-4-4-4 4", "M12 12v9", "M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"]);
export const Link2 = make(["M9 17H7A5 5 0 0 1 7 7h2", "M15 7h2a5 5 0 1 1 0 10h-2", "M8 12h8"]);
export const X = make(["M18 6L6 18", "M6 6l12 12"]);
export const Sun = make([
  "M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8z",
  "M12 2v2",
  "M12 20v2",
  "M4.93 4.93l1.41 1.41",
  "M17.66 17.66l1.41 1.41",
  "M2 12h2",
  "M20 12h2",
  "M6.34 17.66l-1.41 1.41",
  "M19.07 4.93l-1.41 1.41",
]);
export const Moon = make(["M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"]);
export const Search = make(["M11 3a8 8 0 1 0 0 16 8 8 0 1 0 0-16z", "M21 21l-4.35-4.35"]);
export const Activity = make(["M22 12h-4l-3 9L9 3l-3 9H2"]);
export const BarChart2 = make(["M18 20V10", "M12 20V4", "M6 20v-6"]);
export const MapPin = make(["M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z", "M12 7a3 3 0 1 0 0 6 3 3 0 1 0 0-6z"]);
export const Eye = make(["M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z", "M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z"]);
export const Building2 = make([
  "M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18z",
  "M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2",
  "M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2",
  "M10 6h4",
  "M10 10h4",
  "M10 14h4",
  "M10 18h4",
]);
export const Server = make(["M2 4h20v6H2z", "M2 14h20v6H2z", "M6 7h.01", "M6 17h.01"]);
export const Router = make(["M2 14h20v6H2z", "M6 17h.01", "M10 17h.01", "M15 14v-4", "M12 6a4 4 0 0 1 6 0", "M10 3.5a7 7 0 0 1 10 0"]);
