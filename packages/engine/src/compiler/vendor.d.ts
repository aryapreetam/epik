// The official Kotlin/JS legacy distribution exposes a mangled, untyped ABI.
declare module 'kotlin' {
  const Kotlin: any;
  export default Kotlin;
}
declare module 'kotlinx-coroutines-core' {
  const coroutines: any;
  export default coroutines;
}
