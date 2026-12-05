export class ApiProblem extends Error {
  constructor(
    readonly code: string | undefined,
    readonly status: number,
  ) {
    super(code);
  }
}
