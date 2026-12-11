const PREFIX = "vault:v1";

export function itemAad(userId: string, collection: string, id: string): string {
  return `${PREFIX}:${userId}:item:${collection}:${id}`;
}

export function fileAad(userId: string, attachmentId: string): string {
  return `${PREFIX}:${userId}:file:${attachmentId}`;
}

export function fileKeyAad(userId: string, attachmentId: string): string {
  return `${PREFIX}:${userId}:filekey:${attachmentId}`;
}

export function keyringAad(userId: string, kind: "master" | "recovery" | "answers"): string {
  return `${PREFIX}:${userId}:keyring:${kind}`;
}

export function smsStateAad(userId: string): string {
  return `${PREFIX}:${userId}:sms-state`;
}

export function queryAad(userId: string, key: string): string {
  return `${PREFIX}:${userId}:query:${key}`;
}

export function pendingTransactionsAad(userId: string): string {
  return `${PREFIX}:${userId}:pending-transactions`;
}
