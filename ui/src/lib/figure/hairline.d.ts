// Types minimaux du noyau Hairline (hairline.js), pour ce que l'application en appelle.
declare const HL: {
  inject(root: Document): void;
  mk(tag: string, attrs: Record<string, string>, parent?: Element): SVGSVGElement;
  [name: string]: unknown;
};
export default HL;
