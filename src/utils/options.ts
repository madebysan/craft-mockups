export interface Option<T extends string> {
  value: T
  label: string
}

/** Builds options from plain values: 'studio' becomes "Studio" */
export const toOptions = <T extends string>(values: readonly T[], labels: Partial<Record<T, string>> = {}): Option<T>[] =>
  values.map((value) => ({ value, label: labels[value] ?? value[0].toUpperCase() + value.slice(1) }))
