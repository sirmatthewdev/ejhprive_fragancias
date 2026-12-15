import type { Facts } from '../lib/datos';

/** «Quiénes somos»: shared by /nosotros/ and the home's story section. Houses, formats and terms come from the panel. */
export const aboutOf = (f: Facts) => ({
  title: 'Perfumería con',
  titleAccent: 'criterio propio.',
  intro: 'EJH PRIVÉ nace de una idea simple: que acceder a una gran fragancia sea una experiencia tan cuidada como el perfume mismo.',
  paragraphs: [
    `Trabajamos con una selección corta y deliberada de perfumería árabe${f.houseList ? `: ${f.houseList}` : ''}. Fragancias con carácter, buen rendimiento y una relación precio-calidad difícil de igualar.`,
    'Además de los frascos completos, preparamos decants de 3 y 5 ml a partir del frasco original, para que puedas probar en piel antes de decidir, llevar tu perfume de viaje o rotar entre varios.',
    'Todos nuestros perfumes son originales, y te asesoramos de forma personal por WhatsApp para ayudarte a encontrar tu próxima firma.',
  ],
  /** figures shown on the home; each one is counted from the panel, except the promise that everything is original */
  figures: [
    { n: f.houses.length, suffix: f.houses.length === 1 ? ' casa' : ' casas', text: f.houseList },
    { n: f.formats, suffix: f.formats === 1 ? ' formato' : ' formatos', text: f.formatText },
    { n: 100, suffix: '%', text: 'Originales, frascos sellados e importados' },
    { n: f.terms.prepMax, prefix: f.terms.prepMin === f.terms.prepMax ? '' : `${f.terms.prepMin}–`, suffix: ' h', text: 'Despacho a todo el Perú' },
  ].filter((x) => x.n > 0),
});
