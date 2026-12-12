// Vite's ?raw imports give a file's text. Declared here because @brewday/ui does
// not depend on Vite's client types.
declare module '*.css?raw' {
  const text: string;
  export default text;
}
