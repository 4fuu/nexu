// The drawn menu primitive alone, for tests/menu.test.tsx: a shortcut
// column, a disabled row and a menu action's report.

import { mount, signal, Text, View } from "nsh";
import { ContextMenu, MenuItem, MenuSeparator } from "../src/ui";

const picked = signal("none");

mount(() => {
  const open = signal(false);
  const trigger = (
    <View testID="menu-anchor" class="h-7 w-20 items-center justify-center bg-tab">
      <Text class="text-[13px] text-foreground">Anchor</Text>
    </View>
  );
  return (
    <View class="flex-1 gap-2 p-4">
      <View role="button" testID="menu-open" class="h-7 w-20 items-center justify-center bg-tab" onPress={() => open.set(true)}>
        <Text class="text-[13px] text-foreground">Open</Text>
      </View>
      <Text class="text-[13px] text-foreground">picked: {picked()}</Text>
      <ContextMenu open={open()} onOpenChange={(next) => open.set(next)} width={300} maxWidth={300} trigger={trigger}>
        <MenuItem testID="menu-copy" label="复制全部内容并保留格式" shortcut="ctrl+shift+c" onSelect={() => picked.set("copy")} />
        <MenuItem testID="menu-disabled" label="不可执行的菜单项" shortcut="ctrl+d" disabled onSelect={() => picked.set("disabled")} />
        <MenuSeparator />
        <MenuItem testID="menu-close" label="关闭" shortcut="escape" onSelect={() => picked.set("close")} />
      </ContextMenu>
    </View>
  );
});
