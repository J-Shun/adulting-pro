// fast-check generators shared by the date engine's tests. Test-only: never
// import this from application code (fast-check is a devDependency).
import fc from "fast-check";

/**
 * Any real calendar day between 1900 and 2200. Built from Date's own ISO
 * output, so the generator does not depend on the code under test.
 */
export const anyDay = fc
  .date({
    min: new Date("1900-01-01T00:00:00Z"),
    max: new Date("2200-12-31T00:00:00Z"),
    noInvalidDate: true,
  })
  .map((date) => date.toISOString().slice(0, 10));

export const anyAnchorDay = fc.integer({ min: 1, max: 31 });
