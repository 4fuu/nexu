// The app against the real server, with the status reporting protocol 7 as
// a server left running from before an update would: the cross-session UI
// must stay disabled while same-session moves still work.

import { Storage } from "nsh";
import { Nex } from "nex-native";
import type { Status } from "../src/nex/types";

const nativeStatus = Nex.status.bind(Nex);
Nex.status = async () => {
  const read = await nativeStatus();
  const protocol = Number(await Storage.getItem("test.protocol"));
  return () => {
    const s = read() as Status;
    return {
      ...s,
      server: s.server && protocol ? { ...s.server, protocol } : s.server,
    };
  };
};

void import("../App");
