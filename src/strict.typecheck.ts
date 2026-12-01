// TypeScript 7 rejects alwaysStrict: false with TS5108.
type StringValue<T extends string> = T

// @ts-expect-error Strict mode rejects null where a string is required.
export type StrictNullCheck = StringValue<null>

// @ts-expect-error Strict mode rejects parameters with an implicit any type.
export declare function requireTypedParameter(value): void

export function widenParameter(
  acceptString: (value: string) => void,
): (value: string | number) => void {
  // @ts-expect-error strictFunctionTypes checks parameters contravariantly.
  return acceptString
}

export function bindCallApply(takesString: (value: string) => void): void {
  // @ts-expect-error strictBindCallApply checks call arguments.
  takesString.call(undefined, 1)
}

export class UninitializedProperty {
  // @ts-expect-error strictPropertyInitialization checks that the property is initialized.
  value: string
}

export function implicitThis() {
  // @ts-expect-error noImplicitThis rejects an untyped this.
  return this
}

export function unknownCatch(): void {
  try {
    throw new Error()
  } catch (error) {
    // @ts-expect-error useUnknownInCatchVariables types the error as unknown.
    void error.message
  }
}

export function iteratorValue(values: string[]): string {
  // @ts-expect-error strictBuiltinIteratorReturn includes undefined for a completed iterator.
  return values.values().next().value
}
