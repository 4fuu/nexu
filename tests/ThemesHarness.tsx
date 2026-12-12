// Settings ▸ Themes alone, for tests/themes.test.tsx: the page and its
// theme editor, with the custom themes loaded from storage as the app
// loads them at startup.

import { mount, Scroll, View } from "nsh";
import { loadCustomThemes } from "../src/state/customThemes";
import { ThemesPage } from "../src/settings/ThemesPage";

void loadCustomThemes();

mount(() => (
  <View class="flex-1 bg-settings-detail">
    <Scroll class="flex-1">
      <View class="px-5 pt-3 pb-8">
        <ThemesPage />
      </View>
    </Scroll>
  </View>
));
