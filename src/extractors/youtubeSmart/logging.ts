export function makeSmartLog(prefix: string) {
  return (message: string, extra?: unknown) => {
    if (extra !== undefined) {
      // eslint-disable-next-line no-console
      console.log(`${prefix} ${message}`, extra);
      return;
    }
    // eslint-disable-next-line no-console
    console.log(`${prefix} ${message}`);
  };
}
