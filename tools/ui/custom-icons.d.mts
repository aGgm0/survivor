// Types de custom-icons.mjs pour les tests (tests/icons.test.ts)
export interface CustomIcon {
  readonly palette: Readonly<Record<string, string>>;
  readonly rows: readonly string[];
}
export declare const CUSTOM_ICONS: Readonly<Record<string, CustomIcon>>;
export declare function customIconImage(art: CustomIcon): {
  width: number;
  height: number;
  data: Uint8Array;
};
