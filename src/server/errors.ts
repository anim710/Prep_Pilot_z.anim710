// Expected, user-facing failures from the service layer. Server actions turn these into
// messages; anything else is a bug and is re-thrown.
export class DomainError<Code extends string = string> extends Error {
  constructor(readonly code: Code, message: string) {
    super(message);
    this.name = new.target.name;
  }
}
