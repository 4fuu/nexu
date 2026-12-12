import { Image, token, type Tokens } from "nsh";
import { iconUri, type IconName } from "./icons";

export type IconTone = keyof Tokens;

/** An icon of the app's family, tinted with a theme token. */
export function Icon(props: { name: IconName; size?: number; tone?: IconTone; color?: string; opacity?: number }) {
  return (
    <Image
      src={iconUri(props.name)}
      accessibilityElementsHidden
      style={{
        width: props.size ?? 16,
        height: props.size ?? 16,
        tintColor: props.color ?? (token(props.tone ?? "foreground") as string),
        opacity: props.opacity ?? 1,
      }}
    />
  );
}
