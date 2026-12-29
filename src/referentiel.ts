/** Version du RGAA 5 (bêta) sur laquelle les sondes ont été écrites. */
const SOURCE = 'https://raw.githubusercontent.com/DISIC/RGAA5/8ed2171a08a598db93194462e5047a81dfdf8765/rgaa/data/5/criteres.json';
export const lienRgaa = (numero: string): string => `https://rgaa5.accessibilite.numerique.gouv.fr/rgaa/web/#${numero}`;
export const NB_CRITERES = 126;
export const NB_TESTS = 292;

export type Critere = { numero: string; titre: string; theme: string; tests: string[] };
type Brut = {
  topics: {
    number: string;
    title: string;
    criteria: { number: string; title: string; referentiels: { web?: { tests: { number: string }[] } } }[];
  }[];
};

/** La liste officielle est lue à la source : elle n'est pas recopiée dans ce dépôt. Sans réseau, le rapport s'en passe. */
export async function criteres(): Promise<Critere[] | null> {
  try {
    const r = await fetch(SOURCE, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const brut = (await r.json()) as Brut;
    return brut.topics.flatMap((t) =>
      t.criteria.flatMap((c) =>
        c.referentiels.web
          ? [
              {
                numero: c.number,
                titre: c.title.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'),
                theme: `${t.number}. ${t.title}`,
                tests: c.referentiels.web.tests.map((x) => x.number),
              },
            ]
          : [],
      ),
    );
  } catch {
    return null;
  }
}
