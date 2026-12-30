import type { ReactNode } from "react";

const make = (children: ReactNode) => ({ size = 24 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

export const IconPot = make(<><circle cx="12" cy="12" r="6.5" /><path d="M5.6 9.5C2 9 2 15 5.6 14.5M18.4 9.5C22 9 22 15 18.4 14.5" /></>);
export const IconBook = make(<path d="M5 4.5h11.5A2.5 2.5 0 0 1 19 7v13H7a2 2 0 0 1-2-2V4.5ZM5 18a2 2 0 0 1 2-2h12" />);
export const IconPlus = make(<path d="M12 5v14M5 12h14" />);
export const IconAgain = make(<><path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5" /><path d="M4 4v4.5h4.5M12 8v4.5l3 1.8" /></>);
export const IconUser = make(<><circle cx="12" cy="8" r="3.8" /><path d="M4.5 20c.8-3.8 3.8-5.5 7.500-5.500s6.700 1.700 7.500 5.500" /></>);
export const IconSearch = make(<><circle cx="11" cy="11" r="6.500" /><path d="m16 16 4.500 4.500" /></>);
export const IconBack = make(<path d="M19 12H5M11 6l-6 6 6 6" />);
export const IconShare = make(<><circle cx="18" cy="5" r="2.900" /><circle cx="6" cy="12" r="2.900" /><circle cx="18" cy="19" r="2.900" /><path d="m8.600 13.500 6.800 4M15.400 6.500l-6.800 4" /></>);
export const IconEdit = make(<path d="M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4" />);
export const IconTrash = make(<path d="M5 7h14M10 7V4.500h4V7M7 7l.8 13h8.400L17 7" />);
export const IconClose = make(<path d="m6 6 12 12M18 6 6 18" />);
export const IconCamera = make(<><path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4V8Z" /><circle cx="12" cy="13" r="3.300" /></>);
export const IconLink = make(<path d="M10 14a4 4 0 0 0 5.700.300l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700-.300l-3 3a4 4 0 0 0 5.700 5.700l1-1" />);
export const IconPost = make(<><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 16.500 8.600 13a2.200 2.200 0 0 1 3.400-2.800A2.200 2.200 0 0 1 15.400 13Z" /></>);
export const IconImages = make(<><rect x="4" y="7" width="13" height="13" rx="2.500" /><path d="M8 4h9.500A2.500 2.500 0 0 1 20 6.500V16M4.500 17l3.500-3.500 3 3 1.500-1.500 4 4" /></>);
export const IconNote = make(<><path d="M20 14.500V4H4v16h10.500L20 14.500Z" /><path d="M20 14.500h-5.500V20M8 8.500h8M8 12h4" /></>);
export const IconPen = make(<path d="M5 7h14M5 12h14M5 17h8" />);
export const IconCheck = make(<path d="m5 12.500 4.500 4.500L19 7" />);
export const IconMinus = make(<path d="M5 12h14" />);
export const IconCart = make(<><path d="M3 4.500h2.500L8 15.500h9.500l2.500-8H6.300" /><circle cx="9" cy="19" r="1.300" /><circle cx="16.500" cy="19" r="1.300" /></>);
export const IconFile = make(<><path d="M6 3.500h8l4.500 4.500v12.500H6V3.500Z" /><path d="M13.500 3.500V8.500h5M9 13h6M9 16.500h6" /></>);
export const IconWeek = make(<><path d="M4 6h16v14H4zM4 10.500h16M8.500 3.500V7M15.500 3.500V7" /><path d="M8 15h3" /></>);
export const IconUp = make(<path d="M12 19V5M6 11l6-6 6 6" />);
export const IconDown = make(<path d="M12 5v14M6 13l6 6 6-6" />);
export const IconDice = make(<><rect x="4" y="4" width="16" height="16" rx="3.500" /><path d="M8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01" strokeWidth="2.600" /></>);
export const IconUndo = make(<path d="M8 4.500 4 8.500l4 4M4.500 8.500H14a5.500 5.500 0 0 1 0 11H8" />);
export const IconSun = make(<><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400" /></>);
