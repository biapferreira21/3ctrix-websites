import test from "node:test";
import assert from "node:assert/strict";
import { discoveryGuides, eventCollections, guideEvents, guideExplorerURL } from "../src/lib/event-pages.ts";
const base = {id:"e",slug:"example",name:"AI event",city:"San Francisco",country:"United States",countryCode:"US",precision:"city",region:"Americas",topics:["AI"],start:"2027-02-01",end:"2027-02-02",updatedAt:"2026-12-10"};
test("search landing pages contain only the intended upcoming events, with undated editions retained", () => {
  const all = [base,{...base,id:"past",end:"2026-12-01"},{...base,id:"unknown",start:"",end:""},{...base,id:"software",topics:["Software"]},{...base,id:"other-city",city:"San Jose"},{...base,id:"approx",precision:"country"},{...base,id:"eu",city:"Paris",countryCode:"FR",region:"Europe"}];
  const guide = slug => discoveryGuides.find(g=>g.slug===slug);
  assert.deepEqual(guideEvents(all,guide("ai-san-francisco"),"2026-12-12").map(e=>e.id),["e","unknown"]);
  assert.deepEqual(guideEvents(all,guide("ai-europe"),"2026-12-12").map(e=>e.id),["eu"]);
  assert.ok(guideEvents(all,guide("ai-usa"),"2026-12-12").every(e=>e.countryCode==="US"));
  assert.ok(guideExplorerURL(guide("ai-usa")).includes("country=US"));
  const collections = eventCollections(all,"2026-12-12").filter(c=>c.type==="guide");
  assert.equal(collections.length,3);
  assert.ok(collections.every(c=>c.updatedAt==="2026-12-12"));
  assert.equal(eventCollections([],"2026-12-12").length,0);
});
