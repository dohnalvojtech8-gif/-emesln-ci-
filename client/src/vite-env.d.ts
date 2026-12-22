declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

/** Písmo pro PDF jako soubor připravený autory pdfmake. */
declare module 'pdfmake/build/fonts/Roboto' {
  const font: Parameters<typeof import('pdfmake/build/pdfmake').addFontContainer>[0];
  export default font;
}
