/**
 * The dock: the kit's tab bar in the house glass. The page shows through it as soft shapes, bent
 * and mirrored at the rim. The blur is there to hide how the kit works: the glass bends a picture
 * of the page it draws itself, which can trail the page while it scrolls, and with less blur the
 * text behind looked rough. Giving `tint` and `blur` also stops the kit from covering the page by
 * 85 % wherever text is behind. The chosen tab keeps the text's colour, on a grey pill.
 *
 * `value` also takes null: no tab is chosen while a page outside the bar (Settings) is on screen,
 * so pressing any tab leaves that page. The kit's Tabs allow null; its own prop type does not.
 */
import {
  GlassTabBar as KitTabBar,
  type GlassTabBarProps,
} from "@/components/liquid-glass/glass-tab-bar";

export type { GlassTabBarItem } from "@/components/liquid-glass/glass-tab-bar";

type Props<T extends string> = Omit<
  GlassTabBarProps<T>,
  "value" | "surface" | "tint" | "blur" | "optics"
> & { value: NoInfer<T> | null };

/** Outside the component: a new object on every render would redraw the glass. */
const OPTICS = { rim: 1.3 };

export function GlassTabBar<T extends string>({ value, className = "", ...rest }: Props<T>) {
  return (
    <KitTabBar<T>
      {...rest}
      value={value as NoInfer<T>}
      surface="liquid"
      tint={0.7}
      blur={4}
      optics={OPTICS}
      className={`[--tab-bar-accent:currentColor] ${className}`}
    />
  );
}
