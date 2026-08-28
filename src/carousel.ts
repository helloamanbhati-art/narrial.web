export const wrapIndex = (index: number, length: number) => ((index % length) + length) % length
