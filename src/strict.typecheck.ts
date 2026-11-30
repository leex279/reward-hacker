type StringValue<T extends string> = T

// @ts-expect-error Strict mode rejects null where a string is required.
export type StrictNullCheck = StringValue<null>
