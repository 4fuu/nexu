import { Storage } from "nsh";
import { Nex } from "nex-native";
import type { Status } from "../src/nex/types";

// Keep the real connection and model. A native test mock cannot return a live accessor.
const nativeStatus = Nex.status.bind(Nex);
Nex.status = async () => {
  const read = await nativeStatus();
  const origin = await Storage.getItem("test.serverOrigin");
  return () => ({ ...(read() as Status), origin });
};

void import("../App");
