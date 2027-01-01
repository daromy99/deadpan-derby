// Vite's `?raw` imports hand back the file text, which is how test/client.test.ts loads the browser script.
declare module "*?raw" {
  const text: string;
  export default text;
}
