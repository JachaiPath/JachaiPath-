import type bn from "./dictionaries/bn"

type WidenValue<V> = V extends string
  ? string
  : V extends readonly (infer U)[]
    ? WidenValue<U>[]
    : V extends object
      ? Widen<V>
      : V

/** Same shape, with string literals widened, so English can match Bangla. */
export type Widen<T> = { [K in keyof T]: WidenValue<T[K]> }

/** Every dictionary has exactly the shape of the Bangla source. */
export type Dictionary = Widen<typeof bn>
