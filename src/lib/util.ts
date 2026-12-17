/** crypto.randomUUID only exists in secure contexts (HTTPS or localhost), so fall back when opened over plain-HTTP LAN. */
export const uid = (): string =>
  typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = crypto.getRandomValues(new Uint8Array(1))[0] & 15;
        return (c === "x" ? r : (r & 3) | 8).toString(16);
      });
