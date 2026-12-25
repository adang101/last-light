// The payment and ad provider's verifier (see `StoreVerifier` in src/shared/store/server.ts). No provider is chosen,
// so there is none: every receipt and ad callback is refused, and no environment setting can change that. Choosing a
// provider means writing its verifier here.

export const purchaseVerifier: object | null = null;
export const adVerifier: object | null = null;
