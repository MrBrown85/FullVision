declare module '*.module.css' {
  const names: Readonly<Record<string, string>>;
  export default names;
}
declare module '*.css';
declare module '*.csv?url&no-inline' {
  const address: string;
  export default address;
}
declare module '*.svg' {
  const address: string;
  export default address;
}
