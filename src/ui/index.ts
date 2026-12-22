/**
 * The house layer over Liquid Glass UI: the only module app code imports glass from
 * (`import { … } from "@/ui"`). It holds the house decisions (Back, Snaptic's title bar,
 * tempo, theme, icons, the tab hero) and re-exports the kit's components by their verb.
 * Copied verbatim from the sync-app-style skill (`styles/liquid-glass/adapter/`); apps never
 * edit it. The keyword index of every export is that style's `STYLE.md`.
 */

// House layer
export { goBack, useBackScreen, useGlassBar } from "@/ui/back";
export { BackDropdownMenu, BackMenu, BackPopover } from "@/ui/back-popups";
export {
  AFTER_DIALOG_MS,
  PANE_GLASS,
  PANE_PLACE,
  startGlass,
  TAB_HIGHLIGHT,
  TINTED,
  TINTED_FILL,
  useWarmToasts,
} from "@/ui/glass";
export {
  BackIcon,
  ChevronIcon,
  CloseIcon,
  DotsIcon,
  FilterIcon,
  GearIcon,
  ListIcon,
  Line,
  PlusIcon,
  SearchIcon,
} from "@/ui/icons";
export { usePageLock } from "@/ui/page";
export { type HeroTone, ListTools, TabHero } from "@/ui/tab-hero";
export { chooseTheme, currentTheme, type Theme, THEMES } from "@/ui/theme";
export { TitleBar } from "@/ui/title-bar";
export { webxdc } from "@/ui/webxdc";

// The kit, by verb. Popovers and menus open only through the Back* wrappers above, so their
// roots (GlassPopover, GlassDropdownMenu, GlassMenu) are not exported.
export {
  GlassActionButton,
  type GlassActionButtonProps,
  GlassBadge,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
  GlassButtonGroupText,
  type GlassButtonProps,
  GlassCard,
  GlassSlideToConfirm,
  GlassTabs,
  type GlassTabOption,
} from "@/components/liquid-glass";
export {
  GlassAccordion,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionList,
  GlassAccordionTrigger,
} from "@/components/liquid-glass/glass-accordion";
export { GlassDateReel } from "@/components/liquid-glass/glass-date-reel";
export {
  createAlertDialogController,
  createConfirm,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassDialogTrigger,
} from "@/components/liquid-glass/glass-dialog";
export {
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from "@/components/liquid-glass/glass-dropdown-menu";
export { GlassInput, GlassInputError } from "@/components/liquid-glass/glass-input";
export {
  GlassMenuCheckboxItem,
  GlassMenuContent,
  GlassMenuGroup,
  GlassMenuItem,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuSeparator,
  GlassMenuSub,
  GlassMenuSubContent,
  GlassMenuSubTrigger,
  GlassMenuTrigger,
} from "@/components/liquid-glass/glass-menu";
export {
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverDescription,
  GlassPopoverTitle,
  GlassPopoverTrigger,
} from "@/components/liquid-glass/glass-popover";
export { GlassSearch } from "@/components/liquid-glass/glass-search";
export { GlassSelect, type GlassSelectOption } from "@/components/liquid-glass/glass-select";
export { GlassToaster, toast } from "@/components/liquid-glass/glass-toast";
export { Checkbox } from "@/components/liquid-glass/controls/Checkbox";
export { RangeSlider } from "@/components/liquid-glass/controls/RangeSlider";
export { Switch } from "@/components/liquid-glass/controls/Switch";

// UI SDK's form field, which the kit's inputs sit in.
export { Field, FieldLabel } from "@ui-sdk/react/field";
