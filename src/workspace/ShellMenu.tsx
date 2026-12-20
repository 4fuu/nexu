// The toolbar's Shell dropdown (the ⌄ beside + on Windows) and its Default
// Shell submenu, drawn with the app's own menu (src/ui/menu) rather than
// the system's native menu. Right-clicking + or ⌄ opens the menu at the
// pointer and closing returns focus to that button; pressing ⌄ opens it
// below with the first shell focused, and the Default Shell row cascades to
// the choice of default shell (Automatic or any installed or custom shell).

import { cleanup, computed, effect, signal, View, windowSize, type JSX, type ViewRef } from "nsh";
import * as A from "../nex/actions";
import { setSetting } from "../state/settings";
import { effectiveShell, newTabWithShell, shellChoices, type ShellChoice } from "../state/shell";
import { beginWindowMenuRequest, closeWindowShieldFor, ContextMenu, IconButton, MenuItem, MenuSeparator, openWindowShield, Submenu, menuWidth } from "../ui";

function isDefault(current: string, choices: ShellChoice[], id: string): boolean {
  return current === id || (current === "auto" && choices[0]?.id === id);
}

function automaticLabel(choices: ShellChoice[]): string {
  return `Automatic (${choices[0]?.name ?? "PowerShell"})`;
}

/** The width of the Shell menus for these shells, room for checks and the
 * submenu chevron included. */
export function shellMenuWidth(choices: ShellChoice[], current: string): number {
  const labels = ["Default Shell", automaticLabel(choices)];
  for (const c of choices) {
    labels.push(c.name, isDefault(current, choices, c.id) ? `${c.name} (Default)` : c.name);
  }
  return menuWidth(labels, 24);
}

/** The Shell menu's rows, as a representative drawn menu: the shells a new
 * tab can start (the default marked), then the Default Shell submenu. */
export function ShellMenuItems(props: {
  choices: ShellChoice[];
  current: string;
  onNewTab: (id: string) => void;
  onDefault: (id: string) => void;
}) {
  return (
    <>
      {props.choices.map((c) => (
        <MenuItem
          testID={`shell-menu-${c.id}`}
          label={isDefault(props.current, props.choices, c.id) ? `${c.name} (Default)` : c.name}
          onSelect={() => props.onNewTab(c.id)}
        />
      ))}
      <MenuSeparator />
      <Submenu label="Default Shell">
        <MenuItem
          testID="shell-default-auto"
          label={automaticLabel(props.choices)}
          role="menuitemradio"
          checked={props.current === "auto"}
          onSelect={() => props.onDefault("auto")}
        />
        {props.choices.map((c) => (
          <MenuItem
            testID={`shell-default-${c.id}`}
            label={c.name}
            role="menuitemradio"
            checked={props.current === c.id}
            onSelect={() => props.onDefault(c.id)}
          />
        ))}
      </Submenu>
    </>
  );
}

function ShellMenuChoices() {
  return (
    <ShellMenuItems
      choices={shellChoices()}
      current={effectiveShell()}
      onNewTab={(id) => newTabWithShell(id)}
      onDefault={(id) => setSetting("shell", id)}
    />
  );
}

/** The toolbar's + button with its Shell dropdown (Windows, when more than
 * one shell is present); right-click works with one shell too. Each button
 * is its own ContextMenu trigger, so a secondary click opens at the pointer
 * and closing returns the keyboard focus to the button that opened it; a
 * primary click on ⌄ toggles the menu anchored below it. */
