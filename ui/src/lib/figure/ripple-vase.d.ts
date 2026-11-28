// Figure de FabWeave (ripple-vase.js).
export declare const rippleVase: {
  name: string;
  means: string;
  rules: number[];
  range: [number, number, number];
  tour: ([number, number] | null)[];
  mount(host: { stage: HTMLElement | undefined; svg: SVGSVGElement; read: { textContent: string } }, value: number): { set(v: number): void; destroy(): void };
};
