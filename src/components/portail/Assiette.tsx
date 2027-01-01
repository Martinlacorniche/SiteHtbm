// L'ASSIETTE DU MENU DU JOUR, vue de dessus. On la remplit au doigt : la base se pose, l'accompagnement par-dessus.
// Le dessin suit le nom du plat (le menu change chaque jour) ; un nom inconnu reçoit un dessin passe-partout.

type Dessin = "pates" | "riz" | "feculent" | "viande" | "poisson" | "dahl" | "legumes";

export function dessinDe(nom: string, base: boolean): Dessin {
  const n = nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/œ/g, "oe");
  if (base) return /linguin|pate|spaghet|tagliat|penne|nouille|fusilli/.test(n) ? "pates" : /riz|quinoa|boulgour|semoule|ble/.test(n) ? "riz" : "feculent";
  if (/merlu|lieu|poisson|saumon|cabillaud|dorade|daurade|thon|loup|colin|crevette|ecreviss/.test(n)) return "poisson";
  if (/dahl|curry|lentille|houmous/.test(n)) return "dahl";
  if (/boeuf|veau|poulet|boulette|agneau|porc|canard|volaille|dinde/.test(n)) return "viande";
  return "legumes";
}

const GRAINS = Array.from({ length: 64 }, (_, i) => {
  const a = i * 2.39996, r = 3.1 * Math.sqrt(i);
  return { x: +(50 + r * Math.cos(a)).toFixed(1), y: +(50 + r * Math.sin(a)).toFixed(1), d: (i * 47) % 180, c: ["#F6EBCF", "#C98F55", "#6B3A2E"][i % 3] };
});

export function Aliment({ dessin }: { dessin: Dessin }) {
  switch (dessin) {
    case "pates":
      return (
        <g fill="none" strokeLinecap="round" strokeWidth="3.4">
          <circle cx="50" cy="50" r="25" fill="#E2B04E" stroke="none" />
          {[24, 19.5, 15, 10.5, 6].map((r, i) => (
            <circle key={r} cx={50 + (i % 2)} cy={50 - (i % 2)} r={r} stroke={i % 2 ? "#F7D988" : "#F0C766"} strokeDasharray={`${r * 4.6} ${r * 0.7}`} transform={`rotate(${i * 67} 50 50)`} />
          ))}
          <path d="M27 58q-6 6 2 10M72 38q7 -3 6 5M60 74q7 3 11 -4" stroke="#F0C766" />
        </g>
      );
    case "riz":
      return (
        <g>
          <circle cx="50" cy="50" r="26" fill="#E9D6AC" />
          {GRAINS.map((g, i) => <ellipse key={i} cx={g.x} cy={g.y} rx="2.9" ry="1.25" fill={g.c} transform={`rotate(${g.d} ${g.x} ${g.y})`} />)}
        </g>
      );
    case "feculent":
      return <g><circle cx="50" cy="50" r="25" fill="#E8C987" /><path d="M34 46q8 -9 17 -3t16 -4M35 57q9 -7 17 -1t14 -3" fill="none" stroke="#F6E2B4" strokeWidth="4" strokeLinecap="round" /></g>;
    case "viande":
      return (
        <g>
          <ellipse cx="51" cy="52" rx="19" ry="15" fill="#7A3B22" opacity=".55" />
          {[[41, 46, -18], [57, 43, 22], [50, 56, 4], [63, 56, -28], [38, 58, 35]].map(([x, y, a]) => (
            <g key={`${x}${y}`} transform={`rotate(${a} ${x} ${y})`}>
              <rect x={x - 7} y={y - 5} width="14" height="10" rx="4" fill="#6B3420" />
              <rect x={x - 5} y={y - 3.6} width="8" height="2.4" rx="1.2" fill="#A9653F" />
            </g>
          ))}
          <path d="M45 50l4 -2M58 50l3 3M52 40l3 2" stroke="#6FA04A" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
    case "poisson":
      return (
        <g>
          <g transform="rotate(-20 50 50)">
            <path d="M29 51q4 -12 21 -12t22 9q1 9 -17 12t-26 -9Z" fill="#FBF1E6" />
            <path d="M39 43l-3 11M48 40.5l-3 17M57 40.5l-3 17.5M65 43l-2 12" stroke="#D9A66E" strokeWidth="2.2" strokeLinecap="round" />
          </g>
          <circle cx="66" cy="62" r="7" fill="#F5D34C" /><circle cx="66" cy="62" r="5" fill="#FBEB9A" />
          <path d="M66 57.6v8.8M62.2 59.8l7.6 4.4M69.8 59.8l-7.6 4.4" stroke="#F5D34C" strokeWidth="1" />
          <path d="M36 62q4 2 6 6M38 66l5 -3" stroke="#6FA04A" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
    case "dahl":
      return (
        <g>
          <path d="M31 50q3 -17 20 -16t18 17q-3 16 -20 15t-18 -16Z" fill="#DE9A2C" />
          {GRAINS.slice(0, 26).map((g, i) => <circle key={i} cx={g.x} cy={g.y} r="1.7" fill={i % 3 ? "#F0BC5A" : "#B96F1B"} />)}
          <path d="M44 44q3 -4 7 -2M55 55q4 0 5 -4M43 57l4 2" stroke="#5E9444" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        </g>
      );
    default:
      return (
        <g>
          <ellipse cx="50" cy="51" rx="18" ry="15" fill="#B8432B" opacity=".55" />
          {[[41, 44, "#5B3A63"], [54, 41, "#D9482F"], [63, 50, "#6FA04A"], [47, 54, "#E8A33A"], [58, 60, "#5B3A63"], [38, 56, "#D9482F"], [49, 64, "#6FA04A"]].map(([x, y, c], i) => (
            <rect key={i} x={+x - 5} y={+y - 4} width="10" height="8" rx="2.6" fill={c as string} transform={`rotate(${i * 41} ${x} ${y})`} />
          ))}
        </g>
      );
  }
}

/** Un plat seul : celui qui vole de la liste à l'assiette. */
export function AlimentVolant({ dessin }: { dessin: Dessin }) {
  return <svg viewBox="0 0 100 100" className="size-full" aria-hidden><Aliment dessin={dessin} /></svg>;
}

export function Assiette({ base, garniture }: { base: Dessin | null; garniture: Dessin | null }) {
  return (
    <svg viewBox="0 0 100 100" className="size-full" aria-hidden>
      <circle cx="50" cy="50" r="48" fill="#ffffff" />
      <circle cx="50" cy="50" r="46" fill="none" stroke="#C6A972" strokeWidth="1.2" />
      <circle cx="50" cy="50" r="35" fill="#F4F1EA" />
      {base && <g key={`b-${base}`} className="assiette-pose"><Aliment dessin={base} /></g>}
      {garniture && <g key={`g-${garniture}`} className="assiette-pose"><g transform={base ? "translate(7 6) scale(.86)" : undefined}><Aliment dessin={garniture} /></g></g>}
    </svg>
  );
}
