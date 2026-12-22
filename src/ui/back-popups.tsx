/**
 * The kit's popovers and menus, each registered with Snaptic's Back button while open
 * (`useBackScreen`). Back then closes the popup, as Esc would, instead of the whole app. Use
 * these in place of `GlassPopover`, `GlassDropdownMenu` and `GlassMenu`. `GlassSelect` takes no
 * `open` prop, so a select's list stays outside Back.
 */
import { useCallback, useState } from "react";

import {
  GlassDropdownMenu,
  type GlassDropdownMenuProps,
} from "@/components/liquid-glass/glass-dropdown-menu";
import { GlassMenu, type GlassMenuProps } from "@/components/liquid-glass/glass-menu";
import { GlassPopover, type GlassPopoverProps } from "@/components/liquid-glass/glass-popover";
import { useBackScreen } from "@/ui/back";

function useBackOpen(): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useBackScreen(open, close);
  return [open, setOpen];
}

export function BackPopover(props: GlassPopoverProps) {
  const [open, setOpen] = useBackOpen();
  return (
    <GlassPopover
      {...props}
      open={open}
      onOpenChange={(next, details) => {
        setOpen(next);
        props.onOpenChange?.(next, details);
      }}
    />
  );
}

export function BackDropdownMenu(props: GlassDropdownMenuProps) {
  const [open, setOpen] = useBackOpen();
  return (
    <GlassDropdownMenu
      {...props}
      open={open}
      onOpenChange={(next, details) => {
        setOpen(next);
        props.onOpenChange?.(next, details);
      }}
    />
  );
}

export function BackMenu(props: GlassMenuProps) {
  const [open, setOpen] = useBackOpen();
  return (
    <GlassMenu
      {...props}
      open={open}
      onOpenChange={(next, details) => {
        setOpen(next);
        props.onOpenChange?.(next, details);
      }}
    />
  );
}
