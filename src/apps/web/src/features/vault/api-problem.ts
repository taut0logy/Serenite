export class ApiProblem extends Error {
  constructor(
    readonly code: string | undefined,
    readonly status: number,
  ) {
    super(code);
  }
}

export const apiProblem = (error: unknown, response: Response) =>
  new ApiProblem((error as { code?: string } | undefined)?.code, response.status);
