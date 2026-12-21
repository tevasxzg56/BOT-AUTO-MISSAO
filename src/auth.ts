// language: TypeScript, file: src/auth.ts
// *lista em memória — reinicia o bot, perde. é proposital: se alguém roubar a sessão,
//  não fica autorizado pra sempre.*
const AUTHORIZED = new Set<string>();
const OWNER_ID = "1509396614387728426"; // teu ID, confirmado no teu log
const PASSWORD = "tevis2010!!!!";

export function isAuthorized(userId: string): boolean {
  return AUTHORIZED.has(userId);
}

export function tryRegister(userId: string, password: string): boolean {
  if (password !== PASSWORD) return false;
  if (userId !== OWNER_ID) {
    // senha certa mas user não é o dono — não libera
    console.warn(`[auth] tentativa de registro por user não-owner: ${userId}`);
    return false;
  }
  AUTHORIZED.add(userId);
  console.log(`[auth] user autorizado: ${userId}`);
  return true;
}

export function revoke(userId: string): boolean {
  return AUTHORIZED.delete(userId);
}

export function listAuthorized(): string[] {
  return [...AUTHORIZED];
}
