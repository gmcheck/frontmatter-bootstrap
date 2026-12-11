/**
 * Test-only entry point.
 *
 * Re-exports the modules that have no Obsidian runtime dependency, so the smoke
 * tests can import the real implementations instead of hand-copied mirrors.
 * Anything importing the `obsidian` package at runtime must stay out of here.
 */
export * from "../src/types";
export * from "../src/template";
export * from "../src/metadata";
export * from "../src/validation/validators/required";
export * from "../src/validation/validators/enum";
export * from "../src/validation/validators/date";
export * from "../src/validation/validators/unknown";
export * from "../src/validation/report";
export * from "../src/census";
