/** JSON Schema Draft 7 keywords used by this package. */
export interface JsonSchema {
  readonly type?: 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'null';
  readonly properties?: Readonly<Record<string, JsonSchema>>;
  readonly required?: readonly string[];
  readonly additionalProperties?: boolean;
  readonly items?: JsonSchema | readonly JsonSchema[];
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly minimum?: number;
  readonly maximum?: number;
  readonly enum?: readonly string[];
  readonly const?: string | number | boolean | null;
  readonly anyOf?: readonly JsonSchema[];
  readonly oneOf?: readonly JsonSchema[];
  readonly pattern?: string;
  readonly format?: string;
}

export function object<P extends Record<string, JsonSchema>>(
  properties: P,
  optional: readonly (keyof P & string)[] = [],
): JsonSchema {
  const optionalKeys = new Set<string>(optional);
  return {
    type: 'object',
    properties,
    additionalProperties: false,
    required: Object.keys(properties).filter((key) => !optionalKeys.has(key)),
  };
}

export function list(items: JsonSchema, maxItems: number, minItems = 0): JsonSchema {
  return { type: 'array', items, minItems, maxItems };
}

export function tuple(...items: readonly JsonSchema[]): JsonSchema {
  return { type: 'array', items, minItems: items.length, maxItems: items.length };
}

export function integer(minimum: number, maximum: number): JsonSchema {
  return { type: 'integer', minimum, maximum };
}

export function number(minimum: number, maximum: number): JsonSchema {
  return { type: 'number', minimum, maximum };
}

export function string(minLength: number, maxLength: number, pattern?: string): JsonSchema {
  return { type: 'string', minLength, maxLength, ...(pattern === undefined ? {} : { pattern }) };
}

export function enumeration(values: readonly string[]): JsonSchema {
  return { type: 'string', enum: values };
}

export function nullable(schema: JsonSchema): JsonSchema {
  return { anyOf: [schema, nullValue] };
}

export const nullValue = { type: 'null' } as const satisfies JsonSchema;
export const booleanValue = { type: 'boolean' } as const satisfies JsonSchema;
export const isoDateTime = { type: 'string', format: 'date-time', maxLength: 64 } as const satisfies JsonSchema;
export const uuid = { type: 'string', format: 'uuid', minLength: 36, maxLength: 36 } as const satisfies JsonSchema;
export const uint32 = integer(0, 4_294_967_295);
export const positiveUint32 = integer(1, 4_294_967_295);
export const level = integer(1, 10);
export const patientCode = string(1, 32, '^[A-Z0-9][A-Z0-9-]*$');
export const keyId = string(1, 64, '^[A-Za-z0-9_-]+$');
export const hash = string(43, 43, '^[A-Za-z0-9_-]{43}$');
export const kneeDegrees = number(0, 180);
export const flexionCentidegrees = integer(-18_000, 18_000);

export const channelIds = ['A', 'B'] as const;
export type ChannelId = typeof channelIds[number];
export type Channels<T> = { A: T; B: T };
export const channelIdSchema = enumeration(channelIds);

export function channelPair(value: JsonSchema): JsonSchema {
  return object({ A: value, B: value });
}
