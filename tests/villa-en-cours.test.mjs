import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

/* Le Node de la machine ne lit pas le TypeScript (voir moteur.test.mjs). */
const { villaEnCours } = await import(`data:text/javascript;base64,${Buffer.from(ts.transpileModule(
  readFileSync(new URL("../src/lib/villaEnCours.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } },
).outputText).toString("base64")}`);

const s = [{ date_arrivee: "2027-03-26", date_depart: "2027-03-29" }];
const a = (iso) => villaEnCours(s, new Date(iso));

test("la page passe en villa à midi le jour d'arrivée, et en revient à midi le jour du départ (heure de Paris)", () => {
  assert.equal(a("2027-03-26T10:59:00Z"), false); // 11 h 59 à Paris (hiver)
  assert.equal(a("2027-03-26T11:00:00Z"), true);
  assert.equal(a("2027-03-28T01:30:00Z"), true); // nuit du changement d'heure
  assert.equal(a("2027-03-29T09:59:00Z"), true); // 11 h 59 à Paris (été)
  assert.equal(a("2027-03-29T10:00:00Z"), false);
});
test("sans villa, c'est l'hôtel", () => assert.equal(villaEnCours([], new Date()), false));
