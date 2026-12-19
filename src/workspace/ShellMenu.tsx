// The toolbar's Shell dropdown (the ⌄ beside + on Windows) and its Default
// Shell submenu, drawn with the app's own menu (src/ui/menu) rather than
// the system's native menu. The + and ⌄ share one trigger: right-clicking
// it opens the menu at the pointer, pressing ⌄ opens it below with the
// first shell focused, and the Default Shell row cascades to the choice of
// default shell (Automatic or any installed or custom shell).

import { computed, signal, View, type JSX } from "nsh";
import * as A from "../nex/actions";
import { setSetting, settings } from "../state/settings";
import { newTabWithShell, shellChoices, type ShellChoice } from "../state/shell";
import { ContextMenu, IconButton, MenuItem, MenuSeparator, Submenu, menuWidth } from "../ui";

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
      current={settings().shell}
      onNewTab={(id) => newTabWithShell(id)}
      onDefault={(id) => setSetting("shell", id)}
    />
  );
}

/** The toolbar's + button with its Shell dropdown (Windows, when more than
 * one shell is present); right-click works with one shell too. The menu's
 * trigger is a focusable button (the ⌄, or + when there is no ⌄), so closing
 * the menu returns the keyboard focus to the control that opened it. */
export function NewTabShellControl(props: { newTabLabel: string }) {
  const open = signal(false);
  const many = computed(() => shellChoices().length > 1);
  const any = computed(() => shellChoices().length > 0);
  const width = () => shellMenuWidth(shellChoices(), settings().shell);
  const plus = () => (
    <IconButton
      variant="toolbar"
      testID="toolbar-new-tab"
      icon="plus"
      label={props.newTabLabel}
      onPress={() => {
        open.set(false);
        void A.newTab();
      }}
    />
  );
  const menu = (trigger: JSX.Element) => (
    <ContextMenu
      disabled={!any()}
      open={open()}
      onOpenChange={(next) => open.set(next)}
      width={width()}
      trigger={trigger}
    >
      <ShellMenuChoices />
    </ContextMenu>
  );
  return (
    <View class="flex-row items-center">
      {many() ? (
        <>
          <View onContextMenu={() => open.set(!open())}>{plus()}</View>
          {menu(
            <IconButton
              variant="menu"
              testID="toolbar-new-tab-shell"
              icon="chevronDown"
              label="New Tab with Shell"
              pressed={open()}
              onPress={() => open.set(!open())}
            />,
          )}
        </>
      ) : any() ? (
        menu(plus())
      ) : (
        plus()
      )}
    </View>
  );
}