export function NewTabShellControl(props: { newTabLabel: string; below?: boolean; testIDs?: boolean }) {
  const open = signal(false);
  const source = signal<"plus" | "shell" | null>(null);
  const plusOffset = signal(4);
  const shellOffset = signal(4);
  const controlBounds = signal<{ x: number; y: number; width: number; height: number } | null>(null);
  const many = computed(() => shellChoices().length > 1);
  const any = computed(() => shellChoices().length > 0);
  const limit = () => Math.max(140, Math.floor((windowSize().width - 20) / 2));
  const maxWidth = () => Math.min(420, limit());
  const width = () => Math.min(shellMenuWidth(shellChoices(), effectiveShell()), maxWidth());
  let controlRef: ViewRef | null = null;
  let plusRef: ViewRef | null = null;
  let shellRef: ViewRef | null = null;
  let cancelTimer: ReturnType<typeof setTimeout> | null = null;
  const measureControl = () => {
    void (controlRef as ViewRef | null)?.measure().then((m) => {
      if (m) {
        controlBounds.set({
          x: m.pagePosition.x,
          y: m.pagePosition.y,
          width: m.bounds.size.width,
          height: m.bounds.size.height,
        });
      }
    });
  };
  const contextMenuOffset = (from: "plus" | "shell") => (e: { position: { y: number } }) => {
    const offset = props.below ? e.position.y + 4 : 4;
    if (from === "plus") plusOffset.set(offset);
    else shellOffset.set(offset);
  };
  const clearCancel = () => {
    if (cancelTimer !== null) {
      clearTimeout(cancelTimer);
      cancelTimer = null;
    }
  };
  const close = () => {
    clearCancel();
    open.set(false);
    source.set(null);
  };
  cleanup(clearCancel);
  effect(() => {
    if (!open()) return;
    const id = openWindowShield("main", {
      area: controlBounds(),
      onPress: close,
      testID: "shell-menu-scrim",
    });
    return () => closeWindowShieldFor("main", id);
  });
  const plus = () => (
    <IconButton
      ref={(r: ViewRef) => (plusRef = r)}
      variant="toolbar"
      testID={props.testIDs === false ? undefined : "toolbar-new-tab"}
      icon="plus"
      label={props.newTabLabel}
      onContextMenu={contextMenuOffset("plus")}
      onPress={() => {
        close();
        void A.newTab();
      }}
    />
  );
  const chevron = () => (
    <IconButton
      ref={(r: ViewRef) => (shellRef = r)}
      variant="menu"
      testID={props.testIDs === false ? undefined : "toolbar-new-tab-shell"}
      icon="chevronDown"
      label="New Tab with Shell"
      pressed={open()}
      onContextMenu={contextMenuOffset("shell")}
      onPress={() => {
        if (open()) close();
        else {
          beginWindowMenuRequest("main");
          shellOffset.set(4);
          source.set("shell");
          open.set(true);
        }
      }}
    />
  );
  const menu = (from: "plus" | "shell", trigger: JSX.Element) => (
    <ContextMenu
      disabled={!any()}
      open={open() && source() === from}
      onOpenChange={(next, reason) => {
        if (next) {
          clearCancel();
          beginWindowMenuRequest("main");
          source.set(from);
          open.set(true);
          measureControl();
        } else if (source() === from) {
          close();
          if (reason === "cancel") (from === "plus" ? plusRef : shellRef)?.focus();
        }
      }}
      onCancel={() => {
        // Escape also reports open:false with reason "cancel", which closes
        // and restores focus; a press outside leaves the menu open until here.
        clearCancel();
        cancelTimer = setTimeout(() => {
          cancelTimer = null;
          if (source() === from) close();
        }, 0);
      }}
      closeOnPressOutside={false}
      offset={from === "plus" ? plusOffset() : shellOffset()}
      width={width()}
      maxWidth={maxWidth()}
      trigger={trigger}
    >
      <ShellMenuChoices />
    </ContextMenu>
  );
  return (
    <View
      ref={(r: ViewRef) => (controlRef = r)}
      class="flex-row items-center"
      onLayout={() => measureControl()}
    >
      {many() ? (
        <>
          {menu("plus", plus())}
          {menu("shell", chevron())}
        </>
      ) : any() ? (
        menu("plus", plus())
      ) : (
        plus()
      )}
    </View>
  );
}
