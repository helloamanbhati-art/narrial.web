export type ValidationIssue = Readonly<{
  path: string
  message: string
}>

export type ParseResult<T> =
  | Readonly<{ success: true; data: T }>
  | Readonly<{ success: false; issues: readonly ValidationIssue[] }>

export interface RuntimeSchema<T> {
  parse(value: unknown): T
  safeParse(value: unknown): ParseResult<T>
}

export class ContractValidationError extends Error {
  constructor(readonly issues: readonly ValidationIssue[]) {
    super(issues.map((issue) => `${issue.path}: ${issue.message}`).join('; '))
    this.name = 'ContractValidationError'
  }
}

export function createSchema<T>(validate: (value: unknown) => ParseResult<T>): RuntimeSchema<T> {
  return {
    parse(value) {
      const result = validate(value)
      if (!result.success) throw new ContractValidationError(result.issues)
      return result.data
    },
    safeParse: validate,
  }
}

export const success = <T>(data: T): ParseResult<T> => ({ success: true, data })

export const failure = (...issues: ValidationIssue[]): ParseResult<never> => ({
  success: false,
  issues,
})

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0

export const isIsoDateTime = (value: unknown): value is string =>
  isNonEmptyString(value) && !Number.isNaN(Date.parse(value)) && value.includes('T')
