import { expect, it } from "vitest";
import { compareCloses } from "./compare-closes";

const first = [{date:"2026-01-01",close:50},{date:"2026-01-02",close:100},{date:"2026-01-04",close:150}];
const second = [{date:"2026-01-02",close:40},{date:"2026-01-03",close:32},{date:"2026-01-04",close:30}];

it("uses the first shared close and skips missing dates",()=>{
  expect(compareCloses([first,second],7)).toEqual([
    {date:"2026-01-02",values:[0,0]},
    {date:"2026-01-04",values:[50,-25]},
  ]);
});
it("bounds the window by UTC days rather than the number of observations",()=>{
  expect(compareCloses([first,second],2)).toEqual([{date:"2026-01-04",values:[0,0]}]);
});
it("does not produce a comparison without shared observations",()=>{
  expect(compareCloses([first,[]],30)).toEqual([]);
});

it("compares three assets on shared dates with independent baselines",()=>{
  const third = [{date:"2026-01-02",close:20},{date:"2026-01-04",close:25}];
  expect(compareCloses([first,second,third],7).at(-1)?.values).toEqual([50,-25,25]);
});
