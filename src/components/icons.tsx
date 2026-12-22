import { Line } from "@/ui";

/* The app's own line icons, drawn with the adapter's `Line` (24 x 24, stroke in
   currentColor). The shared ones (plus, gear, search, filter, chevrons, the dots) come from
   "@/ui". */

export const WalletIcon = () => (
  <Line>
    <path d="M16 5H5.5A2.5 2.5 0 0 0 3 7.5v10A2.5 2.5 0 0 0 5.5 20h12a2 2 0 0 0 2-2v-9.5a2 2 0 0 0-2-2H5.5" />
    <path d="M15.5 13.5h.01" />
  </Line>
);

export const PeopleIcon = () => (
  <Line>
    <circle cx="9" cy="8.5" r="3" />
    <path d="M3.5 19.5a5.5 5.5 0 0 1 11 0M15.5 5.5a3 3 0 0 1 0 6M17.5 14.5a5.5 5.5 0 0 1 3 5" />
  </Line>
);

export const HandCoinsIcon = () => (
  <Line>
    <circle cx="15.5" cy="7.5" r="3.5" />
    <path d="M15.5 6v3M3 15h3.5l3 1.5h3.5a1.5 1.5 0 0 1 0 3H10.5" />
    <path d="M13 17.5l5.8-2.3a1.6 1.6 0 0 1 1.6 2.7L14 21.5l-6-1.5H3" />
  </Line>
);

export const ChartIcon = () => (
  <Line>
    <path d="M4 19.5h16" />
    <rect x="5.5" y="11.5" width="3" height="8" rx="1" />
    <rect x="10.5" y="6.5" width="3" height="13" rx="1" />
    <rect x="15.5" y="9" width="3" height="10.5" rx="1" />
  </Line>
);

export const BackupIcon = () => (
  <Line>
    <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" />
    <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
  </Line>
);

export const RestoreIcon = () => (
  <Line>
    <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" />
    <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
  </Line>
);

export const BoxIcon = () => (
  <Line>
    <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" />
    <path d="M4 7.5l8 4.5 8-4.5M12 12v9" />
  </Line>
);

export const HelpIcon = () => (
  <Line>
    <path d="M2.5 9L12 4.5 21.5 9 12 13.5z" />
    <path d="M6.5 11v4.5c0 1.4 2.5 3 5.5 3s5.5-1.6 5.5-3V11M21.5 9v5" />
  </Line>
);

export const OfflineIcon = () => (
  <Line>
    <path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.8M14.5 10.4A10 10 0 0 1 19 13" />
    <path d="M2 9.5a14.5 14.5 0 0 1 4.2-2.7M10.6 5.6A14.5 14.5 0 0 1 22 9.5M12 20h.01" />
  </Line>
);
