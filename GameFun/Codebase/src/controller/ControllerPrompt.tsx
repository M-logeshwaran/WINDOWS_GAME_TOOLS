import type { ControllerAction } from "./ControllerManager";

export type ControllerPromptStyle = "xbox" | "playstation" | "auto";

type Props = {
  action: ControllerAction;
  style?: ControllerPromptStyle;
  label?: string;
};

const XBOX_PROMPTS: Record<ControllerAction, string> = {
  SELECT: "A",
  BACK: "B",
  OPTIONS: "X",
  FILTER: "Y",
  KEYBOARD: "Y",
  TAB_PREVIOUS: "LB",
  TAB_NEXT: "RB",
  PAGE_UP: "LT",
  PAGE_DOWN: "RT",
  SCROLL_UP: "LT",
  SCROLL_DOWN: "RT",
  MENU: "START",
  QUICK_ACCESS: "BACK",
  REFRESH_APP: "VIEW",
  NAV_UP: "D-PAD UP",
  NAV_DOWN: "D-PAD DOWN",
  NAV_LEFT: "D-PAD LEFT",
  NAV_RIGHT: "D-PAD RIGHT",
  THUMB_LEFT: "LS",
  THUMB_RIGHT: "RS",
};

const PLAYSTATION_PROMPTS: Record<ControllerAction, string> = {
  SELECT: "✕",
  BACK: "□",
  OPTIONS: "○",
  FILTER: "△",
  KEYBOARD: "△",
  TAB_PREVIOUS: "L1",
  TAB_NEXT: "R1",
  PAGE_UP: "L2",
  PAGE_DOWN: "R2",
  SCROLL_UP: "L2",
  SCROLL_DOWN: "R2",
  MENU: "OPTIONS",
  QUICK_ACCESS: "PS",
  REFRESH_APP: "SHARE",
  NAV_UP: "D-PAD UP",
  NAV_DOWN: "D-PAD DOWN",
  NAV_LEFT: "D-PAD LEFT",
  NAV_RIGHT: "D-PAD RIGHT",
  THUMB_LEFT: "L3",
  THUMB_RIGHT: "R3",
};

export function ControllerPrompt({ action, style = "xbox", label }: Props) {
  const isPs = style === "playstation";
  const map = isPs ? PLAYSTATION_PROMPTS : XBOX_PROMPTS;
  const symbol = map[action] || action;

  return (
    <span className={`controller-prompt-badge ${isPs ? "ps-style" : "xbox-style"}`}>
      <span className="prompt-symbol">{symbol}</span>
      {label && <span className="prompt-label">{label}</span>}
    </span>
  );
}

