// The shared window menu host alone, for tests/menu-host.test.tsx: opens
// menus at known points and widths, and reports outside presses.

import { keymap, mount, signal, Text, View } from "nsh";
import { MenuHost, MenuItem, MenuScrim, menuLocked, openWindowMenu } from "../src/ui/menu";
import { setSetting } from "../src/state/settings";

const count = signal(0);
const picked = signal("none");
const hits = signal(0);

function pick(name: string) {
  picked.set(name);
  hits.update((n) => n + 1);
}

function openMenu(windowId: string, label: string, x: number, y: number, width: number) {
  openWindowMenu(windowId, {
    x,
    y,
    width,
    maxWidth: width,
    content: (
      <>
        <MenuItem testID={`${windowId}-${label}-one`} label={`${label} One`} onSelect={() => pick(`${windowId}:${label}:one`)} />
        <MenuItem testID={`${windowId}-${label}-two`} label={`${label} Two`} onSelect={() => pick(`${windowId}:${label}:two`)} />
      </>
    ),
  });
}

mount(() => {
  keymap.bind("f2", () => openMenu("a", "Beta", 80, 300, 260), { when: "always", overFocused: true });
  return (
    <View class="flex-1">
      <MenuHost window="a" />
      <MenuHost window="b" />
      <View
        class="flex-1 p-4 gap-2"
        style={menuLocked("a") || menuLocked("b") ? { pointerEvents: "none" } : undefined}
      >
        <View testID="bg-press" role="button" class="h-8 w-40 items-center justify-center bg-tab" onPress={() => count.update((n) => n + 1)}>
          <Text class="text-[13px] text-foreground">Press background</Text>
        </View>
        <Text testID="count" class="text-[13px] text-foreground">
          pressed: {count()}
        </Text>
        <Text testID="picked" class="text-[13px] text-foreground">
          picked: {picked()} hits: {hits()}
        </Text>
        <View testID="open-a-alpha" role="button" class="h-8 w-40 items-center justify-center bg-tab" onPress={() => openMenu("a", "Alpha", 240, 160, 320)}>
          <Text class="text-[13px] text-foreground">Alpha A</Text>
        </View>
        <View testID="open-a-beta" role="button" class="h-8 w-40 items-center justify-center bg-tab" onPress={() => openMenu("a", "Beta", 80, 300, 260)}>
          <Text class="text-[13px] text-foreground">Beta A</Text>
        </View>
        <View testID="open-b-gamma" role="button" class="h-8 w-40 items-center justify-center bg-tab" onPress={() => openMenu("b", "Gamma", 40, 340, 200)}>
          <Text class="text-[13px] text-foreground">Gamma B</Text>
        </View>
        <View testID="animation-off" role="button" class="h-8 w-40 items-center justify-center bg-tab" onPress={() => setSetting("animationStyle", "off")}>
          <Text class="text-[13px] text-foreground">Animation off</Text>
        </View>
      </View>
      <MenuScrim window="a" />
      <MenuScrim window="b" />
    </View>
  );
});
