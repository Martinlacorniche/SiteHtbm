// Les règles du tunnel qui se vérifient sans navigateur ni réseau : `npm test`.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

/* Le Node de la machine ne lit pas le TypeScript : on le traduit ici, avec le compilateur déjà installé. */
const lire = (nom) => import(`data:text/javascript;base64,${Buffer.from(ts.transpileModule(
  readFileSync(new URL(`../src/lib/${nom}.ts`, import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } },
).outputText).toString("base64")}`);
const { jourParis, jourApres, sejourAVenir } = await lire("jourParis");
const { totalSejour } = await lire("totalSejour");
const { lireRefus } = await lire("refusVente");

test("le jour est celui de Paris, pas celui du téléphone", () => {
  // 18 h 30 à New York le 23 = 0 h 30 à Paris le 24.
  assert.equal(jourParis(new Date("2026-12-23T23:30:00Z")), "2026-12-24");
  assert.equal(jourParis(new Date("2026-07-01T21:59:00Z")), "2026-07-01");
  assert.equal(jourParis(new Date("2026-07-01T22:00:00Z")), "2026-07-02");
  assert.equal(jourApres("2027-03-27", 1), "2027-03-28"); // passage à l'heure d'été
  assert.equal(jourApres("2026-12-31", 1), "2027-01-01");
});

test("une arrivée passée repart de ce soir, une arrivée à venir ne bouge pas", () => {
  assert.deepEqual(sejourAVenir("2026-12-23", "2026-12-24", "2026-12-24"), { arrivee: "2026-12-24", depart: "2026-12-25" });
  assert.deepEqual(sejourAVenir("2026-12-23", "2026-12-27", "2026-12-24"), { arrivee: "2026-12-24", depart: "2026-12-27" });
  assert.deepEqual(sejourAVenir("2026-12-24", "2026-12-25", "2026-12-24"), { arrivee: "2026-12-24", depart: "2026-12-25" });
});

test("le total : mêmes montants que les ventes réelles de La Corniche (ventes_moteur)", () => {
  // 07/12/2026 : 1 nuit à deux avec petit-déjeuner, débitée 154,66 €.
  assert.equal(totalSejour({ chambres: [109], personnes: 2, nuits: 1, taxe: 2.83, petitDejeuner: 20 }), 154.66);
  // 05/12/2026 : 430 € de chambres, 120 € de petit-déjeuner, 16,98 € de taxe.
  assert.equal(totalSejour({ chambres: [215, 215], personnes: 2, nuits: 3, taxe: 2.83, petitDejeuner: 20 }), 566.98);
  assert.equal(totalSejour({ chambres: [130], personnes: 1, nuits: 1, taxe: 2.83 }), 132.83);
  // Les Voiles, deux chambres, deux nuits.
  assert.equal(totalSejour({ chambres: [240.1, 240.2], personnes: 4, nuits: 2, taxe: 1.86 }), 495.18);
});

test("un refus de NWH ne montre jamais un texte technique", () => {
  assert.deepEqual(lireRefus(409, { erreur: "plus disponible", message: "plus disponible" }), { perdue: "pris" });
  assert.deepEqual(lireRefus(409, { erreur: "prix change", message: "x" }), { perdue: "prix" });
  // Un NWH d'avant la mise à jour : le prix HotSoft arrivait en 409 « plus disponible ».
  assert.deepEqual(lireRefus(409, { erreur: "plus disponible", message: "Le prix posé par HotSoft (1 €)…" }), { perdue: "pris" });
  assert.deepEqual(lireRefus(502, { erreur: "refus", message: "HotSoft a refusé la chambre : X" }), { perdue: null, message: null });
  assert.deepEqual(lireRefus(502, null), { perdue: null, message: null });
  assert.deepEqual(lireRefus(501, { erreur: "prepaye indisponible", message: "Ce tarif est prépayé…" }), { perdue: null, message: "Ce tarif est prépayé…" });
});
