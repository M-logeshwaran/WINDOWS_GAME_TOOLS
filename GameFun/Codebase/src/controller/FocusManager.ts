export type FocusDirection = "up" | "down" | "left" | "right";
export type InputMode = "controller" | "mouse" | "keyboard";

const FOCUSABLE_SELECTOR = "button, input, select, textarea, [tabindex], [onclick], [role='button'], .card, .store-card, .search-card, .navitem, .qmitem, .sw, .tab, .game-list-row, .histrow, .tag-pill, .hist-pill, .hist-view-btn, .hist-timeline-item, .hist-list-row";

export class FocusManager {
  private lastFocused: HTMLElement | null = null;
  private currentInputMode: InputMode = "controller";
  private viewLastFocusMap = new Map<string, HTMLElement>();
  private focusStack: HTMLElement[] = [];

  private lastPointerX = 0;
  private lastPointerY = 0;

  constructor() {
    this.setupInputModeListeners();
  }

  private setupInputModeListeners() {
    window.addEventListener(
      "pointermove",
      (e) => {
        const dx = Math.abs(e.clientX - this.lastPointerX);
        const dy = Math.abs(e.clientY - this.lastPointerY);
        if (dx > 4 || dy > 4) {
          this.lastPointerX = e.clientX;
          this.lastPointerY = e.clientY;
          if (this.currentInputMode !== "mouse") {
            this.setInputMode("mouse");
          }
        }
      },
      { passive: true }
    );

    window.addEventListener(
      "pointerdown",
      () => {
        if (this.currentInputMode !== "mouse") {
          this.setInputMode("mouse");
        }
      },
      { passive: true }
    );

    window.addEventListener(
      "keydown",
      (e) => {
        if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab", "Enter", "Escape"].includes(e.key)) {
          if (this.currentInputMode !== "keyboard") {
            this.setInputMode("keyboard");
          }
        }
      },
      { passive: true }
    );
  }

  public setInputMode(mode: InputMode) {
    if (this.currentInputMode === mode) return;
    this.currentInputMode = mode;
    try {
      if (mode === "controller" || mode === "keyboard") {
        document.documentElement.classList.add("controller-mode");
      } else {
        document.documentElement.classList.remove("controller-mode");
      }
    } catch {}
  }

  public getInputMode(): InputMode {
    return this.currentInputMode;
  }

  public pushFocus(element?: HTMLElement | null) {
    const active = element || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    if (active && this.isFocusable(active)) {
      this.focusStack.push(active);
    }
  }

  public popFocus(): boolean {
    while (this.focusStack.length > 0) {
      const prev = this.focusStack.pop();
      if (prev && prev.isConnected && this.isFocusable(prev)) {
        prev.focus();
        prev.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
        this.lastFocused = prev;
        return true;
      }
    }
    return false;
  }

  public rememberCurrent(viewId?: string) {
    const active = document.activeElement;
    if (active instanceof HTMLElement && this.isFocusable(active)) {
      this.lastFocused = active;
      if (viewId) {
        this.viewLastFocusMap.set(viewId, active);
      }
    }
  }

  public restore(viewId?: string): boolean {
    this.setInputMode("controller");
    let target: HTMLElement | null = null;
    if (viewId && this.viewLastFocusMap.has(viewId)) {
      const remembered = this.viewLastFocusMap.get(viewId);
      if (remembered && remembered.isConnected && this.isFocusable(remembered)) {
        target = remembered;
      }
    }

    if (!target && this.lastFocused && this.lastFocused.isConnected && this.isFocusable(this.lastFocused)) {
      target = this.lastFocused;
    }

    if (!target) {
      const items = this.focusable();
      target = items[0] || null;
    }

    if (target) {
      target.focus();
      target.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
      this.lastFocused = target;
      return true;
    }
    return false;
  }

  public move(direction: FocusDirection): boolean {
    this.setInputMode("controller");
    const active = document.activeElement;

    // Strict Modal Focus Enforcement: if a modal is active and focus is not inside it, snap into it immediately
    const modalContainer = this.getActiveModalContainer();
    if (modalContainer) {
      if (!active || !(active instanceof HTMLElement) || !modalContainer.contains(active)) {
        return this.focusFirstInModal(modalContainer);
      }
    }

    // 1. Range Sliders: Adjust value on left/right navigation
    if (active instanceof HTMLInputElement && active.type === "range" && (direction === "left" || direction === "right")) {
      const step = Number(active.step) || 1;
      const min = Number(active.min) || 0;
      const max = Number(active.max) || 100;
      const current = Number(active.value) || 0;
      const delta = direction === "right" ? step : -step;
      const nextValue = Math.min(max, Math.max(min, current + delta));
      if (nextValue !== current) {
        active.value = String(nextValue);
        active.dispatchEvent(new Event("input", { bubbles: true }));
        active.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      }
    }

    // 2. Select Dropdowns: Adjust selected option on up/down navigation
    if (active instanceof HTMLSelectElement && (direction === "up" || direction === "down")) {
      const optionsCount = active.options.length;
      if (optionsCount > 0) {
        const delta = direction === "down" ? 1 : -1;
        const nextIndex = Math.min(optionsCount - 1, Math.max(0, active.selectedIndex + delta));
        if (nextIndex !== active.selectedIndex) {
          active.selectedIndex = nextIndex;
          active.dispatchEvent(new Event("change", { bubbles: true }));
          return true;
        }
      }
    }

    // 3. Spatial Navigation Across Focusable Candidates
    const items = this.focusable();
    if (!items.length) return false;

    const current = active instanceof HTMLElement && items.includes(active)
      ? active
      : items[0];

    const source = current.getBoundingClientRect();
    const sourceX = source.left + source.width / 2;
    const sourceY = source.top + source.height / 2;

    interface ScoredCandidate {
      item: HTMLElement;
      score: number;
      primaryDist: number;
      crossDist: number;
    }

    const scored: ScoredCandidate[] = [];

    for (const item of items) {
      if (item === current) continue;
      const rect = item.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;

      const targetX = rect.left + rect.width / 2;
      const targetY = rect.top + rect.height / 2;

      let primaryDist = 0;
      let crossDist = 0;
      let isForward = false;

      if (direction === "right") {
        primaryDist = targetX - sourceX;
        crossDist = Math.abs(targetY - sourceY);
        isForward = primaryDist > 2;
      } else if (direction === "left") {
        primaryDist = sourceX - targetX;
        crossDist = Math.abs(targetY - sourceY);
        isForward = primaryDist > 2;
      } else if (direction === "down") {
        primaryDist = targetY - sourceY;
        crossDist = Math.abs(targetX - sourceX);
        isForward = primaryDist > 2;
      } else if (direction === "up") {
        primaryDist = sourceY - targetY;
        crossDist = Math.abs(targetX - sourceX);
        isForward = primaryDist > 2;
      }

      if (!isForward) continue;

      // Check if items share the same visual row / column
      const hasCrossOverlap = direction === "left" || direction === "right"
        ? Math.max(source.top, rect.top) < Math.min(source.bottom, rect.bottom)
        : Math.max(source.left, rect.left) < Math.min(source.right, rect.right);

      // Heavy penalty for cross-axis deviation to prioritize row-wise stability
      const penaltyMultiplier = hasCrossOverlap ? 1.0 : (direction === "left" || direction === "right" ? 8.0 : 4.0);
      const score = primaryDist + (crossDist * penaltyMultiplier);

      scored.push({ item, score, primaryDist, crossDist });
    }

    scored.sort((a, b) => a.score - b.score);

    if (scored.length > 0) {
      const next = scored[0].item;
      next.focus();
      next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
      this.lastFocused = next;
      return true;
    }
    return false;
  }

  public activate() {
    this.setInputMode("controller");
    const modalContainer = this.getActiveModalContainer();
    let active = document.activeElement;
    if (modalContainer && (!active || !(active instanceof HTMLElement) || !modalContainer.contains(active))) {
      this.focusFirstInModal(modalContainer);
      active = document.activeElement;
    }
    if (active instanceof HTMLElement && this.isFocusable(active)) {
      active.click();
      if (!active.closest("#virtual-keyboard")) {
        window.dispatchEvent(new CustomEvent("gamefun-activate-element", { detail: { element: active } }));
      }
    }
  }

  public back() {
    this.setInputMode("controller");
    const active = document.activeElement;

    // 1. If focused on a text input with text, backspace last character
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
      if (active.type !== "range" && active.value) {
        active.value = active.value.slice(0, -1);
        active.dispatchEvent(new Event("input", { bubbles: true }));
        return;
      }
    }

    // 2. Check if any modal is open
    const hasOpenModal = this.getActiveModalContainer() !== null;

    // 3. If focused inside active view and no modal is open, return focus back to bottom nav
    if (!hasOpenModal && active instanceof HTMLElement && active.closest(".view.active")) {
      const activeNav = document.querySelector("#bottomnav .navitem.active") as HTMLElement;
      if (activeNav) {
        activeNav.focus();
        activeNav.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
        return;
      }
    }

    window.dispatchEvent(new CustomEvent("gamefun-controller-back"));
  }

  public context() {
    this.setInputMode("controller");
    const active = document.activeElement;
    if (active instanceof HTMLElement) {
      active.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    }
  }

  public vanishFocus() {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.lastFocused = null;
  }

  public adjustSlider(delta: number): boolean {
    const active = document.activeElement;
    if (active instanceof HTMLInputElement && active.type === "range") {
      const step = Number(active.step) || 1;
      const min = Number(active.min) || 0;
      const max = Number(active.max) || 100;
      const current = Number(active.value) || 0;
      const nextValue = Math.min(max, Math.max(min, current + (delta < 0 ? step : -step)));
      if (nextValue !== current) {
        active.value = String(nextValue);
        active.dispatchEvent(new Event("input", { bubbles: true }));
        active.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      }
    }
    return false;
  }

  public scroll(amount: number) {
    if (this.adjustSlider(amount)) return;
    const modal = this.getActiveModalContainer();
    if (modal) {
      const candidates = [
        modal.querySelector<HTMLElement>(".details-body"),
        modal.querySelector<HTMLElement>(".game-details-box"),
        modal.querySelector<HTMLElement>(".store-detail-box"),
        modal.querySelector<HTMLElement>(".scan-modal-box"),
        modal.querySelector<HTMLElement>(".scan-stores-list"),
        modal.querySelector<HTMLElement>(".editbox"),
        modal.querySelector<HTMLElement>(".hist-modal-card"),
        modal.querySelector<HTMLElement>(".tags-modal-box"),
        modal.querySelector<HTMLElement>(".install-modal-box"),
        modal.querySelector<HTMLElement>(".library-filter-box"),
        modal.querySelector<HTMLElement>(".offline-alert-box"),
        modal.querySelector<HTMLElement>(".confirmbox"),
        modal.querySelector<HTMLElement>(".modal-box"),
        modal.querySelector<HTMLElement>(".game-action-box"),
        modal,
      ];
      for (const el of candidates) {
        if (el && el.scrollHeight > el.clientHeight + 1) {
          el.scrollBy({ top: amount, behavior: "auto" });
          return;
        }
      }
      modal.scrollBy({ top: amount, behavior: "auto" });
      return;
    }

    const active = document.activeElement;
    const activeScroll = active instanceof HTMLElement ? active.closest<HTMLElement>("#home-dashboard, #tuning-view-container, .tuning-container, .tune-diff-table-wrap, .details-body, .game-details-box, .hist-content-area, .setbody, #settings, #profile, #search-view, #library, .history-container, .game-list, .grid") : null;
    if (activeScroll && activeScroll.scrollHeight > activeScroll.clientHeight + 1) {
      activeScroll.scrollBy({ top: amount, behavior: "auto" });
      return;
    }

    const activeView = document.querySelector<HTMLElement>(".view.active");
    if (activeView) {
      const candidates = [
        activeView.querySelector<HTMLElement>("#home-dashboard"),
        activeView.querySelector<HTMLElement>("#tuning-view-container"),
        activeView.querySelector<HTMLElement>(".tuning-container"),
        activeView.querySelector<HTMLElement>("#library"),
        activeView.querySelector<HTMLElement>("#search-view"),
        activeView.querySelector<HTMLElement>(".history-container"),
        activeView.querySelector<HTMLElement>(".hist-content-area"),
        activeView.querySelector<HTMLElement>(".setbody"),
        activeView.querySelector<HTMLElement>("#settings"),
        activeView.querySelector<HTMLElement>("#profile"),
        activeView,
        document.documentElement,
      ];
      for (const el of candidates) {
        if (el && el.scrollHeight > el.clientHeight + 1) {
          el.scrollBy({ top: amount, behavior: "auto" });
          return;
        }
      }
      activeView.scrollBy({ top: amount, behavior: "auto" });
    }
  }

  public getActiveModalContainer(): HTMLElement | null {
    const allModals = Array.from(document.querySelectorAll<HTMLElement>(
      ".modal-backdrop.show, .hist-modal-backdrop.show, #game-details-modal.show, #store-detail-modal.show, #install-modal.show, #profile-sync-modal.show, #scan-launchers-modal.show, #game-actions.show, #edit-modal.show, #confirm.show, #tags-modal.show, #artwork-viewer, #quickmenu.open, #virtual-keyboard.show, #library-filter-modal.show, #offline-alert-modal.show, #tune-preview-modal.show"
    ));
    if (allModals.length > 0) {
      return allModals[allModals.length - 1]; // topmost active modal
    }
    return null;
  }

  public focusFirstInModal(modal?: HTMLElement | null): boolean {
    const targetModal = modal || this.getActiveModalContainer();
    if (!targetModal) return false;
    const items = Array.from(targetModal.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      .filter((el) => this.isFocusable(el));
    const autoFocusItem = items.find((el) => el.hasAttribute("autofocus")) || items[0];
    if (autoFocusItem) {
      autoFocusItem.focus();
      this.lastFocused = autoFocusItem;
      return true;
    }
    return false;
  }

  public focusable(): HTMLElement[] {
    // 1. Strict Modal Focus Trap: if a modal is open, candidate elements are strictly inside it
    const modalContainer = this.getActiveModalContainer();
    if (modalContainer) {
      return Array.from(modalContainer.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
        .filter((element) => this.isFocusable(element));
    }

    const active = document.activeElement;

    // 2. If focus is currently in #bottomnav, scope candidates strictly to #bottomnav
    if (active instanceof HTMLElement && active.closest("#bottomnav")) {
      const bottomNav = document.querySelector("#bottomnav");
      if (bottomNav) {
        return Array.from(bottomNav.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
          .filter((element) => this.isFocusable(element));
      }
    }

    // 3. Otherwise, scope focus strictly to the active view window (.view.active)
    const activeView = document.querySelector(".view.active");
    if (activeView) {
      const viewItems = Array.from(activeView.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
        .filter((element) => this.isFocusable(element));
      if (viewItems.length > 0) return viewItems;
    }

    // 4. Fallback to all focusable elements
    return Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      .filter((element) => this.isFocusable(element));
  }

  private isFocusable(element: HTMLElement): boolean {
    if (element.tabIndex < 0 || element.classList.contains("card-edit") || element.closest(".card-edit")) {
      return false;
    }
    // If inside a .card or .search-card, only the main container itself is focusable during spatial navigation
    if ((element.closest(".card") && !element.classList.contains("card")) ||
        (element.closest(".search-card") && !element.classList.contains("search-card"))) {
      return false;
    }
    if (element instanceof HTMLButtonElement && element.disabled) {
      return false;
    }
    if (element.closest("[aria-hidden='true']")) {
      return false;
    }
    const rects = element.getClientRects();
    if (rects.length === 0) return false;

    const style = window.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
      return false;
    }
    return true;
  }
}
