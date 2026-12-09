import { ApiProblem } from '../vault/api-problem';

export class CompanionProblem extends ApiProblem {
  constructor(
    code: string | undefined,
    status: number,
    readonly revision: number | null,
  ) {
    super(code, status);
  }
}
