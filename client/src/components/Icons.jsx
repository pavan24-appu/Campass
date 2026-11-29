const Svg = ({ children, size = 22 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;
export const MenuIcon = () => <Svg><path d="M4 7h16M4 12h11M4 17h16" /></Svg>;
export const BellIcon = () => <Svg><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 8h-17C3.500 16 6 15 6 9Z" /><path d="M10 20.500a2.200 2.200 0 0 0 4 0" /></Svg>;
export const QrIcon = () => <Svg><rect x="4" y="4" width="6" height="6" rx="1.500" /><rect x="14" y="4" width="6" height="6" rx="1.500" /><rect x="4" y="14" width="6" height="6" rx="1.500" /><path d="M14 14h2.500v2.500H14zM20 14v.010M17.500 20H20v-2.500M14 20v.010" /></Svg>;
export const MoreIcon = () => <Svg><path d="M12 5.500v.010M12 12v.010M12 18.500v.010" strokeWidth="3" /></Svg>;
export const CloseIcon = () => <Svg size={20}><path d="m6 6 12 12M18 6 6 18" /></Svg>;
export const EyeIcon = () => <Svg size={21}><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12Z" /><circle cx="12" cy="12" r="3" /></Svg>;
export const EyeOffIcon = () => <Svg size={21}><path d="M4 4l16 16M9.900 5.800c.700-.200 1.400-.300 2.100-.300 6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-3 3.700M6.300 7.400A16.500 16.500 0 0 0 2.500 12S6 18.500 12 18.500c1.400 0 2.700-.400 3.800-.900M9.900 9.900a3 3 0 0 0 4.200 4.200" /></Svg>;
