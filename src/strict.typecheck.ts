type StringValue<T extends string> = T

// @ts-expect-error Strict mode rejects null where a string is required.
export type StrictNullCheck = StringValue<null>

// @ts-expect-error Strict mode rejects parameters with an implicit any type.
export declare function requireTypedParameter(value): void
