// The Diagnostics window's content alone, for its headless test.

import { mount } from "nsh";
import { diagnosticsOpen } from "../../state/ui";
import { DiagnosticsContent } from "../DiagnosticsWindow";

diagnosticsOpen.set(true);
mount(DiagnosticsContent);
