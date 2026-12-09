import { ApiProblem } from '../vault/api-problem';

export class DiaryProblem extends ApiProblem {
  constructor(
    code: string | undefined,
    status: number,
    readonly concern: boolean,
    readonly revision: number | null,
  ) {
    super(code, status);
  }
}
