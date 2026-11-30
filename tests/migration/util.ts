import { expect } from 'vitest'

/** Strip the common indentation of a fixture written inside a template literal. */
export function dedent(text: string): string {
    const lines = text
        .replace(/^\n/, '')
        .replace(/\n\s*$/, '\n')
        .split('\n')
    const indents = lines.filter((l) => l.trim()).map((l) => /^ */.exec(l)![0].length)
    const min = indents.length ? Math.min(...indents) : 0
    return lines.map((l) => l.slice(min)).join('\n')
}

interface Result {
    output: string
    report: { rule: string; severity: string; message: string; line: number }[]
}

/**
 * Run a codemod on a fixture and check the output. Every fixture is also run a second time on its own output,
 * because every codemod has to be idempotent.
 */
export function expectTransform(
    transform: (source: string, file: string, options?: Record<string, unknown>) => Result,
    file: string,
    input: string,
    expected: string,
    options?: Record<string, unknown>
): Result {
    const result = transform(dedent(input), file, options)
    expect(result.output).toBe(dedent(expected))
    const again = transform(result.output, file, options)
    expect(again.output).toBe(result.output)
    return result
}

export const rules = (result: Result) => result.report.map((r) => r.rule)
