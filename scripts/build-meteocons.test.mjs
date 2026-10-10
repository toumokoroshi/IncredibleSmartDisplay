import { describe, expect, it } from "vitest";

import { toStaticSvg, withContrastFixes } from "./build-meteocons.mjs";

describe("build-meteocons", () => {
  it("outlines light clouds and darkens fog lines", () => {
    const svg = `<path id="Cloud" d="M0 0" fill="#F3F7FE"/><path id="Cloud_3" d="M1 1" fill="#B0BCCD"/><path d="M2 2" fill="#7C8CA2"/><path id="Line 1" d="M40 89H88" stroke="#E2E8F0"/>`;

    expect(withContrastFixes(svg)).toBe(
      `<path id="Cloud" d="M0 0" fill="#F3F7FE" stroke="#8796AD" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>` +
        `<path id="Cloud_3" d="M1 1" fill="#B0BCCD" stroke="#8796AD" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>` +
        `<path d="M2 2" fill="#7C8CA2"/><path id="Line 1" d="M40 89H88" stroke="#94A3B8"/>`,
    );
  });

  it("removes animation elements and trims the empty margin", () => {
    const svg = `<svg viewBox="0 0 128 128"><g id="Cloud"><path d="M0 0"/>
<animateTransform attributeName="transform" type="translate" values="0 0;0 -3;0 0" dur="3s" repeatCount="indefinite"/></g></svg>`;

    expect(toStaticSvg(svg)).toBe(`<svg viewBox="14 14 100 100"><g id="Cloud"><path d="M0 0"/>\n</g></svg>`);
  });

  it("lightens near-black strokes and fills so they read on dark backgrounds", () => {
    expect(withContrastFixes(`<path d="M0 0" stroke="#202939"/><path d="M1 1" fill="#202939"/>`)).toBe(
      `<path d="M0 0" stroke="#64748B"/><path d="M1 1" fill="#64748B"/>`,
    );
  });

  it("reveals elements that start hidden and are faded in by an opacity animation", () => {
    const svg = `<svg viewBox="0 0 128 128"><path id="Raindrop 2" d="M64 83V95" opacity="0"><animateTransform attributeName="transform" type="translate" values="0 0;0 20" dur="1s"/><animate attributeName="opacity" values="0;1;1;0" dur="1s"/></path></svg>`;

    expect(toStaticSvg(svg)).toBe(`<svg viewBox="14 14 100 100"><path id="Raindrop 2" d="M64 83V95"></path></svg>`);
  });

  it("keeps a hidden start state that no opacity animation reveals", () => {
    const svg = `<svg viewBox="0 0 128 128"><path d="M0 0" opacity="0"><animateTransform attributeName="transform" type="rotate" values="0;360" dur="6s"/></path></svg>`;

    expect(toStaticSvg(svg)).toBe(`<svg viewBox="14 14 100 100"><path d="M0 0" opacity="0"></path></svg>`);
  });

  it("rejects animation elements with children", () => {
    expect(() => toStaticSvg(`<animate attributeName="opacity"><set/></animate>`)).toThrow();
  });
});
