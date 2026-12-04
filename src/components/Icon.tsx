import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * 24×24 stroke icons (round caps/joins). Paths are copied from the design
 * handoff (reference/*.dc.html); a few extra ones follow the same style.
 */
type Shape =
  | { p: string }
  | { r: { x: number; y: number; w: number; h: number; rx?: number } }
  | { c: { cx: number; cy: number; r: number } };

const MIC_BODY: Shape = { r: { x: 9, y: 2, w: 6, h: 12, rx: 3 } };

const ICONS = {
  // --- app chrome (design) ---
  mic: [MIC_BODY, { p: 'M5 10a7 7 0 0 0 14 0M12 17v4' }],
  micBadge: [MIC_BODY, { p: 'M5 10a7 7 0 0 0 14 0' }],
  bell: [{ p: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9' }, { p: 'M10.3 21a1.94 1.94 0 0 0 3.4 0' }],
  arrowIn: [{ p: 'M17 7 7 17M17 17H7V7' }],
  arrowOut: [{ p: 'M7 17 17 7M7 7h10v10' }],
  arrowRight: [{ p: 'M5 12h14M13 6l6 6-6 6' }],
  chevronRight: [{ p: 'm9 6 6 6-6 6' }],
  chevronLeft: [{ p: 'm15 6-6 6 6 6' }],
  chevronDown: [{ p: 'm6 9 6 6 6-6' }],
  minus: [{ p: 'M5 12h14' }],
  plus: [{ p: 'M12 5v14M5 12h14' }],
  target: [{ c: { cx: 12, cy: 12, r: 9 } }, { c: { cx: 12, cy: 12, r: 4 } }],
  scan: [{ p: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10' }],
  navHome: [{ p: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' }],
  navActivity: [{ p: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01' }],
  navInsights: [{ p: 'M21 12A9 9 0 1 1 12 3v9z' }, { p: 'M15 3.5A9 9 0 0 1 20.5 9H15z' }],
  navBudgets: [{ r: { x: 3, y: 6, w: 18, h: 14, rx: 3 } }, { p: 'M3 10h18M16 15h2M7 6V4h10v2' }],
  close: [{ p: 'M6 6l12 12M18 6 6 18' }],
  globe: [{ c: { cx: 12, cy: 12, r: 9 } }, { p: 'M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18' }],
  keyboard: [{ r: { x: 2, y: 6, w: 20, h: 12, rx: 2 } }, { p: 'M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10' }],
  restart: [{ p: 'M3 12a9 9 0 1 0 3-6.7L3 8' }, { p: 'M3 3v5h5' }],
  check: [{ p: 'm5 12 5 5L20 7' }],
  pencil: [{ p: 'M4 20h4L19 9l-4-4L4 16z' }, { p: 'm13.5 6.5 4 4' }],
  pencilSmall: [{ p: 'M4 20h4L19 9l-4-4L4 16z' }],
  calendar: [{ r: { x: 3, y: 5, w: 18, h: 16, rx: 3 } }, { p: 'M3 10h18M8 3v4M16 3v4' }],
  cash: [{ r: { x: 2, y: 6, w: 20, h: 12, rx: 2 } }, { c: { cx: 12, cy: 12, r: 2.5 } }],
  search: [{ c: { cx: 11, cy: 11, r: 7 } }, { p: 'm20 20-3.5-3.5' }],
  share: [{ p: 'M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5' }],
  bulb: [{ p: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z' }],
  moon: [{ p: 'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z' }],
  grid: [
    { r: { x: 3, y: 3, w: 7, h: 7, rx: 2 } },
    { r: { x: 14, y: 3, w: 7, h: 7, rx: 2 } },
    { r: { x: 3, y: 14, w: 7, h: 7, rx: 2 } },
    { r: { x: 14, y: 14, w: 7, h: 7, rx: 2 } },
  ],
  download: [{ p: 'M12 3v12M7 10l5 5 5-5M5 21h14' }],
  cloud: [{ p: 'M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8z' }],
  logout: [{ p: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9' }],
  bolt: [{ p: 'M13 2 4 14h7l-1 8 9-12h-7z' }],
  // --- extra icons in the same style (features beyond the handoff) ---
  book: [{ p: 'M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z' }, { p: 'M4 17a3 3 0 0 1 3-3h11M8 8h6' }],
  cycle: [{ p: 'M20 12a8 8 0 0 1-14.5 4.6M4 12a8 8 0 0 1 14.5-4.6' }, { p: 'M18.5 3v4.6H14M5.5 21v-4.6H10' }],
  layers: [{ p: 'm12 3 9 5-9 5-9-5z' }, { p: 'm3 13 9 5 9-5' }],
  upload: [{ p: 'M12 15V3M7 8l5-5 5 5M5 21h14' }],
  trash: [{ p: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3' }],
  alert: [{ p: 'M12 3 2 20h20z' }, { p: 'M12 10v4M12 17h.01' }],
  // --- categories (design) ---
  food: [{ p: 'M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2 1-3 3.5-3 6.5V13h3' }],
  shopping: [{ p: 'M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2' }],
  transport: [{ p: 'M5 17h14v-5l-2-5H7l-2 5zM5 12h14M7 17v2M17 17v2' }],
  bills: [{ p: 'M13 2 4 14h7l-1 8 9-12h-7z' }],
  fun: [{ p: 'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM14 6v12' }],
  health: [{ p: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z' }],
  home: [{ p: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM9 21v-6h6v6' }],
  more: [{ p: 'M5 12h.01M12 12h.01M19 12h.01' }],
  salary: [{ p: 'M3 7h18v13H3zM8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18' }],
  freelance: [{ p: 'M4 5h16v11H4zM2 19h20' }],
  business: [{ p: 'M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6' }],
  gift: [{ p: 'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8S10 3 7.5 4.5 9 8 12 8zM12 8s2-5 4.5-3.5S15 8 12 8z' }],
  interest: [{ p: 'M19 5 5 19M7 7h.01M17 17h.01' }],
  refund: [{ p: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5' }],
  rentIn: [{ p: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z' }],
  groceries: [{ p: 'M3 9h18l-2 11H5zM8 9l3-6M16 9l-3-6M9 13v3M15 13v3' }],
} satisfies Record<string, Shape[]>;

export type IconName = keyof typeof ICONS;

interface Props {
  name: IconName;
  size?: number;
  color: string;
  strokeWidth?: number;
}

export function Icon({ name, size = 24, color, strokeWidth = 2 }: Props) {
  const shapes: Shape[] = ICONS[name];
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      // Decorative: the parent control carries the accessibility label.
      aria-hidden
      pointerEvents="none">
      {shapes.map((s, i) =>
        'p' in s ? (
          <Path key={i} d={s.p} />
        ) : 'r' in s ? (
          <Rect key={i} x={s.r.x} y={s.r.y} width={s.r.w} height={s.r.h} rx={s.r.rx} />
        ) : (
          <Circle key={i} cx={s.c.cx} cy={s.c.cy} r={s.c.r} />
        ),
      )}
    </Svg>
  );
}
